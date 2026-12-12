use std::sync::atomic::{AtomicBool, AtomicI32, Ordering};
use std::sync::{OnceLock, RwLock};
use std::ptr::NonNull;

use block2::RcBlock;
use objc2::MainThreadMarker;
use objc2_app_kit::{
    NSApplication, NSEvent, NSWorkspace, NSWorkspaceDidWakeNotification, NSWorkspaceSessionDidBecomeActiveNotification, NSApplicationDidChangeScreenParametersNotification, NSNormalWindowLevel, NSFloatingWindowLevel, NSModalPanelWindowLevel, NSScreen,
    NSStatusWindowLevel, NSWindow, NSWindowCollectionBehavior as Behavior,
};
use objc2_core_foundation::{CFRetained, CFUUID};
use objc2_foundation::{
    NSNotification, NSNotificationCenter, NSNumber, NSOperationQueue, NSPoint, NSRect, NSSize,
    NSString,
};
use tauri::menu::{CheckMenuItem, Submenu};
use tauri::{AppHandle, Emitter, Manager, WebviewWindow};

use crate::config::save_settings;
use crate::AppState;

const DISPLAY_ITEM_PREFIX: &str = "mac_display:";
const FREE_PLACEMENT_ITEM: &str = "mac_display_free";

#[link(name = "ColorSync", kind = "framework")]
extern "C" {
    fn CGDisplayCreateUUIDFromDisplayID(display: u32) -> Option<NonNull<CFUUID>>;
}

struct Display {
    id: String,
    name: String,
    visible_frame: NSRect,
}

struct DisplayMenu(Submenu<tauri::Wry>);

fn displays(mtm: MainThreadMarker) -> Vec<Display> {
    // AppKit returns the primary display first.
    NSScreen::screens(mtm)
        .iter()
        .filter_map(|screen| {
            let number = screen
                .deviceDescription()
                .objectForKey(&NSString::from_str("NSScreenNumber"))?
                .downcast::<NSNumber>()
                .ok()?
                .unsignedIntValue();
            let id = unsafe { CGDisplayCreateUUIDFromDisplayID(number) }
                .map(|uuid| unsafe { CFRetained::from_raw(uuid) })
                .and_then(|uuid| CFUUID::new_string(None, Some(&uuid)))
                .map(|uuid| uuid.to_string())
                .unwrap_or_else(|| number.to_string());
            Some(Display {
                id,
                name: screen.localizedName().to_string(),
                visible_frame: screen.visibleFrame(),
            })
        })
        .collect()
}

fn target_display<'a>(displays: &'a [Display], preferred: Option<&str>) -> Option<&'a Display> {
    preferred
        .and_then(|id| displays.iter().find(|display| display.id == id))
        .or_else(|| displays.first())
}

fn with_native_window<T>(
    window: &WebviewWindow,
    action: impl FnOnce(MainThreadMarker, &NSWindow) -> T,
) -> Option<T> {
    let mtm = MainThreadMarker::new()?;
    let native = window.ns_window().ok()?.cast::<NSWindow>();
    // Tauri owns the NSWindow, and the reference stays on the main thread for this call.
    let native = unsafe { native.as_ref()? };
    Some(action(mtm, native))
}

fn bottom_right_frame(visible: NSRect, size: NSSize) -> NSRect {
    const RIGHT_MARGIN: f64 = 28.0;
    const BOTTOM_MARGIN: f64 = 16.0;
    NSRect::new(
        NSPoint::new(
            (visible.origin.x + visible.size.width - size.width - RIGHT_MARGIN)
                .max(visible.origin.x),
            visible.origin.y + BOTTOM_MARGIN,
        ),
        size,
    )
}

pub fn place(window: &WebviewWindow, preferred: Option<&str>) -> bool {
    with_native_window(window, |mtm, native| {
        let connected = displays(mtm);
        let Some(display) = target_display(&connected, preferred) else {
            return false;
        };
        native
            .setFrameOrigin(bottom_right_frame(display.visible_frame, native.frame().size).origin);
        true
    })
    .unwrap_or(false)
}

pub fn resize_pinned(window: &WebviewWindow, width: f64, height: f64) {
    let window = window.clone();
    let _ = window.clone().run_on_main_thread(move || {
        let preferred = window
            .state::<AppState>()
            .settings
            .lock()
            .unwrap()
            .display_id
            .clone();
        let _ = with_native_window(&window, |mtm, native| {
            let size = NSSize::new(width, height);
            let mut frame = native.frame();
            let connected = displays(mtm);
            if let Some(display) = preferred
                .as_deref()
                .and_then(|id| target_display(&connected, Some(id)))
            {
                frame = bottom_right_frame(display.visible_frame, size);
            } else {
                frame.origin.x += frame.size.width - size.width;
                frame.size = size;
            }
            native.setFrame_display(frame, true);
            let state = window.state::<AppState>();
            let mut settings = state.settings.lock().unwrap();
            settings.mac_origin_x = Some(frame.origin.x);
            settings.mac_origin_y = Some(frame.origin.y);
            save_settings(&settings);
        });
    });
}

pub fn is_at_display_corner(window: &WebviewWindow, preferred: &str) -> bool {
    with_native_window(window, |mtm, native| {
        let connected = displays(mtm);
        let Some(display) = target_display(&connected, Some(preferred)) else {
            return true;
        };
        let frame = native.frame();
        let expected = bottom_right_frame(display.visible_frame, frame.size).origin;
        (frame.origin.x - expected.x).abs() <= 1.0 && (frame.origin.y - expected.y).abs() <= 1.0
    })
    .unwrap_or(true)
}

