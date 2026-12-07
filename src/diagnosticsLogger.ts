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
export const DIAGNOSTIC_MAX_ENTRIES = 400;
const MAX_STORAGE_CHARS = 1_250_000;
const MAX_DETAIL_CHARS = 20_000;
const MAX_TEXT = 8_000;
const MAX_DETAIL_DEPTH = 8;
const throttleAt = new Map<string, number>();
const seenNativeIds = new Set<string>();
const watchedAudioContexts = new WeakSet<AudioContext>();
const SESSION_ID = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
let initialized = false;
let originalConsoleError: typeof console.error | null = null;
let originalConsoleWarn: typeof console.warn | null = null;

function normalizeValue(value: unknown, depth = 0, seen = new WeakSet<object>()): unknown {
  if (value === null || value === undefined || typeof value === 'boolean') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : String(value);
  if (typeof value === 'string') return value.length > MAX_TEXT ? `${value.slice(0, MAX_TEXT)}…[截断]` : value;
  if (typeof value === 'bigint') return `${value}n`;
  if (typeof value === 'function') return `[Function ${value.name || 'anonymous'}]`;
  if (typeof value !== 'object') return String(value);
  if (depth >= MAX_DETAIL_DEPTH) return '[最大嵌套深度]';
  if (seen.has(value)) return '[Circular]';
  seen.add(value);
  try {
    if (value instanceof Error) {
      return { name: value.name, message: value.message, stack: value.stack?.slice(0, MAX_TEXT) };
    }
    if (typeof DOMException !== 'undefined' && value instanceof DOMException) {
      return { name: value.name, message: value.message };
    }
    if (typeof Element !== 'undefined' && value instanceof Element) {
      return { element: value.tagName.toLowerCase(), id: value.id || undefined,
        className: typeof value.className === 'string' ? value.className.slice(0, 200) : undefined };
    }
    if (value instanceof Date) return value.toISOString();
    if (Array.isArray(value)) return value.slice(0, 100).map(item => normalizeValue(item, depth + 1, seen));
    const result: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value).slice(0, 100)) {
      result[key.slice(0, 160)] = normalizeValue(item, depth + 1, seen);
    }
    if (Object.keys(value).length > 100) result.__truncatedKeys = Object.keys(value).length - 100;
    return result;
  } catch (error) {
    return `[无法读取对象: ${error instanceof Error ? error.message : String(error)}]`;
  } finally {
    seen.delete(value);
  }
}

function safeText(value: unknown): string {
  const normalized = normalizeValue(value);
  if (typeof normalized === 'string') return normalized;
  try { return JSON.stringify(normalized) ?? String(normalized); } catch { return String(normalized); }
}

function boundedDetails(value: unknown): unknown {
  const normalized = normalizeValue(value);
  try {
    const encoded = JSON.stringify(normalized) ?? 'null';
    return encoded.length > MAX_DETAIL_CHARS
      ? { truncated: true, originalCharacters: encoded.length, preview: encoded.slice(0, MAX_DETAIL_CHARS) }
      : normalized;
  } catch { return safeText(value).slice(0, MAX_DETAIL_CHARS); }
}

function readStored(): DiagnosticEntry[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(LOG_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((item): item is DiagnosticEntry =>
      Boolean(item) && typeof item === 'object' && typeof (item as DiagnosticEntry).timestamp === 'string' &&
      typeof (item as DiagnosticEntry).message === 'string').slice(-DIAGNOSTIC_MAX_ENTRIES) : [];
  } catch { return []; }
}

function persistEntries(entries: DiagnosticEntry[]): void {
  try {
    let retained = entries.slice(-DIAGNOSTIC_MAX_ENTRIES);
    let encoded = JSON.stringify(retained);
    while (encoded.length > MAX_STORAGE_CHARS && retained.length > 1) {
      retained = retained.slice(1);
      encoded = JSON.stringify(retained);
    }
    localStorage.setItem(LOG_KEY, encoded);
  } catch { /* Diagnostics must never break the app if storage is unavailable or full. */ }
}

export function readDiagnostics(): DiagnosticEntry[] { return readStored(); }

export function logDiagnostic(source: string, message: string, details?: unknown,
  level: DiagnosticLevel = 'error'): void {
  const entry: DiagnosticEntry = {
    id: `${SESSION_ID}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp: new Date().toISOString(), level,
    source: source.slice(0, 120), message: message.slice(0, MAX_TEXT),
    ...(details === undefined ? {} : { details: boundedDetails(details) }),
  };
  persistEntries([...readStored(), entry]);
}

export function logNativeDiagnostic(payload: {
  id?: string; timestamp?: string; level?: DiagnosticLevel; source?: string; message?: string; details?: unknown;
}): void {
  const id = payload.id ? `native:${payload.id}` : '';
  if (id && (seenNativeIds.has(id) || readStored().some(entry => entry.id === id))) return;
  if (id) seenNativeIds.add(id);
  const nativeMs = Number(payload.timestamp);
  const timestamp = Number.isFinite(nativeMs) && nativeMs > 0
    ? (String(payload.timestamp).includes('-') ? new Date(payload.timestamp!).toISOString() : new Date(nativeMs).toISOString())
    : new Date().toISOString();
  const entry: DiagnosticEntry = {
    id: id || `${SESSION_ID}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp, level: payload.level ?? 'error', source: (payload.source ?? 'rust').slice(0, 120),
    message: (payload.message ?? 'Native diagnostic event').slice(0, MAX_TEXT),
    ...(payload.details === undefined ? {} : { details: boundedDetails(payload.details) }),
  };
  persistEntries([...readStored(), entry]);
}

