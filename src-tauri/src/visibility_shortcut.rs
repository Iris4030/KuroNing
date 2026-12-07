//! Independent visibility hotkey with an expiring, window-owned recording lease.
use serde::Serialize;
use std::{str::FromStr, sync::{atomic::{AtomicBool, AtomicU32, AtomicU64, Ordering}, Mutex}, time::Duration};
use tauri::{AppHandle, Emitter, Manager, WebviewWindow};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    shortcut: String,
    default_shortcut: String,
    platform: String,
    registered: bool,
    recording: bool,
    recording_id: Option<u64>,
    message: String,
}
struct Recording { id: u64, owner: String, was_registered: bool }
struct Control { status: Status, recording: Option<Recording> }
pub struct VisibilityShortcut {
    control: Mutex<Control>,
    id: AtomicU32,
    down: AtomicBool,
    recording: AtomicBool,
    generation: AtomicU64,
}
impl Default for VisibilityShortcut {
    fn default() -> Self {
        let shortcut = crate::config::default_visibility_hotkey();
        Self {
            control: Mutex::new(Control { status: Status {
                shortcut: shortcut.clone(), default_shortcut: shortcut,
                platform: crate::config::visibility_hotkey_platform().into(),
                registered: false, recording: false, recording_id: None, message: String::new(),
            }, recording: None }),
            id: AtomicU32::new(0), down: AtomicBool::new(false), recording: AtomicBool::new(false), generation: AtomicU64::new(0),
        }
    }
}