pub fn configure_fullscreen(window: &WebviewWindow, always_on_top: bool) {
    let window = window.clone();
    let _ = window.clone().run_on_main_thread(move || {
        ensure_display_sleep_watcher_on_main(window.app_handle());
        ensure_frontmost_app_watcher_on_main();
        let _ = with_native_window(&window, |_, native| {
            let mut behavior = native.collectionBehavior();
            behavior.remove(Behavior::MoveToActiveSpace | Behavior::Managed | Behavior::Transient);
            behavior.insert(Behavior::CanJoinAllSpaces | Behavior::Stationary);
            behavior.remove(
                Behavior::FullScreenPrimary
                    | Behavior::FullScreenAuxiliary
                    | Behavior::FullScreenNone,
            );

            if objc2::available!(macos = 13.0) {
                behavior.remove(Behavior::Primary | Behavior::Auxiliary);
                behavior.insert(Behavior::CanJoinAllApplications);
            } else {
                behavior.insert(Behavior::FullScreenAuxiliary);
            }

            native.setCollectionBehavior(behavior);
            let app = window.app_handle();
            let state = app.state::<AppState>();
            let edge = state.peek_edge.lock().map(|value| value.clone()).unwrap_or_default();
            let preview = state.peek_preview_edge.lock().map(|value| value.clone()).unwrap_or_default();
            let layer = crate::macos_window_layer::pet_window_layer(
                always_on_top,
                MENU_ACTIVE.load(Ordering::Acquire),
                crate::macos_window_layer::has_side_peek(&edge, &preview),
                REMOTE_DESKTOP_YIELDED.load(Ordering::Acquire),
            );
            native.setLevel(match layer {
                crate::macos_window_layer::PetWindowLayer::Normal => NSNormalWindowLevel,
                crate::macos_window_layer::PetWindowLayer::Floating => NSFloatingWindowLevel,
                crate::macos_window_layer::PetWindowLayer::Status => NSStatusWindowLevel,
            });
        });
    });
}

/// Checks whether the frontmost macOS application is a Remote Desktop / screen-sharing client
/// so KuroCat can temporarily yield beneath it without hiding (#40 cross-platform parity).
pub fn frontmost_is_remote_desktop() -> bool {
    use objc2::msg_send;
    use objc2::runtime::{AnyClass, AnyObject};

    objc2::rc::autoreleasepool(|_| unsafe {
        let Some(cls) = AnyClass::get(c"NSWorkspace") else {
            return false;
        };
        let ws: *mut AnyObject = msg_send![cls, sharedWorkspace];
        if ws.is_null() {
            return false;
        }
        let app: *mut AnyObject = msg_send![ws, frontmostApplication];
        if app.is_null() {
            return false;
        }
        let bid_obj: *const NSString = msg_send![app, bundleIdentifier];
        let name_obj: *const NSString = msg_send![app, localizedName];
        let bid = if !bid_obj.is_null() {
            (*bid_obj).to_string()
        } else {
            String::new()
        };
        let name = if !name_obj.is_null() {
            (*name_obj).to_string()
        } else {
            String::new()
        };
        crate::macos_is_remote_desktop_app(&bid, &name)
    })
}

/// Yields below a Remote Desktop app while it is active, then restores the level required by
/// the current menu and side-peek state when switching away (#40).
pub fn set_yielded_below_remote_desktop(window: &WebviewWindow, yielded: bool) {
    REMOTE_DESKTOP_YIELDED.store(yielded, Ordering::Release);
    let always_on_top = window.app_handle().state::<AppState>().settings.lock()
        .map(|settings| settings.always_on_top).unwrap_or(true);
    configure_fullscreen(window, always_on_top);
}

pub fn create_display_menu(app: &AppHandle) -> tauri::Result<Submenu<tauri::Wry>> {
    let menu = Submenu::with_id(app, "mac_display_menu", "选择显示器", true)?;
    app.manage(DisplayMenu(menu.clone()));
    refresh_menu(app)?;

    let handle = app.clone();
    let observer = RcBlock::new(move |_: NonNull<NSNotification>| {
        restore_pinned_position(&handle);
        let _ = refresh_menu(&handle);
    });
    // The notification center retains the observer for the lifetime of the app.
    unsafe {
        NSNotificationCenter::defaultCenter().addObserverForName_object_queue_usingBlock(
            Some(NSApplicationDidChangeScreenParametersNotification),
            None,
            Some(&NSOperationQueue::mainQueue()),
            &observer,
        );
    }
    let handle = app.clone();
    let resume = RcBlock::new(move |_: NonNull<NSNotification>| {
        restore_pinned_position(&handle);
        if let Some(win) = handle.get_webview_window("main") {
            let on_top = handle.state::<AppState>().settings.lock().unwrap().always_on_top;
            configure_fullscreen(&win, on_top);
        }
    });
    unsafe {
        for name in [NSWorkspaceDidWakeNotification, NSWorkspaceSessionDidBecomeActiveNotification] {
            NSWorkspace::sharedWorkspace().notificationCenter().addObserverForName_object_queue_usingBlock(
                Some(name), None, Some(&NSOperationQueue::mainQueue()), &resume,
            );
        }
    }
    Ok(menu)
}