export function logDiagnosticThrottled(key: string, source: string, message: string,
  details?: unknown, intervalMs = 10_000, level: DiagnosticLevel = 'error'): void {
  const now = Date.now(), previous = throttleAt.get(key) ?? 0;
  if (now - previous < intervalMs) return;
  throttleAt.set(key, now);
  logDiagnostic(source, message, details, level);
}

export function updateDiagnosticContext(context: Record<string, unknown>): void {
  try {
    localStorage.setItem(CONTEXT_KEY, JSON.stringify({ sessionId: SESSION_ID,
      timestamp: new Date().toISOString(), ...(normalizeValue(context) as Record<string, unknown>) }));
  } catch { /* Optional report context. */ }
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

export function getDiagnosticEnvironmentSnapshot(): Record<string, unknown> {
  const nav = typeof navigator === 'undefined' ? null : navigator as Navigator & {
    deviceMemory?: number; userAgentData?: { platform?: string };
  };
  const perf = typeof performance === 'undefined' ? null : performance as Performance & {
    memory?: { usedJSHeapSize?: number; totalJSHeapSize?: number; jsHeapSizeLimit?: number };
  };
  return {
    appVersion: APP_VERSION, sessionId: SESSION_ID,
    runtime: {
      userAgent: nav?.userAgent, platform: nav?.userAgentData?.platform ?? nav?.platform,
      language: nav?.language, languages: nav?.languages?.slice(0, 5), online: nav?.onLine,
      hardwareConcurrency: nav?.hardwareConcurrency, deviceMemoryGB: nav?.deviceMemory,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    },
    page: {
      pathname: typeof location === 'undefined' ? undefined : location.pathname,
      visibility: typeof document === 'undefined' ? undefined : document.visibilityState,
      focused: typeof document === 'undefined' ? undefined : document.hasFocus(),
      readyState: typeof document === 'undefined' ? undefined : document.readyState,
      viewport: typeof window === 'undefined' ? undefined : { width: innerWidth, height: innerHeight,
        dpr: devicePixelRatio, scrollX, scrollY },
      screen: typeof screen === 'undefined' ? undefined : {
        width: screen.width, height: screen.height, availWidth: screen.availWidth, availHeight: screen.availHeight,
        colorDepth: screen.colorDepth,
      },
    },
    memory: perf?.memory ? { usedJSHeapSize: perf.memory.usedJSHeapSize,
      totalJSHeapSize: perf.memory.totalJSHeapSize, jsHeapSizeLimit: perf.memory.jsHeapSizeLimit } : undefined,
  };
}

export function createDiagnosticReport(snapshot?: unknown): string {
  return JSON.stringify({
    schema: 'kuroning-diagnostics-v2', app: 'KuroNing', version: APP_VERSION,
    createdAt: new Date().toISOString(), environment: getDiagnosticEnvironmentSnapshot(),
    snapshot: normalizeValue(snapshot ?? readDiagnosticContext()), logs: readStored(),
  }, null, 2);
}

export function watchAudioContext(context: AudioContext, owner: string): void {
  if (watchedAudioContexts.has(context)) return;
  watchedAudioContexts.add(context);
  let previous = context.state;
  context.addEventListener('statechange', () => {
    const state = context.state;
    logDiagnostic('audio-context', `AudioContext ${previous} → ${state}`, {
      owner, previous, state, audioTimestamp: new Date().toISOString(), baseLatency: context.baseLatency,
      outputLatency: 'outputLatency' in context ? (context as AudioContext & { outputLatency: number }).outputLatency : undefined,
    }, 'info');
    previous = state;
  });
}

function sanitizeResourceUrl(raw: string): string {
  try { const url = new URL(raw); url.search = ''; url.hash = ''; return url.toString(); }
  catch { return raw.slice(0, 500); }
}

function installLifecycleDiagnostics(): void {
  const lifecycle = (eventName: string, details: Record<string, unknown> = {}) =>
    logDiagnostic('lifecycle', eventName, { ...details, visibility: document.visibilityState,
      focused: document.hasFocus(), at: new Date().toISOString() }, 'info');
  window.addEventListener('focus', () => lifecycle('窗口获得焦点'));
  window.addEventListener('blur', () => lifecycle('窗口失去焦点'));
  document.addEventListener('visibilitychange', () => lifecycle('页面可见状态变化'));
  window.addEventListener('pageshow', event => lifecycle('页面显示', { persisted: event.persisted }));
  window.addEventListener('pagehide', event => lifecycle('页面隐藏', { persisted: event.persisted }));
  window.addEventListener('online', () => lifecycle('网络恢复'));
  window.addEventListener('offline', () => lifecycle('网络断开'));
  window.addEventListener('pointercancel', event => logDiagnostic('pointer', 'Pointer interaction cancelled', {
    pointerType: event.pointerType, button: event.button, target: normalizeValue(event.target),
  }, 'warning'));
  window.addEventListener('lostpointercapture', event => logDiagnostic('pointer', 'Pointer capture was lost', {
    pointerType: event.pointerType, button: event.button, target: normalizeValue(event.target),
  }, 'warning'));
  window.addEventListener('click', event => {
    const target = event.target instanceof Element ? event.target.closest<HTMLElement>('button,[role="button"],[data-action]') : null;
    if (!target) return;
    const action = target.dataset.action ?? target.dataset.kblayout ?? target.dataset.scale ?? target.id ?? target.tagName.toLowerCase();
    logDiagnostic('ui-action', 'Interface control activated', {
      action, id: target.id || undefined, disabled: 'disabled' in target ? Boolean((target as HTMLButtonElement).disabled) : false,
      pressed: target.getAttribute('aria-pressed'), panel: target.closest('[role="tabpanel"]')?.id || undefined,
    }, 'info');
  }, true);
  window.addEventListener('change', event => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement)) return;
    if (target instanceof HTMLInputElement && !['range', 'checkbox', 'radio'].includes(target.type)) return;
    const value = target instanceof HTMLInputElement && target.type === 'range' ? Number(target.value)
      : target instanceof HTMLInputElement ? target.checked : target.value;
    logDiagnostic('ui-control', '设置控件值发生变化', {
      id: target.id || undefined, name: target.name || undefined, type: target instanceof HTMLInputElement ? target.type : 'select', value,
    }, 'info');
  }, true);
  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => logDiagnosticThrottled('viewport-resize', 'lifecycle', '窗口或视口尺寸变化', {
      width: innerWidth, height: innerHeight, dpr: devicePixelRatio,
    }, 1000, 'info'), 250);
  });
  window.addEventListener('securitypolicyviolation', event => logDiagnostic('security-policy', '浏览器安全策略阻止资源或脚本', {
    blockedURI: sanitizeResourceUrl(event.blockedURI), effectiveDirective: event.effectiveDirective,
    violatedDirective: event.violatedDirective, sourceFile: sanitizeResourceUrl(event.sourceFile), line: event.lineNumber,
  }, 'warning'));
  window.addEventListener('rejectionhandled', () => logDiagnosticThrottled('late-rejection-handler', 'promise', 'Promise rejection was handled after being reported', undefined, 5000, 'warning'));
}