pub fn normalize(value: &str) -> Result<String, String> {
    let (mut ctrl, mut alt, mut shift, mut meta) = (false, false, false, false);
    let mut key = None;
    for token in value.split('+') {
        match token.trim().to_ascii_lowercase().as_str() {
            "control" | "ctrl" => ctrl = true,
            "alt" | "option" => alt = true,
            "shift" => shift = true,
            "super" | "meta" | "command" | "cmd" => meta = true,
            raw => {
                if key.is_some() { return Err("请只按一个主键，配合修饰键使用".into()); }
                let raw = raw.strip_prefix("key").or_else(|| raw.strip_prefix("digit")).unwrap_or(raw);
                let normalized = if raw.len() == 1 && raw.as_bytes()[0].is_ascii_alphabetic() {
                    format!("Key{}", raw.to_ascii_uppercase())
                } else if raw.len() == 1 && raw.as_bytes()[0].is_ascii_digit() {
                    format!("Digit{raw}")
                } else if raw.strip_prefix('f').and_then(|v| v.parse::<u8>().ok()).is_some_and(|n| (1..=24).contains(&n)) {
                    raw.to_ascii_uppercase()
                } else {
                    const KEYS: &[&str] = &["Space", "Enter", "Tab", "Escape", "Backspace", "Delete", "Insert", "Home", "End", "PageUp", "PageDown", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Minus", "Equal", "BracketLeft", "BracketRight", "Backslash", "Semicolon", "Quote", "Backquote", "Comma", "Period", "Slash", "Numpad0", "Numpad1", "Numpad2", "Numpad3", "Numpad4", "Numpad5", "Numpad6", "Numpad7", "Numpad8", "Numpad9", "NumpadAdd", "NumpadSubtract", "NumpadMultiply", "NumpadDivide", "NumpadDecimal", "NumpadEnter"];
                    KEYS.iter().find(|key| key.eq_ignore_ascii_case(raw)).ok_or("这个按键暂不支持，请换一个组合")?.to_string()
                };
                key = Some(normalized);
            }
        }
    }
    let key = key.ok_or("请按下完整组合键")?;
    if !ctrl && !alt && !meta && !(key.starts_with('F') && key[1..].parse::<u8>().is_ok()) {
        return Err("请配合 Control、Alt/Option 或 Command/Win；也可以使用功能键 F1–F24".into());
    }
    if alt && shift && !ctrl && !meta && key == "KeyP" {
        return Err("Alt＋Shift＋P 已用于暂停监听，请换一个组合".into());
    }
    #[cfg(target_os="macos")]
    if alt && meta && !ctrl && !shift && key=="KeyH" {
        return Err("Command＋Option＋H 已用于切换 Mac 运行模式，请换一个组合".into());
    }
    let mut parts = Vec::new();
    if ctrl { parts.push("Control".to_string()); }
    if alt { parts.push("Alt".to_string()); }
    if shift { parts.push("Shift".to_string()); }
    if meta { parts.push("Super".to_string()); }
    parts.push(key);
    let canonical = parts.join("+");
    Shortcut::from_str(&canonical).map_err(|_| "这个按键暂不支持，请换一个组合")?;
    Ok(canonical)
}

trait Registrar {
    fn register(&self, shortcut: Shortcut) -> Result<(), String>;
    fn unregister(&self, shortcut: Shortcut) -> Result<(), String>;
}
struct OsRegistrar<'a>(&'a AppHandle);
impl Registrar for OsRegistrar<'_> {
    fn register(&self, shortcut: Shortcut) -> Result<(), String> {
        self.0.global_shortcut().register(shortcut).map_err(|e| format!("快捷键无法启用，可能已被系统或其他软件占用：{e}"))
    }
    fn unregister(&self, shortcut: Shortcut) -> Result<(), String> {
        self.0.global_shortcut().unregister(shortcut).map_err(|e| format!("无法更新快捷键：{e}"))
    }
}
impl VisibilityShortcut {
    fn accepts(&self, id: u32, pressed: bool) -> bool {
        if self.recording.load(Ordering::Acquire) || self.id.load(Ordering::Acquire) != id { return false; }
        if !pressed { self.down.store(false, Ordering::Release); return false; }
        !self.down.swap(true, Ordering::AcqRel)
    }
    fn begin(&self, control: &mut Control, owner: &str) -> Result<(), String> {
        if control.recording.is_some() { return Err("另一个窗口正在录入快捷键，请先完成或取消".into()); }
        self.recording.store(true, Ordering::Release);
        // Keep the OS reservation. Its events are routed to the recorder, so
        // macOS Command+H cannot fall through to the app's standard Hide menu.
        let id = self.generation.fetch_add(1, Ordering::AcqRel) + 1;
        control.recording = Some(Recording { id, owner: owner.into(), was_registered: control.status.registered });
        control.status.recording = true;
        control.status.recording_id = Some(id);
        control.status.message.clear();
        self.down.store(false, Ordering::Release);
        Ok(())
    }
    fn finish(&self, control: &mut Control, registrar: &impl Registrar, restore: bool) -> Result<(), String> {
        let lease = control.recording.take();
        let result = if restore && !control.status.registered && lease.as_ref().is_some_and(|lease| lease.was_registered) {
            registrar.register(Shortcut::from_str(&control.status.shortcut).map_err(|e| e.to_string())?)
        } else { Ok(()) };
        if restore && !control.status.registered && lease.as_ref().is_some_and(|lease| lease.was_registered) { control.status.registered = result.is_ok(); }
        control.status.recording = false;control.status.recording_id = None;
        self.recording.store(false, Ordering::Release);
        if !control.status.registered { self.id.store(0, Ordering::Release); }
        if let Err(error) = &result { control.status.message = format!("原快捷键暂时无法恢复：{error}"); }
        result
    }
    fn replace(&self, control: &mut Control, registrar: &impl Registrar, value: &str,
        mut persist: impl FnMut(&str) -> Result<(), String>) -> Result<(), String> {
        let canonical = match normalize(value) {
            Ok(value) => value,
            Err(error) => { let _ = self.finish(control, registrar, true);return Err(error); }
        };
        if control.status.registered && control.status.shortcut == canonical {
            let result = persist(&canonical);
            self.finish(control, registrar, false)?;
            control.status.message.clear();return result;
        }
        let new = Shortcut::from_str(&canonical).map_err(|e| e.to_string())?;
        let old = if control.status.registered { Shortcut::from_str(&control.status.shortcut).ok() } else { None };
        if let Err(error) = registrar.register(new) {
            let _ = self.finish(control, registrar, true);return Err(error);
        }
        if let Some(old) = old {
            if let Err(error) = registrar.unregister(old) {
                let _ = registrar.unregister(new);let _ = self.finish(control, registrar, false);return Err(error);
            }
            control.status.registered = false;
        }
        if let Err(error) = persist(&canonical) {
            let _ = registrar.unregister(new);
            if control.recording.is_some() { let _ = self.finish(control, registrar, true); }
            else if let Some(old) = old { control.status.registered = registrar.register(old).is_ok(); }
            return Err(error);
        }
        control.status.shortcut = canonical;control.status.registered = true;control.status.message.clear();
        if self.id.load(Ordering::Acquire) != new.id() { self.down.store(false, Ordering::Release); }
        self.id.store(new.id(), Ordering::Release);
        self.finish(control, registrar, false)
    }
}