pub fn refresh_menu(app: &AppHandle) -> tauri::Result<()> {
    let Some(menu) = app.try_state::<DisplayMenu>() else {
        return Ok(());
    };
    let Some(mtm) = MainThreadMarker::new() else {
        return Ok(());
    };
    let preferred = app
        .state::<AppState>()
        .settings
        .lock()
        .unwrap()
        .display_id
        .clone();
    let connected = displays(mtm);
    let selected = preferred
        .as_deref()
        .and_then(|id| target_display(&connected, Some(id)));

    for index in (0..menu.0.items()?.len()).rev() {
        menu.0.remove_at(index)?;
    }
    for (index, display) in connected.iter().enumerate() {
        let label = if index == 0 {
            format!("{}（主显示器）", display.name)
        } else {
            format!("{}（显示器 {}）", display.name, index + 1)
        };
        let item = CheckMenuItem::with_id(
            app,
            format!("{DISPLAY_ITEM_PREFIX}{}", display.id),
            label,
            true,
            selected.is_some_and(|selected| selected.id == display.id),
            None::<&str>,
        )?;
        menu.0.append(&item)?;
    }
    let free = CheckMenuItem::with_id(
        app,
        FREE_PLACEMENT_ITEM,
        "自由摆放",
        true,
        preferred.is_none(),
        None::<&str>,
    )?;
    menu.0.append(&free)
}

/// AppKit points are stable across mixed-DPI displays (including macOS 12).
pub fn native_origin(window: &WebviewWindow) -> Option<NSPoint> {
    with_native_window(window, |_, native| native.frame().origin)
}

pub fn restore_native_origin(window: &WebviewWindow, x: f64, y: f64) -> bool {
    if !x.is_finite() || !y.is_finite() { return false; }
    with_native_window(window, |_, native| native.setFrameOrigin(NSPoint::new(x, y))).is_some()
}

fn recover_origin(frame: NSRect, work_areas: &[NSRect]) -> Option<NSPoint> {
    // Leave intentional side peeks and any usable on-screen placement untouched.
    let visible = work_areas.iter().any(|area| {
        let width = (frame.origin.x + frame.size.width).min(area.origin.x + area.size.width)
            - frame.origin.x.max(area.origin.x);
        let height = (frame.origin.y + frame.size.height).min(area.origin.y + area.size.height)
            - frame.origin.y.max(area.origin.y);
        width >= 32.0 && height >= 32.0
    });
    if visible { return None; }
    let cx = frame.origin.x + frame.size.width / 2.0;
    let cy = frame.origin.y + frame.size.height / 2.0;
    let nearest = work_areas.iter().min_by(|a, b| {
        let distance = |area: &NSRect| {
            let dx = cx - cx.clamp(area.origin.x, area.origin.x + area.size.width);
            let dy = cy - cy.clamp(area.origin.y, area.origin.y + area.size.height);
            dx * dx + dy * dy
        };
        distance(a).total_cmp(&distance(b))
    })?;
    Some(NSPoint::new(
        frame.origin.x.clamp(nearest.origin.x, (nearest.origin.x + nearest.size.width - frame.size.width).max(nearest.origin.x)),
        frame.origin.y.clamp(nearest.origin.y, (nearest.origin.y + nearest.size.height - frame.size.height).max(nearest.origin.y)),
    ))
}

pub fn restore_pinned_position(app: &AppHandle) {
    let preferred = app.state::<AppState>().settings.lock().unwrap().display_id.clone();
    let Some(window) = app.get_webview_window("main") else { return; };
    if let Some(id) = preferred.as_deref() {
        place(&window, Some(id));
    } else {
        let moved = with_native_window(&window, |mtm, native| {
            let areas: Vec<_> = displays(mtm).iter().map(|d| d.visible_frame).collect();
            if let Some(origin) = recover_origin(native.frame(), &areas) {
                native.setFrameOrigin(origin);
                true
            } else { false }
        }).unwrap_or(false);
        if moved { crate::clear_peek_state(app); }
    }
    crate::invalidate_macos_window_geom_cache();
}