export function initDiagnosticsLogger(options: { listenForTauri?: boolean } = {}): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;
  installLifecycleDiagnostics();
  window.addEventListener('error', event => {
    const target = event.target;
    if (target && target !== window && target instanceof Element) {
      const element = target as HTMLElement & { src?: string; href?: string };
      const url = element.src ?? element.href ?? '';
      logDiagnosticThrottled(`resource:${element.tagName}:${url}`, 'resource-load', `Failed to load ${element.tagName.toLowerCase()}`, {
        element: element.tagName.toLowerCase(), id: element.id || undefined,
        url: sanitizeResourceUrl(url), isConnected: element.isConnected,
      }, 10_000, 'error');
      return;
    }
    logDiagnostic('window.error', event.message || 'Uncaught frontend error', {
      file: sanitizeResourceUrl(event.filename), line: event.lineno, column: event.colno,
      error: normalizeValue(event.error),
    });
  }, true);
  window.addEventListener('unhandledrejection', event => {
    logDiagnostic('unhandledrejection', 'Unhandled promise rejection', { reason: normalizeValue(event.reason) });
  });

  originalConsoleError = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    try { logDiagnostic('console.error', 'Console error', { args: args.map(value => normalizeValue(value)) }); }
    finally { originalConsoleError?.(...args); }
  };
  originalConsoleWarn = console.warn.bind(console);
  console.warn = (...args: unknown[]) => {
    try { logDiagnosticThrottled(`console.warn:${args.map(safeText).join('|').slice(0, 300)}`,
      'console.warn', 'Console warning', { args: args.map(value => normalizeValue(value)) }, 5000, 'warning'); }
    finally { originalConsoleWarn?.(...args); }
  };

  if (options.listenForTauri && '__TAURI_INTERNALS__' in window) {
    void import('@tauri-apps/api/event').then(({ listen }) => listen<{
      id?: string; timestamp?: string; level?: DiagnosticLevel; source?: string; message?: string; details?: unknown;
    }>('diag-log', event => {
      logNativeDiagnostic(event.payload);
    })).catch(error => logDiagnostic('diagnostics', 'Could not subscribe to native diagnostic events', safeText(error), 'warning'));
  }
}
