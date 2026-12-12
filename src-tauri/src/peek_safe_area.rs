//! Keep edge-peeking clear of the Dock, including its magnified icons.
pub fn safe_frame(frame: (f64,f64,f64,f64), visible: (f64,f64,f64,f64),
    orientation: &str, auto_hide: bool, tile: f64, large: f64) -> (f64,f64,f64,f64) {
    let (fx,fy,fw,fh)=frame;
    let (mut x,mut y,mut w,mut h)=visible;
    let guard=(large.max(tile)*0.5+12.0).clamp(20.0,80.0);
    // visibleFrame stops at the normal Dock edge, but a magnified icon reaches
    // farther into it. Reserve only that extra reach so the pet won't cover the
    // selected icon without leaving a large empty strip beside the character.
    let magnified_reach=(((large-tile).max(0.0))*0.5+4.0).clamp(8.0,32.0);
    match orientation {
        "left" => { let used=(x-fx).max(0.0);if used>1.0 || auto_hide {
            // visibleFrame already excludes a visible Dock. Only leave a small
            // magnification margin there; adding half the Dock size again made
            // the left-edge stage start far too far from the screen edge.
            let inset=if used>1.0 {magnified_reach} else {tile+12.0+guard};
            x+=inset;w-=inset;
        }},
        "right" => { let used=(fx+fw-x-w).max(0.0);if used>1.0 || auto_hide {
            w-=if used>1.0 {magnified_reach} else {tile+12.0+guard};
        }},
        "bottom" => { let used=(y-fy).max(0.0);if used>1.0 || auto_hide {
            let inset=if used>1.0 {magnified_reach} else {tile+12.0+guard};
            y+=inset;h-=inset;
        }},
        _ => {},
    }
    (x.min(fx+fw-1.0),y.min(fy+fh-1.0),w.max(1.0),h.max(1.0))
}

#[cfg(target_os="macos")]
pub fn dock_preferences() -> (String,bool,f64,f64) {
    let read=|key:&str|std::process::Command::new("/usr/bin/defaults")
        .args(["read","com.apple.dock",key]).output().ok()
        .filter(|o|o.status.success()).map(|o|String::from_utf8_lossy(&o.stdout).trim().to_string());
    let orientation=read("orientation").unwrap_or_else(||"bottom".into());
    let auto_hide=read("autohide").is_some_and(|v|v=="1" || v=="true");
    let tile=read("tilesize").and_then(|v|v.parse::<f64>().ok()).unwrap_or(48.0).clamp(16.0,128.0);
    let large=if read("magnification").is_some_and(|v|v=="1" || v=="true") {
        read("largesize").and_then(|v|v.parse::<f64>().ok()).unwrap_or(128.0).clamp(tile,128.0)
    } else {tile};
    (orientation,auto_hide,tile,large)
}

#[cfg(test)]
mod tests {
    use super::safe_frame;
    #[test]
    fn docks_and_auto_hide_leave_a_grabbable_safe_edge() {
        let frame=(0.0,0.0,1512.0,982.0);
        assert_eq!(safe_frame(frame,(44.0,0.0,1468.0,958.0),"left",false,27.0,64.0),
            (66.5,0.0,1445.5,958.0));
        assert_eq!(safe_frame(frame,(0.0,0.0,1468.0,958.0),"right",false,27.0,64.0),
            (0.0,0.0,1445.5,958.0));
        assert_eq!(safe_frame(frame,(0.0,0.0,1512.0,958.0),"left",true,27.0,64.0),
            (83.0,0.0,1429.0,958.0));
        assert_eq!(safe_frame(frame,(0.0,0.0,1512.0,958.0),"left",false,27.0,64.0),
            (0.0,0.0,1512.0,958.0));
        let bottom=safe_frame(frame,(0.0,50.0,1512.0,908.0),"bottom",false,27.0,64.0);
        assert_eq!(bottom,(0.0,72.5,1512.0,885.5));
    }
}