pub fn handle_display_menu(app: &AppHandle, item_id: &str) {
    let preferred = match item_id.strip_prefix(DISPLAY_ITEM_PREFIX) {
        Some(id) => Some(id.to_owned()),
        None if item_id == FREE_PLACEMENT_ITEM => None,
        None => return,
    };
    let Some(window) = app.get_webview_window("main") else {
        return;
    };
    if let Some(id) = preferred.as_deref() {
        if !place(&window, Some(id)) {
            crate::diagnostics::emit_throttled("macos-window-placement", "Could not place the main window on the selected display",
                Some(serde_json::json!({"displayId":id})), std::time::Duration::from_secs(30));
            return;
        }
    }
    let position = window.outer_position().ok();
    let state = app.state::<AppState>();
    let updated = {
        let mut settings = state.settings.lock().unwrap();
        settings.display_id = preferred;
        if let Some(origin) = native_origin(&window) {
            settings.mac_origin_x = Some(origin.x);settings.mac_origin_y = Some(origin.y);
        }
        if let Some(position) = position {
            settings.x = Some(position.x);
            settings.y = Some(position.y);
        }
        save_settings(&settings);
        settings.clone()
    };
    let _ = refresh_menu(app);
    let _ = app.emit("kuro-settings", updated);
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct ScreenRects {
    /// Full `NSScreen::frame()` in AppKit logical points (Y-up): `(x, y, w, h)`.
    pub frame: (f64, f64, f64, f64),
    /// Usable `NSScreen::visibleFrame()` (excluding menu bar & Dock) in AppKit logical points (Y-up).
    pub visible_frame: (f64, f64, f64, f64),
    pub peek_frame: (f64, f64, f64, f64),
}

#[derive(Debug, Clone)]
pub struct DragSnapshot {
    pub origin_x: f64,
    pub origin_y: f64,
    pub width: f64,
    pub height: f64,
    pub min_x: f64,
    pub max_x: f64,
    pub min_y: f64,
    pub max_y: f64,
    /// Height of the primary `NSScreen` (origin `(0, 0)`) in AppKit logical points,
    /// used to convert Quartz Y-down cursor coordinates into AppKit Y-up points.
    pub primary_height: f64,
    /// Per-screen `(frame, visibleFrame)` rectangles in AppKit logical points (Y-up).
    pub screens: Vec<ScreenRects>,
}

#[allow(dead_code)]
pub fn clamp_drag_origin(
    x: f64,
    y: f64,
    win_w: f64,
    win_h: f64,
    bounds: NSRect,
) -> (f64, f64) {
    let (min_x, max_x, min_y, max_y) = crate::macos_drag_bounds(
        win_w,
        win_h,
        bounds.origin.x,
        bounds.origin.y,
        bounds.origin.x + bounds.size.width,
        bounds.origin.y + bounds.size.height,
    );
    (x.clamp(min_x, max_x), y.clamp(min_y, max_y))
}

fn query_drag_snapshot_on_main(app: &AppHandle) -> Option<DragSnapshot> {
    let window = app.get_webview_window("main")?;
    let dock=crate::peek_safe_area::dock_preferences();
    with_native_window(&window, |mtm, native| {
        let frame = native.frame();
        let screens: Vec<ScreenRects> = NSScreen::screens(mtm)
            .iter()
            .map(|screen| {
                let rect = screen.frame();
                let vis = screen.visibleFrame();
                ScreenRects {
                    frame: (
                        rect.origin.x,
                        rect.origin.y,
                        rect.size.width,
                        rect.size.height,
                    ),
                    visible_frame: (vis.origin.x, vis.origin.y, vis.size.width, vis.size.height),
                    peek_frame: crate::peek_safe_area::safe_frame(
                        (rect.origin.x,rect.origin.y,rect.size.width,rect.size.height),
                        (vis.origin.x,vis.origin.y,vis.size.width,vis.size.height),
                        &dock.0,dock.1,dock.2,dock.3),
                }
            })
            .collect();
        let screen_frames: Vec<(f64, f64, f64, f64)> = screens.iter().map(|s| s.frame).collect();
        let primary_height = screens
            .iter()
            .find(|s| s.frame.0.abs() < 0.5 && s.frame.1.abs() < 0.5)
            .or_else(|| screens.first())
            .map(|s| s.frame.3)
            .unwrap_or(900.0);
        let (u_min_x, u_min_y, u_max_x, u_max_y) = crate::macos_screens_union(&screen_frames)?;
        let (min_x, max_x, min_y, max_y) = crate::macos_drag_bounds(
            frame.size.width,
            frame.size.height,
            u_min_x,
            u_min_y,
            u_max_x,
            u_max_y,
        );
        Some(DragSnapshot {
            origin_x: frame.origin.x,
            origin_y: frame.origin.y,
            width: frame.size.width,
            height: frame.size.height,
            min_x,
            max_x,
            min_y,
            max_y,
            primary_height,
            screens,
        })
    })
    .flatten()
}

pub fn drag_snapshot(app: &AppHandle) -> Option<DragSnapshot> {
    if MainThreadMarker::new().is_some() {
        return query_drag_snapshot_on_main(app);
    }
    let (tx, rx) = std::sync::mpsc::sync_channel(1);
    let handle = app.clone();
    if app
        .run_on_main_thread(move || {
            let _ = tx.send(query_drag_snapshot_on_main(&handle));
        })
        .is_err()
    {
        return None;
    }
    rx.recv_timeout(std::time::Duration::from_millis(250))
        .ok()
        .flatten()
}

pub fn set_window_origin(app: &AppHandle, x: f64, y: f64) {
    if !x.is_finite() || !y.is_finite() {
        crate::diagnostics::emit_throttled("macos-window-position", "Refused a non-finite native window coordinate",
            Some(serde_json::json!({"x":x,"y":y})), std::time::Duration::from_secs(30));
        return;
    }
    if MainThreadMarker::new().is_some() {
        if let Some(window) = app.get_webview_window("main") {
            let _ = with_native_window(&window, |_, native| {
                native.setFrameOrigin(NSPoint::new(x, y));
            });
        }
        return;
    }
    let handle = app.clone();
    let _ = app.run_on_main_thread(move || {
        if let Some(window) = handle.get_webview_window("main") {
            let _ = with_native_window(&window, |_, native| {
                native.setFrameOrigin(NSPoint::new(x, y));
            });
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn corners_use_global_appkit_coordinates() {
        let visible = NSRect::new(NSPoint::new(-2304.0, 120.0), NSSize::new(2304.0, 1250.0));
        let frame = bottom_right_frame(visible, NSSize::new(260.0, 410.0));
        assert_eq!(frame.origin, NSPoint::new(-288.0, 136.0));
    }

    #[test]
    fn drag_origin_clamp_respects_appkit_y_up_headroom_and_margins() {
        let union = NSRect::new(NSPoint::new(-2304.0, 0.0), NSSize::new(3816.0, 1416.0));
        let (x, y_top) = clamp_drag_origin(200.0, 2000.0, 420.0, 440.0, union);
        assert_eq!(x, 200.0);
        // 1416 - 440 + round(440 * 0.17) = 1051
        assert_eq!(y_top, 1051.0);

        let (x_left, y_bottom) = clamp_drag_origin(-5000.0, -900.0, 420.0, 440.0, union);
        // -2304 - round(420 * 0.28) = -2422 (allows >=24% deliberate Edge-Peek push)
        assert_eq!(x_left, -2422.0);
        // 0 + round(440 * 0.68) - 440 = -141
        assert_eq!(y_bottom, -141.0);
    }

    #[test]
    fn disconnected_preference_falls_back_to_primary() {
        let screen = |id: &str| Display {
            id: id.to_owned(),
            name: id.to_owned(),
            visible_frame: NSRect::default(),
        };
        let connected = [screen("main"), screen("external")];
        assert_eq!(
            target_display(&connected, Some("external")).unwrap().id,
            "external"
        );
        assert_eq!(
            target_display(&connected, Some("absent")).unwrap().id,
            "main"
        );
    }
}

// Idle cleanup adapted from KuroCat v5.1.8.
pub fn trim_idle_memory(force: bool) {
    use objc2::msg_send;
    use objc2::rc::autoreleasepool;
    use objc2::runtime::{AnyClass, AnyObject};
    use std::sync::atomic::{AtomicU64, Ordering};
    extern "C" { fn malloc_zone_pressure_relief(zone: *mut std::ffi::c_void, goal: usize) -> usize; }
    use std::time::{SystemTime, UNIX_EPOCH};

    static LAST_TRIM_MS: AtomicU64 = AtomicU64::new(0);
    let now_ms = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0);
    let prev = LAST_TRIM_MS.load(Ordering::Relaxed);
    if !force && now_ms.saturating_sub(prev) < 8_000 {
        return;
    }
    LAST_TRIM_MS.store(now_ms, Ordering::Relaxed);

    autoreleasepool(|_| unsafe {
        if let Some(cls) = AnyClass::get(c"NSURLCache") {
            let cache: *mut AnyObject = msg_send![cls, sharedURLCache];
            if !cache.is_null() {
                let _: () = msg_send![cache, removeAllCachedResponses];
            }
        }
        let _ = malloc_zone_pressure_relief(core::ptr::null_mut(), 0);
    });
}


// Menu panel behavior adapted from KuroCat v5.1.8, preserving this fork's settings UI.
fn screen_metrics_for_point(
    mtm: MainThreadMarker,
    px: f64,
    py: f64,
) -> Option<(NSRect, NSRect, f64)> {
    let screens = NSScreen::screens(mtm);
    let matched = screens
        .iter()
        .find(|s| {
            let f = s.frame();
            px >= f.origin.x
                && px < f.origin.x + f.size.width
                && py >= f.origin.y
                && py < f.origin.y + f.size.height
        })
        .or_else(|| {
            screens.iter().find(|s| {
                let f = s.frame();
                px >= f.origin.x
                    && px <= f.origin.x + f.size.width
                    && py >= f.origin.y
                    && py <= f.origin.y + f.size.height
            })
        })
        .or_else(|| {
            screens.iter().min_by(|a, b| {
                let fa = a.frame();
                let fb = b.frame();
                let da = (px - (fa.origin.x + fa.size.width * 0.5))
                    .hypot(py - (fa.origin.y + fa.size.height * 0.5));
                let db = (px - (fb.origin.x + fb.size.width * 0.5))
                    .hypot(py - (fb.origin.y + fb.size.height * 0.5));
                da.partial_cmp(&db).unwrap_or(std::cmp::Ordering::Equal)
            })
        })
        .or_else(|| screens.firstObject())?;
    Some((
        matched.frame(),
        matched.visibleFrame(),
        matched.backingScaleFactor().max(1.0),
    ))
}

static MENU_ACTIVE:std::sync::atomic::AtomicBool=std::sync::atomic::AtomicBool::new(false);
static REMOTE_DESKTOP_YIELDED: AtomicBool = AtomicBool::new(false);

pub fn sync_peek_window_layer(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let always_on_top = app.state::<AppState>().settings.lock()
            .map(|settings| settings.always_on_top).unwrap_or(true);
        configure_fullscreen(&window, always_on_top);
    }
}

pub fn set_menu_active(app:&AppHandle,active:bool) {
    MENU_ACTIVE.store(active,std::sync::atomic::Ordering::Release);
    if let Some(main)=app.get_webview_window("main") {
        let top=app.state::<AppState>().settings.lock().unwrap().always_on_top;
        configure_fullscreen(&main,top);
    }
}
pub fn extract_tray_click_anchor_points(rect: &tauri::Rect) -> Option<(i32, i32)> {
    let mtm = MainThreadMarker::new()?;
    let mouse = NSEvent::mouseLocation();
    if !mouse.x.is_finite() || !mouse.y.is_finite() {
        return None;
    }
    let screens = NSScreen::screens(mtm);
    let primary_h = screens
        .firstObject()
        .map(|s| s.frame().size.height)
        .unwrap_or(900.0);
    let sf = screen_metrics_for_point(mtm, mouse.x, mouse.y)
        .map(|(_, _, sf)| sf)
        .unwrap_or(1.0);

    if let (tauri::Position::Physical(pos), tauri::Size::Physical(sz)) = (rect.position, rect.size)
    {
        if sz.width > 0 && sz.height > 0 {
            let rcx = pos.x as f64 / sf + sz.width as f64 / (2.0 * sf);
            let r_bottom = primary_h - (pos.y as f64 / sf + sz.height as f64 / sf);
            if rcx.is_finite()
                && r_bottom.is_finite()
                && (rcx - mouse.x).abs() <= 96.0
                && (r_bottom - mouse.y).abs() <= 96.0
            {
                return Some((rcx.round() as i32, r_bottom.round() as i32));
            }
        }
    }
    Some((mouse.x.round() as i32, mouse.y.round() as i32))
}

pub fn clear_status_item_highlight() {
    use objc2::rc::autoreleasepool;
    use objc2::runtime::AnyObject;
    use objc2::{msg_send, sel};

    let Some(mtm) = MainThreadMarker::new() else {
        return;
    };
    let highlight_sel = sel!(highlight:);
    let windows = NSApplication::sharedApplication(mtm).windows();
    autoreleasepool(|_| {
        for win in windows.iter() {
            let cls_name = win.class().name().to_string_lossy();
            if !cls_name.contains("StatusBar") {
                continue;
            }
            unsafe {
                let cv: *mut AnyObject = msg_send![&*win, contentView];
                if cv.is_null() {
                    continue;
                }
                let cv_responds: bool = msg_send![cv, respondsToSelector: highlight_sel];
                if cv_responds {
                    let _: () = msg_send![cv, highlight: false];
                }
                let subviews: *mut AnyObject = msg_send![cv, subviews];
                if !subviews.is_null() {
                    let count: usize = msg_send![subviews, count];
                    for idx in 0..count {
                        let sub: *mut AnyObject = msg_send![subviews, objectAtIndex: idx];
                        if !sub.is_null() {
                            let responds: bool =
                                msg_send![sub, respondsToSelector: highlight_sel];
                            if responds {
                                let _: () = msg_send![sub, highlight: false];
                            }
                        }
                    }
                }
            }
        }
    });
}


pub fn present_menu_window(app:&AppHandle,window:&WebviewWindow,anchor:Option<(i32,i32)>) {
    set_menu_active(app,true);
    let handle=app.clone();let window=window.clone();
    let _=window.clone().run_on_main_thread(move || {
        let _=with_native_window(&window,|mtm,native| {
            let mut behavior=native.collectionBehavior();
            behavior.remove(Behavior::MoveToActiveSpace|Behavior::Managed|Behavior::Transient|Behavior::FullScreenPrimary|Behavior::FullScreenNone);
            behavior.insert(Behavior::CanJoinAllSpaces|Behavior::Stationary);
            if objc2::available!(macos=13.0) {behavior.remove(Behavior::Primary|Behavior::Auxiliary);behavior.insert(Behavior::CanJoinAllApplications);}
            else {behavior.insert(Behavior::FullScreenAuxiliary);}
            native.setCollectionBehavior(behavior);native.setLevel(NSModalPanelWindowLevel);
            if let Some((ax,ay))=anchor {
                if let Some((full,vis,_))=screen_metrics_for_point(mtm,ax as f64,ay as f64) {
                    let (x,y,w,h)=crate::compute_macos_tray_menu_frame_appkit((ax as f64,ay as f64),
                        (full.origin.x,full.origin.y,full.size.width,full.size.height),
                        (vis.origin.x,vis.origin.y,vis.size.width,vis.size.height),crate::SIDE_MENU_LOGICAL_W,crate::SIDE_MENU_MAX_LOGICAL_H,10.0);
                    native.setFrame_display(NSRect::new(NSPoint::new(x,y),NSSize::new(w,h)),true);
                }
            }
            #[allow(deprecated)]
            NSApplication::sharedApplication(mtm).activateIgnoringOtherApps(true);
            native.makeKeyAndOrderFront(None);native.orderFrontRegardless();
            *handle.state::<AppState>().menu_opened_at.lock().unwrap()=std::time::Instant::now();
        });
    });
}
pub fn is_menu_still_focused(window:&WebviewWindow)->bool {
    with_native_window(window,|_,native|native.isKeyWindow()).unwrap_or(false)
}

#[derive(serde::Serialize)]
pub struct DisplayChoice { id:String,name:String,selected:bool }
pub fn display_choices(app:&AppHandle) -> Vec<DisplayChoice> {
    let Some(mtm)=MainThreadMarker::new() else {return Vec::new();};
    let selected=app.state::<AppState>().settings.lock().unwrap().display_id.clone();
    displays(mtm).into_iter().map(|d|DisplayChoice{selected:selected.as_deref()==Some(d.id.as_str()),id:d.id,name:d.name}).collect()
}

#[cfg(test)]
mod recovery_tests {
    use super::*;
    fn rect(x: f64, y: f64, w: f64, h: f64) -> NSRect {
        NSRect::new(NSPoint::new(x, y), NSSize::new(w, h))
    }
    #[test]
    fn disconnected_display_recovers_to_visible_work_area() {
        let origin = recover_origin(rect(2200., 400., 420., 440.), &[rect(0., 0., 1440., 900.)]).unwrap();
        assert_eq!(origin, NSPoint::new(1020., 400.));
    }
    #[test]
    fn negative_coordinate_monitor_and_side_peeks_stay_put() {
        let areas = [rect(-1920., -300., 1920., 1080.), rect(0., 0., 1440., 900.)];
        assert!(recover_origin(rect(-600., 40., 420., 440.), &areas).is_none());
        assert!(recover_origin(rect(-2250., 0., 420., 440.), &areas).is_none());
        assert!(recover_origin(rect(1390., 0., 420., 440.), &areas).is_none());
    }
    #[test]
    fn oversized_window_and_missing_screens_are_safe() {
        assert_eq!(recover_origin(rect(3000., 2000., 900., 900.), &[rect(0., 0., 600., 600.)]), Some(NSPoint::new(0., 0.)));
        assert!(recover_origin(rect(0., 0., 420., 440.), &[]).is_none());
    }
}

#[derive(Clone, Debug, Default)]
pub struct MacFrontmostApp {
    pub pid: i32,
    pub bundle_id: String,
    pub localized_name: String,
}

static FRONTMOST_PID: AtomicI32 = AtomicI32::new(0);
static FRONTMOST_WATCHER_STARTED: AtomicBool = AtomicBool::new(false);
static FRONTMOST_APP_CACHE: OnceLock<RwLock<MacFrontmostApp>> = OnceLock::new();
static DISPLAY_SLEEPING: AtomicBool = AtomicBool::new(false);
static DISPLAY_SLEEP_WATCHER_STARTED: AtomicBool = AtomicBool::new(false);
static DISPLAY_SLEEP_TRACKER: std::sync::Mutex<crate::MacDisplaySleepTracker> =
    std::sync::Mutex::new(crate::MacDisplaySleepTracker::new());

/// Lock-free O(1) check of whether macOS displays are asleep or the user session is locked (#161).
#[inline]
pub fn is_display_sleeping() -> bool {
    DISPLAY_SLEEPING.load(Ordering::Acquire)
}

fn apply_display_sleep_transition(
    app: &AppHandle,
    update: impl FnOnce(&mut crate::MacDisplaySleepTracker) -> Option<bool>,
) {
    let transition = DISPLAY_SLEEP_TRACKER
        .lock()
        .ok()
        .and_then(|mut guard| update(&mut guard));
    let Some(sleeping) = transition else {
        return;
    };
    DISPLAY_SLEEPING.store(sleeping, Ordering::Release);
    let _ = app.emit_to("main", "kuro-display-sleep", sleeping);
    if sleeping {
        trim_idle_memory(true);
    }
}

/// Observes macOS display sleep, system sleep, fast-user-switch, and lock-screen
/// (`com.apple.screenIsLocked` / `com.apple.screenIsUnlocked`) transitions so background watchers
/// and the WebView render loop suspend immediately at 0 FPS and release idle caches whenever the
/// screen is off or locked, without falsely waking while still on the lock screen (#161).
pub fn ensure_display_sleep_watcher_on_main(app: &AppHandle) {
    use objc2::msg_send;
    use objc2::runtime::AnyClass;

    if DISPLAY_SLEEP_WATCHER_STARTED.swap(true, Ordering::AcqRel) {
        return;
    }
    let app_screens_sleep = app.clone();
    let app_system_sleep = app.clone();
    let app_session_resign = app.clone();
    let app_screens_wake = app.clone();
    let app_system_wake = app.clone();
    let app_session_active = app.clone();
    let app_screen_lock = app.clone();
    let app_screen_unlock = app.clone();
    objc2::rc::autoreleasepool(|_| {
        let center = NSWorkspace::sharedWorkspace().notificationCenter();
        let screens_sleep = NSString::from_str("NSWorkspaceScreensDidSleepNotification");
        let will_sleep = NSString::from_str("NSWorkspaceWillSleepNotification");
        let session_resign = NSString::from_str("NSWorkspaceSessionDidResignActiveNotification");
        let screens_wake = NSString::from_str("NSWorkspaceScreensDidWakeNotification");

        let on_screens_sleep = RcBlock::new(move |_: NonNull<NSNotification>| {
            apply_display_sleep_transition(&app_screens_sleep, |tr| tr.on_screens_sleep());
        });
        let on_system_sleep = RcBlock::new(move |_: NonNull<NSNotification>| {
            apply_display_sleep_transition(&app_system_sleep, |tr| tr.on_system_sleep());
        });
        let on_session_resign = RcBlock::new(move |_: NonNull<NSNotification>| {
            apply_display_sleep_transition(&app_session_resign, |tr| tr.on_session_resign());
        });
        let on_screens_wake = RcBlock::new(move |_: NonNull<NSNotification>| {
            apply_display_sleep_transition(&app_screens_wake, |tr| tr.on_screens_wake());
        });
        let on_system_wake = RcBlock::new(move |_: NonNull<NSNotification>| {
            apply_display_sleep_transition(&app_system_wake, |tr| tr.on_system_wake());
        });
        let on_session_active = RcBlock::new(move |_: NonNull<NSNotification>| {
            apply_display_sleep_transition(&app_session_active, |tr| tr.on_session_become_active());
        });
        let on_screen_lock = RcBlock::new(move |_: NonNull<NSNotification>| {
            apply_display_sleep_transition(&app_screen_lock, |tr| tr.on_screen_lock());
        });
        let on_screen_unlock = RcBlock::new(move |_: NonNull<NSNotification>| {
            apply_display_sleep_transition(&app_screen_unlock, |tr| tr.on_screen_unlock());
        });
        // NSWorkspace & NSDistributedNotificationCenter retain these observers for the app's lifetime.
        unsafe {
            center.addObserverForName_object_queue_usingBlock(
                Some(&*screens_sleep),
                None,
                Some(&NSOperationQueue::mainQueue()),
                &on_screens_sleep,
            );
            center.addObserverForName_object_queue_usingBlock(
                Some(&*will_sleep),
                None,
                Some(&NSOperationQueue::mainQueue()),
                &on_system_sleep,
            );
            center.addObserverForName_object_queue_usingBlock(
                Some(&*session_resign),
                None,
                Some(&NSOperationQueue::mainQueue()),
                &on_session_resign,
            );
            center.addObserverForName_object_queue_usingBlock(
                Some(&*screens_wake),
                None,
                Some(&NSOperationQueue::mainQueue()),
                &on_screens_wake,
            );
            center.addObserverForName_object_queue_usingBlock(
                Some(NSWorkspaceDidWakeNotification),
                None,
                Some(&NSOperationQueue::mainQueue()),
                &on_system_wake,
            );
            center.addObserverForName_object_queue_usingBlock(
                Some(NSWorkspaceSessionDidBecomeActiveNotification),
                None,
                Some(&NSOperationQueue::mainQueue()),
                &on_session_active,
            );
            if let Some(dist_cls) = AnyClass::get(c"NSDistributedNotificationCenter") {
                let dist_ptr: *const NSNotificationCenter = msg_send![dist_cls, defaultCenter];
                if let Some(dist_center) = dist_ptr.as_ref() {
                    let screen_locked = NSString::from_str("com.apple.screenIsLocked");
                    let screen_unlocked = NSString::from_str("com.apple.screenIsUnlocked");
                    dist_center.addObserverForName_object_queue_usingBlock(
                        Some(&*screen_locked),
                        None,
                        Some(&NSOperationQueue::mainQueue()),
                        &on_screen_lock,
                    );
                    dist_center.addObserverForName_object_queue_usingBlock(
                        Some(&*screen_unlocked),
                        None,
                        Some(&NSOperationQueue::mainQueue()),
                        &on_screen_unlock,
                    );
                }
            }
        }
    });
}

fn frontmost_app_store() -> &'static RwLock<MacFrontmostApp> {
    FRONTMOST_APP_CACHE.get_or_init(|| RwLock::new(MacFrontmostApp::default()))
}

unsafe fn store_frontmost_app_from_objc(app: *mut objc2::runtime::AnyObject) {
    use objc2::msg_send;

    if app.is_null() {
        return;
    }
    let pid: i32 = msg_send![app, processIdentifier];
    let bid_obj: *const NSString = msg_send![app, bundleIdentifier];
    let name_obj: *const NSString = msg_send![app, localizedName];
    let bundle_id = if !bid_obj.is_null() {
        (*bid_obj).to_string()
    } else {
        String::new()
    };
    let localized_name = if !name_obj.is_null() {
        (*name_obj).to_string()
    } else {
        String::new()
    };
    FRONTMOST_PID.store(pid, Ordering::Release);
    if let Ok(mut guard) = frontmost_app_store().write() {
        guard.pid = pid;
        guard.bundle_id = bundle_id;
        guard.localized_name = localized_name;
    }
}

fn refresh_frontmost_app_from_workspace_on_main() {
    use objc2::msg_send;
    use objc2::rc::autoreleasepool;
    use objc2::runtime::{AnyClass, AnyObject};

    autoreleasepool(|_| unsafe {
        let Some(cls) = AnyClass::get(c"NSWorkspace") else {
            return;
        };
        let ws: *mut AnyObject = msg_send![cls, sharedWorkspace];
        if ws.is_null() {
            return;
        }
        let app: *mut AnyObject = msg_send![ws, frontmostApplication];
        store_frontmost_app_from_objc(app);
    });
}

fn update_frontmost_cache_from_notification(notif: NonNull<NSNotification>) {
    use objc2::msg_send;
    use objc2::rc::autoreleasepool;
    use objc2::runtime::{AnyClass, AnyObject};

    autoreleasepool(|_| unsafe {
        let n: *const AnyObject = notif.as_ptr().cast();
        let user_info: *mut AnyObject = msg_send![n, userInfo];
        let mut app: *mut AnyObject = core::ptr::null_mut();
        if !user_info.is_null() {
            let key = NSString::from_str("NSWorkspaceApplicationKey");
            app = msg_send![user_info, objectForKey: &*key];
        }
        if app.is_null() {
            if let Some(cls) = AnyClass::get(c"NSWorkspace") {
                let ws: *mut AnyObject = msg_send![cls, sharedWorkspace];
                if !ws.is_null() {
                    app = msg_send![ws, frontmostApplication];
                }
            }
        }
        store_frontmost_app_from_objc(app);
    });
}

/// Registers a single main-thread `NSWorkspace` observer that keeps `cached_frontmost_pid()`
/// and `cached_frontmost_app()` fresh with zero background polling.
pub fn ensure_frontmost_app_watcher_on_main() {
    if FRONTMOST_WATCHER_STARTED.swap(true, Ordering::AcqRel) {
        return;
    }
    refresh_frontmost_app_from_workspace_on_main();
    objc2::rc::autoreleasepool(|_| {
        let center = NSWorkspace::sharedWorkspace().notificationCenter();
        let activate_name = NSString::from_str("NSWorkspaceDidActivateApplicationNotification");
        let observer = RcBlock::new(|notif: NonNull<NSNotification>| {
            update_frontmost_cache_from_notification(notif);
        });
        // NSWorkspace's notification center retains this observer for the lifetime of the app.
        unsafe {
            for name in [
                &*activate_name,
                NSWorkspaceDidWakeNotification,
                NSWorkspaceSessionDidBecomeActiveNotification,
            ] {
                center.addObserverForName_object_queue_usingBlock(
                    Some(name),
                    None,
                    Some(&NSOperationQueue::mainQueue()),
                    &observer,
                );
            }
        }
    });
}

/// Lock-free O(1) read of the frontmost macOS application's PID.
#[inline]
pub fn cached_frontmost_pid() -> i32 {
    FRONTMOST_PID.load(Ordering::Acquire)
}

/// Cheap thread-safe read of the cached frontmost macOS application's PID, bundle ID, and name.
pub fn cached_frontmost_app() -> MacFrontmostApp {
    frontmost_app_store()
        .read()
        .map(|g| g.clone())
        .unwrap_or_default()
}
