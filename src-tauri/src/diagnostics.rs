use serde::Serialize;
use std::collections::{HashMap, VecDeque};
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Mutex;
use std::sync::OnceLock;
use std::time::Instant;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager};

static APP_HANDLE: OnceLock<AppHandle> = OnceLock::new();
static LAST_EMIT_AT: OnceLock<Mutex<HashMap<String, Instant>>> = OnceLock::new();
static RECENT: OnceLock<Mutex<VecDeque<DiagnosticEvent>>> = OnceLock::new();
static NEXT_ID: AtomicU64 = AtomicU64::new(1);
static FILE_LOCK: OnceLock<Mutex<()>> = OnceLock::new();
static PANIC_HOOK_INSTALLED: AtomicBool = AtomicBool::new(false);
const RECENT_CAPACITY: usize = 400;
const NATIVE_LOG_MAX_BYTES: u64 = 2 * 1024 * 1024;
const NATIVE_FILE_EVENT_LIMIT: usize = 250;
const LOG_FILE: &str = "WithNing-diagnostics.jsonl";

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DiagnosticEvent {
    pub id: String,
    pub timestamp: String,
    pub level: &'static str,
    pub source: String,
    pub message: String,
    pub details: Option<serde_json::Value>,
}

pub fn install(app: AppHandle) {
    let _ = APP_HANDLE.set(app);
    if !PANIC_HOOK_INSTALLED.swap(true, Ordering::AcqRel) {
        let previous = std::panic::take_hook();
        std::panic::set_hook(Box::new(move |info| {
            let payload = info.payload().downcast_ref::<&str>().copied()
                .or_else(|| info.payload().downcast_ref::<String>().map(String::as_str))
                .unwrap_or("Rust panic with non-string payload");
            let location = info.location().map(|location| serde_json::json!({
                "file": location.file(), "line": location.line(), "column": location.column(),
            }));
            let backtrace = std::backtrace::Backtrace::force_capture().to_string();
            emit("rust-panic", payload.to_string(), Some(serde_json::json!({
                "location": location, "backtrace": backtrace,
            })));
            previous(info);
        }));
    }
}

pub fn emit(source: impl Into<String>, message: impl Into<String>, details: Option<serde_json::Value>) {
    let timestamp = SystemTime::now().duration_since(UNIX_EPOCH)
        .map(|value| value.as_millis().to_string()).unwrap_or_else(|_| "0".into());
    let event = DiagnosticEvent {
        id: format!("{}-{}", timestamp, NEXT_ID.fetch_add(1, Ordering::Relaxed)),
        timestamp, level: "error", source: source.into(), message: message.into(), details,
    };
    let recent = RECENT.get_or_init(|| Mutex::new(VecDeque::new()));
    if let Ok(mut events) = recent.lock() {
        if events.len() >= RECENT_CAPACITY { events.pop_front(); }
        events.push_back(event.clone());
    }
    if let Some(app) = APP_HANDLE.get() {
        persist_event(app, &event);
        let _ = app.emit("diag-log", event);
    }
}

pub fn take_pending() -> Vec<DiagnosticEvent> {
    RECENT.get_or_init(|| Mutex::new(VecDeque::new())).lock()
        .map(|mut events| events.drain(..).collect()).unwrap_or_default()
}

pub fn emit_throttled(source: impl Into<String>, message: impl Into<String>, details: Option<serde_json::Value>, interval: std::time::Duration) {
    let source = source.into();
    let now = Instant::now();
    let limits = LAST_EMIT_AT.get_or_init(|| Mutex::new(HashMap::new()));
    if let Ok(mut last) = limits.lock() {
        if last.get(&source).is_some_and(|time| now.duration_since(*time) < interval) { return; }
        last.insert(source.clone(), now);
    }
    emit(source, message, details);
}

pub fn log_directory(app: &AppHandle) -> tauri::Result<PathBuf> {
    app.path().app_log_dir().map(|path| path.join("WithNing"))
}

pub fn log_file_path(app: &AppHandle) -> Option<PathBuf> {
    log_directory(app).ok().map(|directory| directory.join(LOG_FILE))
}

fn persist_event(app: &AppHandle, event: &DiagnosticEvent) {
    let Some(path) = log_file_path(app) else { return; };
    let Some(parent) = path.parent() else { return; };
    let guard = FILE_LOCK.get_or_init(|| Mutex::new(()));
    let Ok(_guard) = guard.lock() else { return; };
    if fs::create_dir_all(parent).is_err() { return; }
    if fs::metadata(&path).map(|metadata| metadata.len() >= NATIVE_LOG_MAX_BYTES).unwrap_or(false) {
        let backup = parent.join(format!("{LOG_FILE}.1"));
        let _ = fs::remove_file(&backup);
        let _ = fs::rename(&path, backup);
    }
    let Ok(mut file) = OpenOptions::new().create(true).append(true).open(path) else { return; };
    if serde_json::to_writer(&mut file, event).is_ok() {
        let _ = file.write_all(b"\n");
        let _ = file.flush();
        if event.source == "rust-panic" { let _ = file.sync_data(); }
    }
}

pub fn recent_file_events(app: &AppHandle) -> Vec<serde_json::Value> {
    let Some(current) = log_file_path(app) else { return Vec::new(); };
    let Ok(legacy) = app.path().app_log_dir() else { return Vec::new(); };
    let backup = current.with_extension("jsonl.1");
    let guard = FILE_LOCK.get_or_init(|| Mutex::new(()));
    let Ok(_guard) = guard.lock() else { return Vec::new(); };
    let mut recent = VecDeque::new();
    // Read older logs in place so saved history survives the product rename.
    for path in [
        legacy.join("kuroning-diagnostics.jsonl.1"),
        legacy.join("kuroning-diagnostics.jsonl"),
        backup,
        current,
    ] {
        let Ok(contents) = fs::read_to_string(path) else { continue; };
        for line in contents.lines() {
            if let Ok(value) = serde_json::from_str::<serde_json::Value>(line) {
                if recent.len() >= NATIVE_FILE_EVENT_LIMIT { recent.pop_front(); }
                recent.push_back(value);
            }
        }
    }
    recent.into_iter().collect()
}
