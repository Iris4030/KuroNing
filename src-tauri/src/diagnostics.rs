use serde::Serialize;
use std::collections::{HashMap, VecDeque};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::sync::OnceLock;
use std::time::Instant;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter};

static APP_HANDLE: OnceLock<AppHandle> = OnceLock::new();
static LAST_EMIT_AT: OnceLock<Mutex<HashMap<String, Instant>>> = OnceLock::new();
static RECENT: OnceLock<Mutex<VecDeque<DiagnosticEvent>>> = OnceLock::new();
static NEXT_ID: AtomicU64 = AtomicU64::new(1);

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
        if events.len() == 60 { events.pop_front(); }
        events.push_back(event.clone());
    }
    if let Some(app) = APP_HANDLE.get() { let _ = app.emit("diag-log", event); }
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
