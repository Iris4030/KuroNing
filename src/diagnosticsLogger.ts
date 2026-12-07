import { APP_VERSION } from './appRelease';

export type DiagnosticLevel = 'error' | 'warning' | 'info';
export interface DiagnosticEntry {
  id: string;
  timestamp: string;
  level: DiagnosticLevel;
  source: string;
  message: string;
  details?: unknown;
}
const LOG_KEY = 'kuroning-diagnostics-v1';
const CONTEXT_KEY = 'kuroning-diagnostics-context-v1';
const MAX_ENTRIES = 60;
const MAX_TEXT = 6000;
const throttleAt = new Map<string, number>();
const seenNativeIds = new Set<string>();
const watchedAudioContexts = new WeakSet<AudioContext>();
let initialized = false;
let originalConsoleError: typeof console.error | null = null;

function safeText(value: unknown): string {
  if (value instanceof Error) return `${value.name}: ${value.message}${value.stack ? `\n${value.stack}` : ''}`;
  if (typeof value === 'string') return value;
  try { return JSON.stringify(value) ?? String(value); } catch { return String(value); }
}

function readStored(): DiagnosticEntry[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(LOG_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((item): item is DiagnosticEntry =>
      Boolean(item) && typeof item === 'object' && typeof (item as DiagnosticEntry).timestamp === 'string' &&
      typeof (item as DiagnosticEntry).message === 'string').slice(-MAX_ENTRIES) : [];
  } catch { return []; }
}

export function readDiagnostics(): DiagnosticEntry[] { return readStored(); }

export function logDiagnostic(source: string, message: string, details?: unknown,
  level: DiagnosticLevel = 'error'): void {
  const entry: DiagnosticEntry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp: new Date().toISOString(), level,
    source: source.slice(0, 120), message: message.slice(0, MAX_TEXT),
    ...(details === undefined ? {} : { details }),
  };
  try {
    localStorage.setItem(LOG_KEY, JSON.stringify([...readStored(), entry].slice(-MAX_ENTRIES)));
  } catch { /* Diagnostics must never break the app if storage is unavailable or full. */ }
}

export function logNativeDiagnostic(payload: {
  id?: string; timestamp?: string; level?: DiagnosticLevel; source?: string; message?: string; details?: unknown;
}): void {
  const id = payload.id ? `native:${payload.id}` : '';
  if (id && (seenNativeIds.has(id) || readStored().some(entry => entry.id === id))) return;
  if (id) seenNativeIds.add(id);
  const nativeMs = Number(payload.timestamp);
  const timestamp = Number.isFinite(nativeMs) && nativeMs > 0 ? new Date(nativeMs).toISOString() : new Date().toISOString();
  const entry: DiagnosticEntry = {
    id: id || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp, level: payload.level ?? 'error', source: (payload.source ?? 'rust').slice(0, 120),
    message: (payload.message ?? 'Native diagnostic event').slice(0, MAX_TEXT),
    ...(payload.details === undefined ? {} : { details: payload.details }),
  };
  try { localStorage.setItem(LOG_KEY, JSON.stringify([...readStored(), entry].slice(-MAX_ENTRIES))); }
  catch { /* Diagnostics must never break the app if storage is unavailable or full. */ }
}

export function logDiagnosticThrottled(key: string, source: string, message: string,
  details?: unknown, intervalMs = 10_000, level: DiagnosticLevel = 'error'): void {
  const now = Date.now(), previous = throttleAt.get(key) ?? 0;
  if (now - previous < intervalMs) return;
  throttleAt.set(key, now);
  logDiagnostic(source, message, details, level);
}

export function updateDiagnosticContext(context: Record<string, unknown>): void {
  try { localStorage.setItem(CONTEXT_KEY, JSON.stringify({ timestamp: new Date().toISOString(), ...context })); }
  catch { /* Optional report context. */ }
}

export function readDiagnosticContext(): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(CONTEXT_KEY) ?? 'null');
    return value && typeof value === 'object' ? value as Record<string, unknown> : null;
  } catch { return null; }
}

export function clearDiagnostics(): void {
  try { localStorage.removeItem(LOG_KEY); } catch { /* Ignore unavailable storage. */ }
}

export function createDiagnosticReport(snapshot?: unknown): string {
  return JSON.stringify({
    app: 'KuroNing', version: APP_VERSION, createdAt: new Date().toISOString(),
    snapshot: snapshot ?? readDiagnosticContext(), logs: readStored(),
  }, null, 2);
}

export function watchAudioContext(context: AudioContext, owner: string): void {
  if (watchedAudioContexts.has(context)) return;
  watchedAudioContexts.add(context);
  let previous = context.state;
  context.addEventListener('statechange', () => {
    const state = context.state;
    if (state === 'running' || state === 'suspended') {
      logDiagnostic('audio-context', `AudioContext ${previous} → ${state}`, {
        owner, previous, state, audioTimestamp: new Date().toISOString(),
      }, 'info');
    }
    previous = state;
  });
}

export function initDiagnosticsLogger(options: { listenForTauri?: boolean } = {}): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;
  window.addEventListener('error', event => {
    const target = event.target;
    if (target && target !== window) {
      const element = target as HTMLElement;
      const url = 'src' in element ? String((element as HTMLImageElement | HTMLScriptElement).src ?? '')
        : 'href' in element ? String((element as HTMLLinkElement).href ?? '') : '';
      logDiagnostic('resource-load', `Failed to load ${element.tagName || 'resource'}`, { url });
      return;
    }
    logDiagnostic('window.error', event.message || 'Uncaught frontend error', {
      file: event.filename, line: event.lineno, column: event.colno,
      error: safeText(event.error),
    });
  }, true);
  window.addEventListener('unhandledrejection', event => {
    logDiagnostic('unhandledrejection', 'Unhandled promise rejection', { reason: safeText(event.reason) });
  });

  originalConsoleError = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    try { logDiagnostic('console.error', args.map(safeText).join(' ').slice(0, MAX_TEXT)); }
    finally { originalConsoleError?.(...args); }
  };

  if (options.listenForTauri && '__TAURI_INTERNALS__' in window) {
    void import('@tauri-apps/api/event').then(({ listen }) => listen<{
      id?: string; timestamp?: string; level?: DiagnosticLevel; source?: string; message?: string; details?: unknown;
    }>('diag-log', event => {
      logNativeDiagnostic(event.payload);
    })).catch(error => logDiagnostic('diagnostics', 'Could not subscribe to native diagnostic events', safeText(error), 'warning'));
  }
}