fn publish(app: &AppHandle, status: &Status) { let _ = app.emit("kuro-visibility-shortcut", status); }
fn owns(control: &Control, owner: &str, token: Option<u64>) -> bool {
    control.recording.as_ref().is_some_and(|lease| lease.owner == owner && Some(lease.id) == token)
}
/// While this app's focused shortcut recorder owns a lease, report an occupied
/// app shortcut instead of executing it. Outside recording, pause behavior is unchanged.
pub fn report_recording_conflict(app: &AppHandle) -> bool {
    report_named_conflict(app,"此组合已用于暂停监听，请换一个。")
}
pub fn recording_active(app:&AppHandle)->bool {
    app.try_state::<VisibilityShortcut>().is_some_and(|state|state.recording.load(Ordering::Acquire))
}
pub fn report_named_conflict(app: &AppHandle, message:&'static str) -> bool {
    if !app.state::<VisibilityShortcut>().recording.load(Ordering::Acquire) { return false; }
    let handle = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let service = handle.state::<VisibilityShortcut>();let control = service.control.lock().unwrap();
        let Some(lease) = &control.recording else { return; };
        let owner = lease.owner.clone();let payload = serde_json::json!({"recordingId":lease.id,"message":message});
        drop(control);let _ = handle.emit_to(owner,"kuro-visibility-shortcut-recording-conflict",payload);
    });
    true
}
pub fn plugin() -> tauri::plugin::TauriPlugin<tauri::Wry> {
    tauri_plugin_global_shortcut::Builder::new().with_handler(|app, shortcut, event| {
        if crate::mac_application_mode::handle_shortcut(app,shortcut.id(),event.state()==ShortcutState::Pressed) {return;}
        let service = app.state::<VisibilityShortcut>();
        if service.recording.load(Ordering::Acquire) {
            if service.id.load(Ordering::Acquire) != shortcut.id() { return; }
            service.down.store(event.state() == ShortcutState::Pressed, Ordering::Release);
            let handle = app.clone();let key = *shortcut;let pressed = event.state() == ShortcutState::Pressed;
            tauri::async_runtime::spawn_blocking(move || {
                let service = handle.state::<VisibilityShortcut>();let control = service.control.lock().unwrap();
                let Some(lease) = &control.recording else { return; };
                if Shortcut::from_str(&control.status.shortcut).ok().is_none_or(|current| current.id() != key.id()) { return; }
                let owner = lease.owner.clone();
                let payload = serde_json::json!({ "recordingId": lease.id, "shortcut": control.status.shortcut, "pressed": pressed });
                drop(control);let _ = handle.emit_to(owner, "kuro-visibility-shortcut-recorded", payload);
            });
            return;
        }
        if !service.accepts(shortcut.id(), event.state() == ShortcutState::Pressed) { return; }
        let handle = app.clone();let id = shortcut.id();let generation = service.generation.load(Ordering::Acquire);
        tauri::async_runtime::spawn_blocking(move || {
            let service = handle.state::<VisibilityShortcut>();
            if !service.recording.load(Ordering::Acquire) && service.id.load(Ordering::Acquire) == id && service.generation.load(Ordering::Acquire) == generation {
                crate::set_pet_visible(&handle, !crate::is_pet_visible(&handle));
            }
        });
    }).build()
}
pub fn start(app: AppHandle) {
    tauri::async_runtime::spawn_blocking(move || {
        let saved = { let state = app.state::<crate::AppState>();let settings = state.settings.lock().unwrap();
            crate::config::visibility_hotkey_for_platform(&settings, crate::config::visibility_hotkey_platform()) };
        let service = app.state::<VisibilityShortcut>();let mut control = service.control.lock().unwrap();
        if control.recording.is_some() || control.status.registered { return; }
        if let Err(error) = service.replace(&mut control, &OsRegistrar(&app), &saved, |_| Ok(())) { control.status.message = error; }
        let status = control.status.clone();drop(control);publish(&app, &status);
    });
}
fn cancel_owned(app: &AppHandle, owner: &str, token: Option<u64>, message: &str) -> Status {
    let service = app.state::<VisibilityShortcut>();let mut control = service.control.lock().unwrap();
    if owns(&control, owner, token) {
        if service.finish(&mut control, &OsRegistrar(app), true).is_ok() { control.status.message = message.into(); }
    }
    let status = control.status.clone();drop(control);publish(app, &status);status
}
pub fn cancel_for_window(app: AppHandle, owner: &str) {
    let owner = owner.to_string();
    tauri::async_runtime::spawn_blocking(move || {
        let token = { let service = app.state::<VisibilityShortcut>();let control = service.control.lock().unwrap();
            control.recording.as_ref().filter(|lease| lease.owner == owner).map(|lease| lease.id) };
        if token.is_some() { cancel_owned(&app, &owner, token, "已取消录入，继续使用原快捷键"); }
    });
}
#[tauri::command]
pub fn get_visibility_shortcut(app: AppHandle) -> Status {
    app.state::<VisibilityShortcut>().control.lock().unwrap().status.clone()
}
#[tauri::command]
pub async fn begin_visibility_shortcut_recording(app: AppHandle, window: WebviewWindow) -> Result<Status, String> {
    let owner = window.label().to_string();
    tauri::async_runtime::spawn_blocking(move || {
        let service = app.state::<VisibilityShortcut>();let mut control = service.control.lock().unwrap();
        service.begin(&mut control, &owner)?;
        let status = control.status.clone();let token = status.recording_id;drop(control);publish(&app, &status);
        let handle = app.clone();
        std::thread::spawn(move || { std::thread::sleep(Duration::from_secs(30));
            cancel_owned(&handle, &owner, token, "录入已超时，继续使用原快捷键"); });
        Ok(status)
    }).await.map_err(|e| e.to_string())?
}
#[tauri::command]
pub async fn cancel_visibility_shortcut_recording(app: AppHandle, window: WebviewWindow, recording_id: u64) -> Result<Status, String> {
    let owner = window.label().to_string();
    tauri::async_runtime::spawn_blocking(move || Ok(cancel_owned(&app, &owner, Some(recording_id), "已取消录入，继续使用原快捷键")))
        .await.map_err(|e| e.to_string())?
}
#[tauri::command]
pub async fn set_visibility_shortcut(app: AppHandle, window: WebviewWindow, shortcut: String, recording_id: Option<u64>) -> Result<Status, String> {
    let owner = window.label().to_string();
    tauri::async_runtime::spawn_blocking(move || {
        let service = app.state::<VisibilityShortcut>();let mut control = service.control.lock().unwrap();
        if control.recording.is_some() && !owns(&control, &owner, recording_id) {
            return Err("录入状态已改变，请重新点击快捷键框".into());
        }
        if control.recording.is_none() && recording_id.is_some() { return Err("录入已结束，请重新点击快捷键框".into()); }
        let result = service.replace(&mut control, &OsRegistrar(&app), &shortcut, |canonical| {
            let state = app.state::<crate::AppState>();let mut settings = state.settings.lock().unwrap();let mut updated = settings.clone();
            crate::config::set_visibility_hotkey_for_platform(&mut updated, crate::config::visibility_hotkey_platform(), canonical);
            crate::config::try_save_settings(&updated).map_err(|e| format!("快捷键未保存：{e}"))?;
            *settings = updated.clone();drop(settings);let _ = app.emit("kuro-settings", updated);Ok(())
        });
        if let Err(error) = &result { control.status.message = error.clone(); }
        let status = control.status.clone();drop(control);publish(&app, &status);result.map(|_| status)
    }).await.map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{cell::RefCell, collections::HashSet};
    #[derive(Default)] struct FakeRegistrar { registered: RefCell<HashSet<u32>>, conflict: RefCell<Option<u32>> }
    impl Registrar for FakeRegistrar {
        fn register(&self, key: Shortcut) -> Result<(), String> {
            if self.conflict.borrow().is_some_and(|id| id == key.id()) || !self.registered.borrow_mut().insert(key.id()) { return Err("已占用".into()); }Ok(())
        }
        fn unregister(&self, key: Shortcut) -> Result<(), String> { self.registered.borrow_mut().remove(&key.id());Ok(()) }
    }
    #[test] fn normalization_and_supported_keys() {
        for (input, expected) in [("cmd+h", "Super+KeyH"), ("Control+H", "Control+KeyH"), ("Ctrl+Alt+1", "Control+Alt+Digit1"), ("Super+Shift+F12", "Shift+Super+F12"), ("F8", "F8"), ("Command+Space", "Super+Space"), ("Ctrl+ArrowLeft", "Control+ArrowLeft"), ("Ctrl+NumpadAdd", "Control+NumpadAdd")] {
            assert_eq!(normalize(input).unwrap(), expected);
        }
        for input in ["H", "Shift+H", "Alt+Shift+P", "Ctrl+H+J", "Ctrl", "Ctrl+F25", ""] { assert!(normalize(input).is_err(), "{input}"); }
    }
    #[test] fn recording_suppresses_toggle_and_press_hold_requires_release() {
        let service = VisibilityShortcut::default();service.id.store(12, Ordering::Release);
        assert!(!service.accepts(10, true));assert!(service.accepts(12, true));assert!(!service.accepts(12, true));
        service.recording.store(true, Ordering::Release);assert!(!service.accepts(12, false));assert!(!service.accepts(12, true));
        service.recording.store(false, Ordering::Release);assert!(!service.accepts(12, false));assert!(service.accepts(12, true));
    }
    #[test] fn cancelling_while_old_key_is_held_never_triggers_a_repeat_toggle() {
        let service = VisibilityShortcut::default();let registry = FakeRegistrar::default();let mut control = service.control.lock().unwrap();
        service.replace(&mut control, &registry, "Cmd+H", |_| Ok(())).unwrap();let id = service.id.load(Ordering::Acquire);
        service.begin(&mut control, "menu").unwrap();service.down.store(true, Ordering::Release);
        service.finish(&mut control, &registry, true).unwrap();assert!(!service.accepts(id, true));
        assert!(!service.accepts(id, false));assert!(service.accepts(id, true));
    }
    #[test] fn conflict_after_recording_restores_old_binding_and_does_not_save() {
        let service = VisibilityShortcut::default();let registry = FakeRegistrar::default();let mut control = service.control.lock().unwrap();
        service.replace(&mut control, &registry, "Command+H", |_| Ok(())).unwrap();let old = control.status.shortcut.clone();
        service.begin(&mut control, "menu").unwrap();assert_eq!(registry.registered.borrow().len(), 1);
        *registry.conflict.borrow_mut() = Some(Shortcut::from_str("Control+KeyK").unwrap().id());
        let mut saved = false;assert!(service.replace(&mut control, &registry, "Ctrl+K", |_| { saved = true;Ok(()) }).is_err());
        assert!(!saved);assert_eq!(control.status.shortcut, old);assert!(control.status.registered);assert!(!control.status.recording);
        assert!(registry.registered.borrow().contains(&Shortcut::from_str(&old).unwrap().id()));
    }
    #[test] fn save_failure_and_cancel_restore_old_binding_and_owner_isolation() {
        let service = VisibilityShortcut::default();let registry = FakeRegistrar::default();let mut control = service.control.lock().unwrap();
        service.replace(&mut control, &registry, "Ctrl+H", |_| Ok(())).unwrap();
        service.begin(&mut control, "menu").unwrap();let token = control.status.recording_id;
        assert!(owns(&control, "menu", token));assert!(!owns(&control, "main", token));assert!(!owns(&control, "menu", Some(999)));
        assert!(service.replace(&mut control, &registry, "Ctrl+K", |_| Err("磁盘不可写".into())).is_err());
        assert_eq!(control.status.shortcut, "Control+KeyH");assert!(control.status.registered);assert!(!control.status.recording);
        assert_eq!(registry.registered.borrow().len(), 1);
        service.begin(&mut control, "menu").unwrap();assert!(!owns(&control, "menu", token));
        service.finish(&mut control, &registry, true).unwrap();assert_eq!(registry.registered.borrow().len(), 1);assert!(control.status.registered);assert!(!service.recording.load(Ordering::Acquire));
    }
}
