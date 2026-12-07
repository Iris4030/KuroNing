//! A session-only Mac activation policy. Each launch starts as an accessory.
use serde::Serialize;
use std::{str::FromStr, sync::{atomic::{AtomicBool, Ordering}, Mutex}, time::Duration};
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut};

pub const SHORTCUT: &str = "Alt+Super+KeyH";

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    pub available: bool,
    pub regular: bool,
    pub shortcut: &'static str,
    pub registered: bool,
    pub message: String,
}

#[derive(Default)]
pub struct MacApplicationMode {
    regular: AtomicBool,
    registered: AtomicBool,
    down: AtomicBool,
    message: Mutex<String>,
}

impl MacApplicationMode {
    fn status(&self) -> Status {
        Status { available: cfg!(target_os="macos"), regular:self.regular.load(Ordering::Acquire),
            shortcut:SHORTCUT, registered:self.registered.load(Ordering::Acquire), message:self.message.lock().unwrap().clone() }
    }
    fn accepts(&self, pressed: bool) -> bool {
        if !pressed { self.down.store(false,Ordering::Release);return false; }
        !self.down.swap(true,Ordering::AcqRel)
    }
}

fn publish(app:&AppHandle) { let _=app.emit("kuro-application-mode",app.state::<MacApplicationMode>().status()); }

#[cfg(target_os="macos")]
fn apply_on_main(app:&AppHandle,regular:bool)->Result<Status,String> {
    use objc2::MainThreadMarker;
    use objc2_app_kit::{NSApplication,NSApplicationActivationPolicy};
    let mtm=MainThreadMarker::new().ok_or("运行模式必须在主线程切换")?;
    let application=NSApplication::sharedApplication(mtm);
    let policy=if regular {NSApplicationActivationPolicy::Regular} else {NSApplicationActivationPolicy::Accessory};
    let accepted=application.setActivationPolicy(policy);
    let actual=application.activationPolicy();
    // AppKit can return false for an already-current policy. Read back the
    // actual policy so selecting the active button remains idempotent.
    if actual!=policy {
        return Err(format!("macOS 未能切换运行模式，请重试（目标 {policy:?}，当前 {actual:?}，接受 {accepted}）"));
    }
    let state=app.state::<MacApplicationMode>();state.regular.store(regular,Ordering::Release);
    let status=state.status();publish(app);Ok(status)
}

#[cfg(not(target_os="macos"))]
fn apply_on_main(_app:&AppHandle,_regular:bool)->Result<Status,String> {Err("此功能仅适用于 Mac".into())}

pub fn handle_shortcut(app:&AppHandle,id:u32,pressed:bool)->bool {
    if !cfg!(target_os="macos") || Shortcut::from_str(SHORTCUT).unwrap().id()!=id {return false;}
    let state=app.state::<MacApplicationMode>();
    if crate::visibility_shortcut::recording_active(app) {
        state.down.store(false,Ordering::Release);
        if pressed {crate::visibility_shortcut::report_named_conflict(app,"Command＋Option＋H 已用于切换 Mac 运行模式，请换一个组合");}
        return true;
    }
    if state.accepts(pressed) {
        let handle=app.clone();let _=app.run_on_main_thread(move||{
            let regular=!handle.state::<MacApplicationMode>().regular.load(Ordering::Acquire);
            if let Err(error)=apply_on_main(&handle,regular) {
                *handle.state::<MacApplicationMode>().message.lock().unwrap()=error;publish(&handle);
            }
        });
    }
    true
}

pub fn start(app:AppHandle) {
    if !cfg!(target_os="macos") {return;}
    // The startup path already sets `Accessory` through Tauri before creating the
    // tray icon. Calling `NSApplication::sharedApplication` again from setup can
    // abort during Launch Services registration on macOS, leaving an inert tray
    // icon and a blank window. Keep startup in the already-selected accessory
    // mode; `apply_on_main` remains for user initiated mode changes after setup.
    let state=app.state::<MacApplicationMode>();
    match app.global_shortcut().register(Shortcut::from_str(SHORTCUT).unwrap()) {
        Ok(())=>{state.registered.store(true,Ordering::Release);}
        Err(error)=>{*state.message.lock().unwrap()=format!("模式快捷键未能注册，可使用下方按钮切换：{error}");}
    }
    publish(&app);
}

#[tauri::command]
pub fn get_mac_application_mode(app:AppHandle)->Status {app.state::<MacApplicationMode>().status()}

#[tauri::command]
pub async fn set_mac_application_mode(app:AppHandle,regular:bool)->Result<Status,String> {
    let (tx,rx)=std::sync::mpsc::channel();let handle=app.clone();
    app.run_on_main_thread(move||{let _=tx.send(apply_on_main(&handle,regular));}).map_err(|e|e.to_string())?;
    tauri::async_runtime::spawn_blocking(move||rx.recv_timeout(Duration::from_secs(3)).map_err(|_|"主程序未响应，暂时无法切换模式".to_string()))
        .await.map_err(|e|e.to_string())??
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn always_defaults_to_accessory() {assert!(!MacApplicationMode::default().status().regular);}
    #[test] fn press_is_not_repeated_until_release() {
        let mode=MacApplicationMode::default();assert!(mode.accepts(true));assert!(!mode.accepts(true));
        assert!(!mode.accepts(false));assert!(mode.accepts(true));
    }
    #[test] fn mode_shortcut_is_distinct_from_visibility_default() {
        assert_ne!(Shortcut::from_str(SHORTCUT).unwrap().id(),Shortcut::from_str("Super+KeyH").unwrap().id());
    }
    #[cfg(target_os="macos")]
    #[test] fn visibility_recorder_rejects_the_reserved_mode_shortcut() {
        assert!(crate::visibility_shortcut::normalize("Cmd+Option+H").is_err());
    }
}
