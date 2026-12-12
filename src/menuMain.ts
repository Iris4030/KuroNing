import { setPreviewLocale, translatePreview } from '../docs/ning-widget-layout-preview/previewLocale.js';
import { mountVisibilityShortcut } from './visibilityShortcut';
import { mountMacApplicationMode } from './macApplicationMode';
import { applyDeviceSettings, syncDeviceControls, deviceSettingsPatch, type DeviceSettings } from './deviceOptions';
import { normalizeKeyboardLayout, isKeyboardLayoutId } from './keyboardLayout';
import './previewDiagnostics';
import { nextDesktopPresence, type DesktopPresence, type PresenceAction } from './desktopPresence';
import { APP_VERSION, DOWNLOAD_PAGE_URL, AUTHOR_PAGE_URL, checkLatestReleaseVersion, type ReleaseVersionInfo } from './appRelease';
import { clearDiagnostics, createDiagnosticReport, DIAGNOSTIC_MAX_ENTRIES, initDiagnosticsLogger, logDiagnostic, logNativeDiagnostic, readDiagnostics } from './diagnosticsLogger';
import { isBoySkin, normalizeCharacterId, hasBoyTools } from './boySkins';
import { isBoyBrowserPreview } from './boyBrowserPreview';
import '../docs/ning-settings-ui-preview/preview.css';
import './menuNative.css';
import { BoyToolsMenuControls } from './boyToolsMenuControls';
import { invoke as tauriInvoke } from '@tauri-apps/api/core';
import { emit, listen } from '@tauri-apps/api/event';
import { DEFAULT_TAIL_KEY_IDS, type KeyboardOrientation, type TailKeyMode } from './catEngine';
import { DEFAULT_BUILTIN_CATS, retainedCatCatalog, type CatSkinConfig } from './catSkins';
import type { KeyboardLayoutId } from './keyboardLayout';
import {
  applyDomTranslations,
  isMacPlatform,
  localizeBreedName,
  normalizeLanguageSetting,
  setActiveLocale,
  t,
} from './i18n';

interface AppSettings extends DeviceSettings {
  x: number | null;
  y: number | null;
  scale: number;
  opacity?: number;
  alwaysOnTop: boolean;
  clickThroughLocked: boolean;
  showKeyBubbles: boolean;
  soundEnabled: boolean;
  typingSoundEnabled?: boolean;
  trackpadEnabled?: boolean;
  autostart: boolean;
  catBreed: string;
  keyboardLayout: KeyboardLayoutId;
  keyboardOrientation: KeyboardOrientation;
  privacyPasswordGuard: boolean;
  tailKeyMode: TailKeyMode;
  tailKeyIds: string[];
  renderMode?: '2d' | '3d';
  collarColor?: 'none' | 'red' | 'blue' | 'pink' | 'green';
  headphoneMode?: 'auto' | 'on' | 'off';
  fpsCap?: number;
  language?: string;
}

interface UpdateInfo {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  releaseUrl: string;
  assetName: string | null;
  downloadUrl: string | null;
  assetSha256: string | null;
  assetSize: number | null;
  installKind: string;
  notesSummary: string;
}

interface UpdateProgressEvent {
  stage: 'checking' | 'available' | 'up_to_date' | 'downloading' | 'verifying' | 'installing' | 'error';
  message: string;
  info?: UpdateInfo | null;
}

interface AdminStatus {
  supported: boolean;
  elevated: boolean;
  macInputDiag?: boolean;
}

type MenuTabId = 'appearance' | 'interact' | 'widgets' | 'system';

let inTauri = true;
initDiagnosticsLogger();

function invoke<T = unknown>(command: string, args?: Parameters<typeof tauriInvoke>[1],
  options?: Parameters<typeof tauriInvoke>[2]): Promise<T> {
  return tauriInvoke<T>(command, args, options).catch(error => {
    const detail = error instanceof Error ? { name: error.name, message: error.message, stack: error.stack } : String(error);
    logDiagnostic('tauri-invoke', `原生调用失败：${command}`, {
      command, argumentNames: args && typeof args === 'object' ? Object.keys(args).slice(0, 40) : [], error: detail,
    });
    throw error;
  });
}
let desktopPresence:DesktopPresence={visible:true,paused:false};
let presenceBusy=false;
function syncPresenceUI() {
  setToggleSwitch('sw-desktop-visible',desktopPresence.visible);
  setToggleSwitch('sw-desktop-paused',desktopPresence.paused);
  document.querySelector('#desktop-recovery')?.classList.toggle('hidden',desktopPresence.visible&&!desktopPresence.paused);
  document.querySelector('#desktop-recovery-text')!.textContent=t(desktopPresence.paused?'menu.desktop_paused':'menu.desktop_hidden');
  document.querySelectorAll<HTMLButtonElement>('[data-action="toggle-desktop-visible"],[data-action="toggle-desktop-paused"],[data-action="restore-desktop"]')
    .forEach(button=>button.disabled=presenceBusy);
}
async function refreshDesktopPresence() {
  if(inTauri)desktopPresence=await invoke<DesktopPresence>('get_desktop_presence');
  syncPresenceUI();
}
interface DisplayChoice {id:string;name:string;selected:boolean}
async function refreshDesktopDisplays() {
  const available=isMacPlatform()||isBoyBrowserPreview();
  document.querySelector('#desktop-display-row')!.classList.toggle('hidden',!available);if(!available)return;
  const choices=inTauri?await invoke<DisplayChoice[]>('get_display_choices'):[{id:'preview-main',name:t('menu.desktop_display_preview'),selected:false}];
  const select=document.querySelector<HTMLSelectElement>('#desktop-display')!;
  select.replaceChildren(new Option(t('menu.desktop_free'),''),...choices.map(choice=>new Option(choice.name,choice.id,false,choice.selected)));
}
type MacPermissions = { accessibility: boolean; inputMonitoring: boolean };

async function refreshMacPermissions(): Promise<void> {
  if (!isMacPlatform()) return;
  const status = inTauri ? await invoke<MacPermissions>('get_macos_permissions').catch(() => null) : null;
  document.querySelectorAll<HTMLElement>('.mac-permission').forEach(card => {
    const action = card.querySelector<HTMLButtonElement>('button')!;
    const key = card.dataset.permission as keyof MacPermissions;
    const granted = status?.[key] === true;
    action.textContent = !inTauri ? '网页无法检查' : granted ? '✓ 已授权' : status ? '去开启' : '重新检查';
    action.disabled = granted || !inTauri;
    action.toggleAttribute('data-retry', inTauri && !status);
    card.classList.toggle('is-granted', granted);
    card.classList.toggle('is-unavailable', !inTauri);
    card.classList.remove('hidden');
  });
}
async function changeDesktopPresence(action:PresenceAction) {
  if(presenceBusy)return;
  presenceBusy=true;syncPresenceUI();
  const error=document.querySelector<HTMLElement>('#desktop-presence-error')!;error.hidden=true;
  try {
    desktopPresence=inTauri?await invoke<DesktopPresence>('set_desktop_presence',{action}):nextDesktopPresence(desktopPresence,action);
    if(!inTauri&&isBoyBrowserPreview())window.parent.postMessage({type:'boy-preview-presence',state:desktopPresence},location.origin);
  }catch {error.hidden=false;error.textContent=t('menu.desktop_error');}
  finally {presenceBusy=false;syncPresenceUI();}
}
let settings: AppSettings = {
  x: null,
  y: null,
  scale: 1,
  opacity: 1,
  alwaysOnTop: true,
  clickThroughLocked: false,
  showKeyBubbles: true,
  soundEnabled: true,
  typingSoundEnabled: false,
  autostart: true,
  catBreed: 'test-boy',
  keyboardLayout: isMacPlatform() ? 'macbook' : '65',
  keyboardOrientation: 'cat',
  whiteKeyboard: true,
  tabletMode: 'mouse',
  privacyPasswordGuard: true,
  tailKeyMode: 'smart',
  tailKeyIds: [...DEFAULT_TAIL_KEY_IDS],
  renderMode: '3d',
  collarColor: 'none',
  headphoneMode: 'off',
  fpsCap: 0,
  language: 'auto',
};

let catList: CatSkinConfig[] = [...DEFAULT_BUILTIN_CATS];
const previewSettingsKey = () => `withning-preview-settings-${isMacPlatform() ? 'macos' : 'windows'}`;
let resolvedBackendLocale: string | null = null;
let sliderDragging = false;
let opacitySliderDragging = false;
let currentAppVersion = APP_VERSION;
let cachedUpdateInfo: ReleaseVersionInfo | null = null;
let updateBusy = false;
let activeTab: MenuTabId = 'appearance';
let settingsPatchSeq = 0;
let adminStatus: AdminStatus = { supported: false, elevated: false, macInputDiag: false };

const menuEl = document.getElementById('context-menu') as HTMLDivElement;
const tabBodyEl = document.getElementById('menu-tab-body') as HTMLDivElement | null;
const breedPillsEl = document.getElementById('breed-pills') as HTMLDivElement;
const scaleSliderEl = document.getElementById('scale-slider') as HTMLInputElement;
const scaleValueEl = document.getElementById('scale-value') as HTMLButtonElement;
const opacitySliderEl = document.getElementById('opacity-slider') as HTMLInputElement | null;
const opacityValueEl = document.getElementById('opacity-value') as HTMLButtonElement | null;
const tailModeBadgeEl = document.getElementById('tail-mode-badge') as HTMLSpanElement;
const tailKeysCountEl = document.getElementById('tail-keys-count') as HTMLSpanElement;
const btnOpenTailPickerEl = document.getElementById('btn-open-tail-picker') as HTMLButtonElement | null;
const langSelectEl = document.getElementById('lang-select') as HTMLSelectElement | null;
const btnHeaderAdminEl = document.getElementById('btn-header-admin') as HTMLButtonElement | null;
const btnRestartAdminEl = document.getElementById('btn-restart-admin') as HTMLButtonElement | null;
const adminRestartLabelEl = document.getElementById('admin-restart-label') as HTMLSpanElement | null;
const btnMacInputDiagEl = document.getElementById('btn-mac-input-diag') as HTMLButtonElement | null;
const macInputDiagLabelEl = document.getElementById('mac-input-diag-label') as HTMLSpanElement | null;
const btnCheckUpdateEl = document.getElementById('btn-check-update') as HTMLButtonElement | null;
const lockKbdEl = document.getElementById('lock-kbd') as HTMLElement | null;
const diagnosticsCountEl = document.getElementById('diagnostics-count') as HTMLElement | null;
const diagnosticsListEl = document.getElementById('diagnostics-log-list') as HTMLPreElement | null;
const diagnosticsStatusEl = document.getElementById('diagnostics-status') as HTMLElement | null;
const diagnosticsPathWrap = document.getElementById('diagnostics-saved-path') as HTMLElement | null;
const diagnosticsPathInput = document.getElementById('diagnostics-path') as HTMLInputElement | null;
const diagnosticsCopyPathButton = document.getElementById('diagnostics-copy-path') as HTMLButtonElement | null;
let lastSavedDiagnosticsPath = '';

function renderDiagnostics(): void {
  const entries = readDiagnostics();
  if (diagnosticsCountEl) diagnosticsCountEl.textContent = `${entries.length} / ${DIAGNOSTIC_MAX_ENTRIES}`;
  if (diagnosticsListEl && !diagnosticsListEl.classList.contains('hidden')) {
    diagnosticsListEl.textContent = entries.length ? [...entries].reverse().map(entry => {
      const details = entry.details === undefined ? '' : `\n  ${JSON.stringify(entry.details)}`;
      return `[${entry.timestamp}] [${entry.level}] ${entry.source}: ${entry.message}${details}`;
    }).join('\n\n') : '暂无日志';
  }
}

function bindDiagnosticsControls(): void {
  const view = document.getElementById('diagnostics-view');
  const copy = document.getElementById('diagnostics-copy');
  const save = document.getElementById('diagnostics-save');
  const clear = document.getElementById('diagnostics-clear');
  diagnosticsCopyPathButton?.addEventListener('click', async event => {
    event.preventDefault();event.stopPropagation();
    if (!lastSavedDiagnosticsPath || !diagnosticsPathInput) return;
    try {
      await navigator.clipboard.writeText(lastSavedDiagnosticsPath);
    } catch {
      diagnosticsPathInput.focus();diagnosticsPathInput.select();
      if (!document.execCommand('copy')) {
        if (diagnosticsStatusEl) diagnosticsStatusEl.textContent = '复制失败，请选中路径后手动复制';
        return;
      }
    }
    if (diagnosticsStatusEl) diagnosticsStatusEl.textContent = '保存位置已复制';
  });
  view?.addEventListener('click', event => {
    event.preventDefault(); event.stopPropagation();
    diagnosticsListEl?.classList.toggle('hidden');
    if (view instanceof HTMLButtonElement) view.textContent = diagnosticsListEl?.classList.contains('hidden') ? '查看日志' : '收起日志';
    renderDiagnostics();
  });
  copy?.addEventListener('click', async event => {
    event.preventDefault(); event.stopPropagation();
    const button = copy as HTMLButtonElement;
    button.disabled = true;
    try {
      let native: Record<string, unknown> = {};
      if (inTauri) {
        try { native = await invoke<Record<string, unknown>>('get_diagnostics_snapshot', { includeFileDiagnostics: true }); }
        catch (error) { logDiagnostic('diagnostics-report', 'Native snapshot unavailable', String(error), 'warning'); }
      }
      for (const key of ['nativeDiagnostics', 'nativeFileDiagnostics']) {
        const nativeDiagnostics = native[key];
        if (Array.isArray(nativeDiagnostics)) for (const entry of nativeDiagnostics) {
          if (entry && typeof entry === 'object') logNativeDiagnostic(entry as Parameters<typeof logNativeDiagnostic>[0]);
        }
      }
      const report = createDiagnosticReport({ ...native, character: settings.catBreed, scale: settings.scale });
      try { await navigator.clipboard.writeText(report); }
      catch {
        const temp = document.createElement('textarea'); temp.value = report;
        temp.style.position = 'fixed'; temp.style.opacity = '0'; document.body.append(temp); temp.select();
        const copied = document.execCommand('copy'); temp.remove();
        if (!copied) throw new Error('clipboard unavailable');
      }
      if (diagnosticsStatusEl) diagnosticsStatusEl.textContent = '诊断报告已复制';
    } catch (error) {
      logDiagnostic('diagnostics-report', 'Could not copy report', String(error));
      if (diagnosticsStatusEl) diagnosticsStatusEl.textContent = '复制失败，请展开日志后手动复制';
    } finally { button.disabled = false; renderDiagnostics(); }
  });
  save?.addEventListener('click', async event => {
    event.preventDefault(); event.stopPropagation();
    const button = save as HTMLButtonElement;
    button.disabled = true;
    try {
      let native: Record<string, unknown> = {};
      if (inTauri) native = await invoke<Record<string, unknown>>('get_diagnostics_snapshot', { includeFileDiagnostics: true });
      for (const key of ['nativeDiagnostics', 'nativeFileDiagnostics']) {
        const entries = native[key];
        if (Array.isArray(entries)) for (const entry of entries) {
          if (entry && typeof entry === 'object') logNativeDiagnostic(entry as Parameters<typeof logNativeDiagnostic>[0]);
        }
      }
      const report = createDiagnosticReport({ ...native, character: settings.catBreed, scale: settings.scale, activeTab });
      if (inTauri) {
        const path = await invoke<string>('save_diagnostics_report', { report });
        lastSavedDiagnosticsPath = path;
        if (diagnosticsPathInput) diagnosticsPathInput.value = path;
        if (diagnosticsPathWrap) diagnosticsPathWrap.hidden = false;
        if (diagnosticsStatusEl) diagnosticsStatusEl.textContent = '报告已保存；可复制下方位置';
      } else {
        const fileName = `WithNing-diagnostics-${Math.floor(Date.now() / 1000)}.json`;
        const url = URL.createObjectURL(new Blob([report], { type: 'application/json' }));
        const link = document.createElement('a'); link.href = url; link.download = fileName;
        link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        lastSavedDiagnosticsPath = `浏览器下载目录/${fileName}`;
        if (diagnosticsPathInput) diagnosticsPathInput.value = lastSavedDiagnosticsPath;
        if (diagnosticsPathWrap) diagnosticsPathWrap.hidden = false;
        if (diagnosticsStatusEl) diagnosticsStatusEl.textContent = '报告已下载；浏览器不提供绝对保存路径，可复制文件名位置';
      }
    } catch (error) {
      logDiagnostic('diagnostics-report', 'Could not save report file', String(error));
      if (diagnosticsStatusEl) diagnosticsStatusEl.textContent = '保存失败；可以尝试复制报告';
    } finally { button.disabled = false; renderDiagnostics(); }
  });
  clear?.addEventListener('click', event => {
    event.preventDefault(); event.stopPropagation();
    clearDiagnostics(); renderDiagnostics();
    if (diagnosticsStatusEl) diagnosticsStatusEl.textContent = '日志已清空';
  });
  window.addEventListener('storage', event => {
    if (event.key === 'kuroning-diagnostics-v1') renderDiagnostics();
  });
  renderDiagnostics();
}

function formatHeaderCatName(cat: CatSkinConfig): string {
  if (cat.id === 'test-boy') return '陪伴宁';
  const emoji = cat.emoji || '🐱';
  const displayName = localizeBreedName(cat.id, cat.name, cat.builtin);
  const bareName =
    cat.emoji && displayName.startsWith(cat.emoji)
      ? displayName.slice(cat.emoji.length).trimStart()
      : displayName;
  return `${emoji} KuroCat · ${bareName}`;
}

function switchTab(nextTab: MenuTabId): void {
  activeTab = nextTab;
  document.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => {
    const isActive = btn.dataset.tab === activeTab;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
  });
  document.querySelectorAll<HTMLElement>('[data-tab-panel]').forEach((panel) => {
    panel.classList.toggle('hidden', panel.dataset.tabPanel !== activeTab);
  });
  if (tabBodyEl) {
    tabBodyEl.scrollTop = 0;
  }
}

/** Reuse native handlers while matching the confirmed v17 DOM and shared stylesheet. */
function arrangeMenuSections(): void {
  const get = (id: string) => document.getElementById(id)!;
  const rowOf = (selector: string) => document.querySelector<HTMLElement>(selector)!.closest<HTMLElement>('.setting-row')!;
  const move = (selector: string, host: HTMLElement) => host.append(rowOf(selector));
  get('context-menu').classList.add('settings');
  document.querySelector('.menu-header-row')!.classList.add('settings-header');
  get('menu-header').classList.add('settings-name');
  document.querySelector('.menu-header-caption')!.classList.add('settings-caption');
  document.querySelector('.menu-tabs')!.classList.add('tabs');
  get('menu-tab-body').classList.add('settings-body');
  document.querySelector('.tab-footer')!.classList.add('settings-footer');
  const footer = document.createElement('div');footer.className = 'footer-buttons';
  const footerHost = document.querySelector('.tab-footer')!;
  footer.append(...Array.from(footerHost.querySelectorAll(':scope > .footer-btn')));footerHost.prepend(footer);
  const appearance = document.querySelector<HTMLElement>('[data-tab-panel="appearance"]')!;
  const first = appearance.querySelector<HTMLElement>('.menu-card')!;
  for (const name of ['scale','opacity']) {
    const row = document.createElement('div');row.className = 'setting-row';
    const label = document.createElement('label');label.className = 'setting-label';
    label.htmlFor = `${name}-slider`;label.textContent = name === 'scale' ? '尺寸缩放' : '不透明度';
    const controls = document.createElement('div');controls.className = 'slider';
    controls.append(get(`${name}-slider`),get(`${name}-value`));row.append(label,controls);first.append(row);
  }
  appearance.querySelector('.menu-card-sliders')?.remove();
  const keyboard = get('appearance-keyboard-host');keyboard.querySelector('.card-head')?.remove();
  const layout = rowOf('[data-kblayout]');layout.querySelector('.setting-label')!.textContent = '键盘样式';
  layout.querySelector('[data-i18n]')?.removeAttribute('data-i18n');keyboard.prepend(layout);
  const finish = rowOf('[data-finish]');finish.querySelector('.setting-label')!.remove();
  finish.className = 'macbook-finish-slot';finish.id = 'keyboard-color-slot';keyboard.append(finish);
  const orientation = rowOf('[data-kborient]');orientation.querySelector('.setting-label')!.textContent = '键盘朝向';
  orientation.querySelector('.setting-label')!.removeAttribute('data-i18n');keyboard.append(orientation);
  const pointer = get('pointer-card');
  move('[data-tabletmode]',pointer);move('[data-headphonemode]',pointer);
  // The empty MacBook finish slot remains reserved when another layout is selected.
  keyboard.append(...Array.from(pointer.children));pointer.remove();
  ['keyboard-layout-host','keyboard-orientation-host','appearance-keyboard-color-host','trackpad-status'].forEach(id=>get(id)?.remove());
  const windowCard = get('appearance-window-card');
  const visibleRow = document.createElement('div');visibleRow.className = 'setting-row native-visibility-row';
  const visible = get('sw-desktop-visible'), shortcut = get('visibility-shortcut');
  const visibleLabel=visible.querySelector<HTMLElement>('.toggle-label')!;visibleLabel.id='native-visible-label';visible.setAttribute('aria-labelledby',visibleLabel.id);
  visibleRow.append(visibleLabel,shortcut,visible);windowCard.append(visibleRow);
  const visibleNote = windowCard.querySelector('.desktop-presence-note')!;windowCard.append(visibleNote);
  windowCard.append(get('sw-lock'));
  const hint = document.createElement('p');hint.className='inline-status';hint.textContent='按住 Shift 可暂时选中并操作';windowCard.append(hint);
  ['appearance-visible-host','appearance-shortcut-host','system-device-host','style-card','keyboard-tail-card'].forEach(id=>get(id)?.remove());
  document.querySelector('.device-options')?.remove();
  const interaction = document.querySelector<HTMLElement>('[data-tab-panel="interact"]')!;
  const interactionGroup = document.createElement('section');interactionGroup.className = 'menu-card';
  for (const id of ['sw-typing-sound','sw-bubbles','sw-sound','sw-daily-count','sw-privacy']) interactionGroup.append(get(id));
  interaction.replaceChildren(interactionGroup);
  const tools = get('boy-tools-card'), controls = tools.querySelector('.boy-tools-controls')!;
  const flower = get('sunflower-settings'), dog = get('sw-dog').closest<HTMLElement>('.menu-card')!;
  controls.prepend(flower,dog);
  tools.querySelector('.card-head')?.remove();tools.classList.remove('menu-card');
  const system = document.querySelector<HTMLElement>('[data-tab-panel="system"]')!, general = get('general-settings-card');
  general.querySelector('.card-title')!.textContent = '应用设置';general.querySelector('.card-title')!.removeAttribute('data-i18n');
  general.append(get('accessibility-permission'), get('input-monitoring-permission'));
  const mode = get('mac-application-mode'), modeCard = document.createElement('section');modeCard.className='menu-card native-mac-mode';
  modeCard.innerHTML='<h2>Mac 运行模式</h2>';modeCard.append(mode);system.insertBefore(modeCard,get('diagnostics-card'));
  const maintenance = document.createElement('section');maintenance.className='menu-card maintenance-actions';
  maintenance.append(get('sys-action-row'),get('btn-mac-input-diag'));system.insertBefore(maintenance,get('diagnostics-card'));
  get('btn-desktop-shortcut')?.remove();
  // Keep native-only recovery handlers out of the confirmed four-page directory.
  ['desktop-presence-card','desktop-recovery','system-display-host','system-mac-mode-host','btn-restart-admin'].forEach(id=>get(id)?.classList.add('hidden'));
  document.querySelector('[data-fpscap="60"]')?.remove();
  const diagnostics = get('diagnostics-card');diagnostics.querySelector('.card-title')!.textContent='诊断';
  get('diagnostics-save').textContent='保存报告';get('diagnostics-clear').textContent='清空日志';
  get('diagnostics-view').classList.add('hidden');get('diagnostics-copy').classList.add('hidden');
  diagnostics.querySelector('.diagnostics-status')?.classList.add('hidden');get('diagnostics-count').classList.add('hidden');
  get('my-release-link').textContent='下载新版本';
  for(const [id,label] of [['sw-privacy','输密码时闭眼防窥'],['sw-top','始终置顶'],['sw-autostart','开机启动']]){const text=get(id).querySelector('.toggle-label')!;text.textContent=label;text.removeAttribute('data-i18n');}
  document.querySelectorAll('.menu-card').forEach(el=>el.classList.add('group'));
  document.querySelectorAll('.setting-row').forEach(el=>el.classList.add('row'));
  document.querySelectorAll('.setting-label').forEach(el=>el.classList.add('label'));
  document.querySelectorAll('.seg-control').forEach(el=>el.classList.add('segments'));
  document.querySelectorAll('.sub-action-btn,.footer-btn').forEach(el=>el.classList.add('action'));
}

function renderFooterUpdateState(customLabel?: string): void {
  const hint = document.getElementById('update-hint');
  if (btnCheckUpdateEl) {
    btnCheckUpdateEl.disabled = updateBusy;
    btnCheckUpdateEl.classList.remove('update-ready');
  }
  if (!hint) return;
  hint.textContent = customLabel ?? '检查更新';
  hint.title = `v${currentAppVersion}`;
}

function showUpdateStatus(message: string): void {
  const status = document.getElementById('update-status')!;
  status.textContent = message;
  status.hidden = !message;
}

function showVersionResult(info: ReleaseVersionInfo): void {
  showUpdateStatus(info.hasUpdate
    ? t('toast.available', { ver: info.latestVersion })
    : t('toast.up_to_date', { ver: info.currentVersion }));
}

function closeMenu(): void {
  if (!inTauri) {
    if (isBoyBrowserPreview()) window.parent.postMessage({ type: 'boy-preview-menu-close' }, location.origin);
    return;
  }
  void invoke('close_context_menu').catch(() => {});
}

function updateScaleSliderVisual(scaleVal: number): void {
  const pctNum = Math.round(Math.max(20, Math.min(150, scaleVal * 100)));
  if (scaleSliderEl) {
    scaleSliderEl.value = String(pctNum);
    const fillPct = ((pctNum - 20) / (150 - 20)) * 100;
    scaleSliderEl.style.setProperty('--pct', `${fillPct.toFixed(1)}%`);
  }
  if (scaleValueEl) {
    scaleValueEl.textContent = `${pctNum}%`;
  }
}

function normalizeOpacity(opacityVal: number | undefined): number {
  if (typeof opacityVal !== 'number' || !Number.isFinite(opacityVal)) return 1;
  const normalized = opacityVal >= 10 && opacityVal <= 100 ? opacityVal / 100 : opacityVal;
  return Math.max(0.2, Math.min(1, normalized));
}

function updateOpacitySliderVisual(opacityVal: number | undefined): void {
  const pctNum = Math.round(normalizeOpacity(opacityVal) * 100);
  if (opacitySliderEl) {
    opacitySliderEl.value = String(pctNum);
    const fillPct = ((pctNum - 20) / (100 - 20)) * 100;
    opacitySliderEl.style.setProperty('--pct', `${fillPct.toFixed(1)}%`);
  }
  if (opacityValueEl) {
    opacityValueEl.textContent = `${pctNum}%`;
  }
}

function renderBreedPills(): void {
  if (!breedPillsEl) return;
  breedPillsEl.innerHTML = '';
  for (const cat of catList.filter(cat => cat.id === 'test-boy')) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'breed-pill';
    btn.dataset.breed = cat.id;
    const displayName = cat.id === 'test-boy' ? '滑翔伞宁' : localizeBreedName(cat.id, cat.name, cat.builtin);
    const label = cat.emoji && displayName.startsWith(cat.emoji)
      ? displayName.slice(cat.emoji.length).trimStart()
      : displayName;
    btn.textContent = label;
    btn.title = label;
    const accent = cat.accentColor || (cat.id === 'ragdoll' ? '#7ac7ff' : '#c8f538');
    btn.style.setProperty('--pill-accent', accent);
    btn.classList.toggle('active', cat.id === settings.catBreed);
    breedPillsEl.appendChild(btn);
  }
}

function setToggleSwitch(id: string, on: boolean): void {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.toggle('is-on', on);
  el.setAttribute('aria-checked', on ? 'true' : 'false');
}

function syncUI(): void {
  settings.catBreed=normalizeCharacterId(settings.catBreed);
  syncPresenceUI();
  syncDeviceControls(settings);
  if(isBoyBrowserPreview())window.parent.postMessage({type:'boy-preview-native-settings',settings},location.origin);
  setActiveLocale(settings.language, resolvedBackendLocale);
  // Translate the same complete catalog as the confirmed preview, including literal labels.
  setPreviewLocale(settings.language);

  if (lockKbdEl) {
    lockKbdEl.textContent = 'Shift';
  }

  setToggleSwitch('sw-privacy', settings.privacyPasswordGuard !== false);
  setToggleSwitch('sw-bubbles', settings.showKeyBubbles);
  setToggleSwitch('sw-lock', settings.clickThroughLocked);
  setToggleSwitch('sw-sound', settings.soundEnabled);
  setToggleSwitch('sw-typing-sound', Boolean(settings.typingSoundEnabled));
  setToggleSwitch('sw-top', settings.alwaysOnTop);
  setToggleSwitch('sw-autostart', settings.autostart);
  try {
    setToggleSwitch('sw-dog', localStorage.getItem('kuroning-ning-dog-visible') !== 'false');
    setToggleSwitch('sw-daily-count', localStorage.getItem('kuroning-ning-count-visible') !== 'false');
  } catch {
    setToggleSwitch('sw-dog', true);
    setToggleSwitch('sw-daily-count', true);
  }


  const adminText = t(adminStatus.elevated ? 'menu.admin_ready' : 'menu.admin_restart');
  const macDiagText = t('menu.mac_input_diag');
  const showHeaderShield = adminStatus.supported || Boolean(adminStatus.macInputDiag);
  if (btnHeaderAdminEl) {
    btnHeaderAdminEl.classList.toggle('hidden', !showHeaderShield);
    btnHeaderAdminEl.classList.toggle('is-elevated', adminStatus.supported && adminStatus.elevated);
    btnHeaderAdminEl.disabled = adminStatus.supported && adminStatus.elevated;
    btnHeaderAdminEl.dataset.action = adminStatus.supported ? 'restart-admin' : 'mac-input-diag';
    const headerTip = adminStatus.supported ? adminText : macDiagText;
    btnHeaderAdminEl.title = headerTip;
    btnHeaderAdminEl.setAttribute('aria-label', headerTip);
  }
  if (btnRestartAdminEl) {
    btnRestartAdminEl.classList.toggle('hidden', !adminStatus.supported);
    btnRestartAdminEl.classList.toggle('is-elevated', adminStatus.elevated);
    btnRestartAdminEl.disabled = adminStatus.elevated;
    btnRestartAdminEl.title = adminText;
  }
  if (adminRestartLabelEl) {
    adminRestartLabelEl.textContent = adminText;
  }
  if (btnMacInputDiagEl) {
    btnMacInputDiagEl.classList.toggle('hidden', !isMacPlatform());
    btnMacInputDiagEl.title = macDiagText;
  }
  if (macInputDiagLabelEl) {
    macInputDiagLabelEl.textContent = macDiagText;
  }
  const hooksHint = document.getElementById('hooks-copy-hint');
  if (hooksHint && !hooksHint.classList.contains('copied')) {
    hooksHint.textContent = t('menu.copy_hooks');
  }
  const shortcutHint = document.getElementById('shortcut-hint');
  if (shortcutHint && !shortcutHint.classList.contains('copied')) {
    shortcutHint.textContent = t('menu.desktop_shortcut_short');
  }

  if (!sliderDragging) {
    updateScaleSliderVisual(settings.scale);
  }
  if (!opacitySliderDragging) {
    updateOpacitySliderVisual(settings.opacity);
  }

  const kbLayout: KeyboardLayoutId = normalizeKeyboardLayout(settings.keyboardLayout);
  const kbOrient: KeyboardOrientation = settings.keyboardOrientation === 'viewer' ? 'viewer' : 'cat';
  const macFinishRow = document.querySelector<HTMLElement>('[data-mac-finish]');
  const isNing = settings.catBreed === 'test-boy';
  macFinishRow?.classList.remove('hidden');
  macFinishRow?.classList.toggle('is-unavailable', isNing && kbLayout !== 'macbook');
  const macFinishLabel = macFinishRow?.querySelector<HTMLElement>('.setting-label');
  if (macFinishLabel) macFinishLabel.textContent = isNing ? '' : '键帽颜色';
  if (isNing) {
    document.querySelectorAll<HTMLButtonElement>('[data-finish]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.finish === (settings.whiteKeyboard ? 'white' : 'black'));
    });
  }
  document.querySelectorAll<HTMLButtonElement>('[data-kblayout]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.kblayout === kbLayout);
  });
  document.querySelectorAll<HTMLButtonElement>('[data-kborient]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.kborient === kbOrient);
  });

  const fpsCap = settings.fpsCap === 30 ? '30' : '0';
  document.querySelectorAll<HTMLButtonElement>('[data-fpscap]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.fpscap === fpsCap);
  });

  const langSetting = normalizeLanguageSetting(settings.language);
  if (langSelectEl) {
    langSelectEl.value = langSetting;
  }

  const tailMode: TailKeyMode =
    settings.tailKeyMode === 'custom' ||
    settings.tailKeyMode === 'edge' ||
    settings.tailKeyMode === 'off'
      ? settings.tailKeyMode
      : 'smart';
  const tailIds = Array.isArray(settings.tailKeyIds) ? settings.tailKeyIds : [...DEFAULT_TAIL_KEY_IDS];
  document.querySelectorAll<HTMLButtonElement>('[data-tailmode]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tailmode === tailMode);
  });
  if (tailModeBadgeEl) {
    tailModeBadgeEl.textContent = t(`menu.tail_badge_${tailMode}`);
  }
  if (tailKeysCountEl) {
    tailKeysCountEl.textContent = t('menu.tail_keys_count', { count: tailIds.length });
  }
  if (btnOpenTailPickerEl) {
    btnOpenTailPickerEl.classList.toggle('hidden', tailMode !== 'custom');
  }

  const activeCat = catList.find((c) => c.id === settings.catBreed) ?? catList[0];
  renderBreedPills();

  const renderMode = settings.renderMode === '2d' ? '2d' : '3d';
  const collarColor =
    settings.collarColor === 'red' ||
    settings.collarColor === 'blue' ||
    settings.collarColor === 'pink' ||
    settings.collarColor === 'green'
      ? settings.collarColor
      : 'none';
  document.querySelectorAll<HTMLButtonElement>('[data-rendermode]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.rendermode === renderMode);
  });
  document.querySelectorAll<HTMLButtonElement>('[data-collar]').forEach((btn) => {
    const isActive = btn.dataset.collar === collarColor;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-checked', isActive ? 'true' : 'false');
  });

  const isDafeiyu = isBoySkin(settings.catBreed);
  document.documentElement.classList.toggle('boy-skin-menu', isDafeiyu);
  if (isDafeiyu) {
    const keyboardLabel = document.querySelector('[data-i18n="menu.section_keyboard"]');
    if (keyboardLabel) keyboardLabel.textContent = '键盘';
    const facingLabel = document.querySelector('[data-i18n="menu.kb_cat"]');
    if (facingLabel) facingLabel.textContent = '面向宁';
    const reactionLabel = document.querySelector('[data-i18n="menu.toggle_sound"]');
    if (reactionLabel) reactionLabel.textContent = '人物互动音效';
  }
  const styleCardEl = document.getElementById('style-card');
  if (styleCardEl) {
    styleCardEl.classList.toggle('hidden', settings.catBreed === 'outline-boy');
  }
  const renderModeRowEl = document.getElementById('render-mode-row');
  if (renderModeRowEl) {
    renderModeRowEl.classList.toggle('hidden', isDafeiyu);
  }
  const collarRowEl = document.getElementById('collar-row');
  if (collarRowEl) {
    collarRowEl.classList.toggle('hidden', renderMode === '2d' || isDafeiyu);
  }

  document.querySelector('#pointer-card')?.classList.toggle('hidden', settings.renderMode === '3d' && !isBoySkin(settings.catBreed));
  document.querySelectorAll<HTMLButtonElement>('[data-pointer]').forEach(btn => {
    btn.classList.toggle('active', (btn.dataset.pointer === 'trackpad') === (settings.trackpadEnabled === true));
  });
  document.querySelector('#trackpad-status')?.classList.toggle('hidden', settings.trackpadEnabled !== true);
  const headphoneMode =
    settings.headphoneMode === 'auto' || settings.headphoneMode === 'on'
      ? settings.headphoneMode
      : 'off';
  document.querySelectorAll<HTMLButtonElement>('[data-headphonemode]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.headphonemode === headphoneMode);
  });
  const headphoneRowEl = document.getElementById('headphone-row');
  if (headphoneRowEl) {
    headphoneRowEl.classList.remove('hidden');
    if (isDafeiyu) {
      headphoneRowEl.querySelector('[data-i18n]')!.textContent = '耳机';
      document.querySelector('[data-kborient="viewer"]')!.textContent='面向我';
      headphoneRowEl.querySelector('[data-headphonemode="auto"]')!.textContent = '自动';
    }
  }

  document.querySelectorAll<HTMLElement>('[data-boy-tools]').forEach(el => el.classList.toggle('hidden', !hasBoyTools(settings.catBreed)));

  document.querySelectorAll<HTMLButtonElement>('.segments .seg-btn').forEach(button=>button.setAttribute('aria-pressed',String(button.classList.contains('active'))));
  setPreviewLocale(settings.language);
  const headerEl = document.getElementById('menu-header');
  if (headerEl && activeCat) {
    headerEl.textContent = '陪伴宁';
    headerEl.style.color = '#30251c';
  }

  if (!updateBusy) {
    renderFooterUpdateState();
  }
}

async function applySettingsPatch(patch: Partial<AppSettings>): Promise<void> {
  const seq = ++settingsPatchSeq;
  settings = { ...settings, ...patch };
  if (!inTauri && isBoyBrowserPreview()) {
    try { localStorage.setItem(previewSettingsKey(), JSON.stringify(settings)); } catch { /* The preview still works for this session. */ }
  }
  syncUI();
  if (!inTauri && isBoyBrowserPreview()) {
    window.parent.postMessage({ type: 'boy-preview-settings', patch }, location.origin);return;
  }
  try {
    const updated = await invoke<AppSettings>('update_settings', { patch: settings });
    if (seq !== settingsPatchSeq) return;
    settings = updated;
    syncUI();
  } catch (err) {
    console.error('Failed to update settings:', err);
  }
}

async function copyText(text: string): Promise<void> {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  document.body.removeChild(ta);
}

async function createDesktopShortcut(): Promise<void> {
  const hint = document.getElementById('shortcut-hint');
  try {
    await invoke<string>('create_desktop_shortcut');
    if (hint) {
      hint.textContent = t('menu.created_hint');
      hint.classList.add('copied');
      setTimeout(() => {
        hint.textContent = t('menu.desktop_shortcut_short');
        hint.classList.remove('copied');
      }, 1800);
    }
  } catch (err) {
    console.error('Failed to create shortcut:', err);
    if (hint) {
      hint.textContent = '✕';
      setTimeout(() => {
        hint.textContent = t('menu.desktop_shortcut_short');
      }, 1800);
    }
  }
}

async function triggerManualUpdateCheck(): Promise<void> {
  if (updateBusy) return;
  updateBusy = true;
  showUpdateStatus('');
  renderFooterUpdateState(t('menu.checking_short'));
  try {
    const info = inTauri ? await invoke<UpdateInfo>('check_for_update') : await checkLatestReleaseVersion();
    cachedUpdateInfo = info;
    showVersionResult(info);
  } catch {
    showUpdateStatus(t('toast.check_failed'));
  } finally {
    updateBusy = false;
    renderFooterUpdateState();
  }
}

async function bootstrap(): Promise<void> {
  bindDiagnosticsControls();
  if (isMacPlatform()) {
    const shortcutBtn = document.getElementById('btn-desktop-shortcut');
    if (shortcutBtn) shortcutBtn.classList.add('hidden');
    const actionRow = document.getElementById('sys-action-row');
    if (actionRow) actionRow.classList.add('single-action');
  }

  let resolveInitReady!: () => void;
  const initReadyPromise = new Promise<void>((resolve) => {
    resolveInitReady = resolve;
  });

  // Register menu click delegation immediately so fast clicks right after side-menu
  // recreation (post 25s idle destroy) are queued behind initial IPC load rather than dropped.
  menuEl.addEventListener('click', (e) => {
    const tabBtn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-tab]');
    if (tabBtn) {
      const next = tabBtn.dataset.tab;
      if (next === 'appearance' || next === 'interact' || next === 'widgets' || next === 'system') {
        switchTab(next);
      }
      return;
    }

    const target = (e.target as HTMLElement).closest<HTMLElement>(
      '[data-tabletmode], [data-hoverfade], [data-finish], [data-pointer], [data-action], [data-breed], [data-rendermode], [data-collar], [data-headphonemode], [data-kblayout], [data-kborient], [data-tailmode], [data-fpscap]',
    );
    if (!target) return;
    if (target.dataset.pointer === 'mouse' || target.dataset.pointer === 'trackpad') {
      void applySettingsPatch({ trackpadEnabled: target.dataset.pointer === 'trackpad',tabletMode:'mouse' });
      return;
    }

    void initReadyPromise.then(() => {
      const devicePatch=deviceSettingsPatch(target);
      if(devicePatch){void applySettingsPatch(devicePatch);return;}


      const fpsAttr = target.dataset.fpscap;
      if (fpsAttr === '0' || fpsAttr === '30' || fpsAttr === '60') {
        void applySettingsPatch({ fpsCap: Number(fpsAttr) });
        return;
      }

      const headphoneAttr = target.dataset.headphonemode;
      if (headphoneAttr === 'auto' || headphoneAttr === 'on' || headphoneAttr === 'off') {
        void applySettingsPatch({ headphoneMode: headphoneAttr });
        return;
      }

      const renderModeAttr = target.dataset.rendermode;
      if (renderModeAttr === '2d' || renderModeAttr === '3d') {
        void applySettingsPatch({ renderMode: renderModeAttr });
        return;
      }

      const collarAttr = target.dataset.collar;
      if (
        collarAttr === 'none' ||
        collarAttr === 'red' ||
        collarAttr === 'blue' ||
        collarAttr === 'pink' ||
        collarAttr === 'green'
      ) {
        void applySettingsPatch({ collarColor: collarAttr });
        return;
      }

      const kbLayoutAttr = target.dataset.kblayout;
      if (isKeyboardLayoutId(kbLayoutAttr)) {
        void applySettingsPatch({ keyboardLayout: kbLayoutAttr });
        return;
      }

      const kbOrientAttr = target.dataset.kborient;
      if (kbOrientAttr === 'cat' || kbOrientAttr === 'viewer') {
        void applySettingsPatch({ keyboardOrientation: kbOrientAttr });
        return;
      }

      const tailModeAttr = target.dataset.tailmode;
      if (
        tailModeAttr === 'smart' ||
        tailModeAttr === 'custom' ||
        tailModeAttr === 'edge' ||
        tailModeAttr === 'off'
      ) {
        void applySettingsPatch({ tailKeyMode: tailModeAttr });
        return;
      }

      const breedAttr = target.dataset.breed;
      if (breedAttr) {
        void applySettingsPatch({ catBreed: breedAttr });
        return;
      }

      switch (target.dataset.action) {
        case 'toggle-desktop-visible':
          void changeDesktopPresence(desktopPresence.visible?'hide':'show');break;
        case 'toggle-desktop-paused':
          void changeDesktopPresence(desktopPresence.paused?'resume':'pause');break;
        case 'restore-desktop':
          void changeDesktopPresence('resume');break;
        case 'toggle-privacy':
          void applySettingsPatch({ privacyPasswordGuard: !(settings.privacyPasswordGuard !== false) });
          break;
        case 'toggle-bubbles':
          void applySettingsPatch({ showKeyBubbles: !settings.showKeyBubbles });
          break;
        case 'toggle-lock':
          void applySettingsPatch({ clickThroughLocked: !settings.clickThroughLocked });
          closeMenu();
          break;
        case 'toggle-sound':
          void applySettingsPatch({ soundEnabled: !settings.soundEnabled });
          break;
        case 'toggle-typing-sound':
          void applySettingsPatch({ typingSoundEnabled: !settings.typingSoundEnabled });
          break;
        case 'toggle-dog':
          {
            const key = 'kuroning-ning-dog-visible';
            let enabled = true;try { enabled = localStorage.getItem(key) !== 'false'; } catch { /* Keep the menu responsive. */ }
            enabled = !enabled;try { localStorage.setItem(key, String(enabled)); } catch { /* Keep the menu responsive. */ }
            if (inTauri) void emit('kuro-ning-display-options', { companion: enabled }).catch(() => {});
            else if (isBoyBrowserPreview()) window.parent.postMessage({ type: 'boy-preview-ning-display', patch: { companion: enabled } }, location.origin);
          }
          syncUI();
          break;
        case 'toggle-daily-count':
          {
            const key = 'kuroning-ning-count-visible';
            let enabled = true;try { enabled = localStorage.getItem(key) !== 'false'; } catch { /* Keep the menu responsive. */ }
            enabled = !enabled;try { localStorage.setItem(key, String(enabled)); } catch { /* Keep the menu responsive. */ }
            if (inTauri) void emit('kuro-ning-display-options', { dailyCount: enabled }).catch(() => {});
            else if (isBoyBrowserPreview()) window.parent.postMessage({ type: 'boy-preview-ning-display', patch: { dailyCount: enabled } }, location.origin);
          }
          syncUI();
          break;
        case 'toggle-top':
          void applySettingsPatch({ alwaysOnTop: !settings.alwaysOnTop });
          break;
        case 'toggle-autostart':
          void applySettingsPatch({ autostart: !settings.autostart });
          break;
        case 'open-tail-picker':
          void invoke('open_tail_picker_from_menu');
          break;
        case 'restart-admin':
          if (adminStatus.supported && !adminStatus.elevated) {
            closeMenu();
            void invoke('restart_as_admin').catch(() => {});
          }
          break;
        case 'mac-input-diag':
          if (inTauri && isMacPlatform()) {
            closeMenu();
            void invoke('diagnose_macos_input').catch(() => {});
          } else if (isBoyBrowserPreview() && isMacPlatform() && diagnosticsStatusEl) {
            diagnosticsStatusEl.textContent = '网页预览；安装版会检查键鼠监听状态并提供修复入口。';
          }
          break;
        case 'desktop-shortcut':
          void createDesktopShortcut();
          break;
        case 'reset-pos':
          void invoke('reset_position');
          closeMenu();
          break;
        case 'check-update':
          void triggerManualUpdateCheck();
          break;
        case 'quit':
          void invoke('quit_app');
          break;
      }
    });
  });

  if (langSelectEl) {
    langSelectEl.addEventListener('change', () => {
      void initReadyPromise.then(() => {
        void applySettingsPatch({ language: normalizeLanguageSetting(langSelectEl.value) });
      });
    });
  }

  try {
    const [loadedSettings, loadedCats, ver, cachedUpd, resolvedLoc, loadedAdmin] = await Promise.all([
      invoke<AppSettings>('get_settings'),
      invoke<CatSkinConfig[]>('get_cats'),
      invoke<string>('get_app_version'),
      invoke<UpdateInfo | null>('get_cached_update_info').catch(() => null),
      invoke<string>('get_resolved_locale').catch(() => ''),
      invoke<AdminStatus>('get_admin_status').catch(() => ({ supported: false, elevated: false })),
    ]);
    settings = loadedSettings;
    adminStatus = loadedAdmin;
    if (Array.isArray(loadedCats) && loadedCats.length > 0) {
      catList = retainedCatCatalog(loadedCats);
    }
    if (ver) {
      currentAppVersion = ver;
    }
    if (cachedUpd) {
      cachedUpdateInfo = cachedUpd;
    }
    if (resolvedLoc) {
      resolvedBackendLocale = resolvedLoc;
    }
  } catch (err) {
    inTauri = false;
    logDiagnostic('config', 'Failed to load menu settings from native app', String(err));
    if (!import.meta.env.DEV && !isBoyBrowserPreview()) console.warn('Running menu outside Tauri IPC:', err);
    // Allow static browser layout verification via ?lang=en-US&tab=system&tail=custom
    const params = new URLSearchParams(window.location.search);
    if (isBoyBrowserPreview()) {
      try {
        const saved = JSON.parse(localStorage.getItem(previewSettingsKey()) ?? 'null');
        if (saved && typeof saved === 'object') settings = { ...settings, ...saved };
      } catch { /* Use the platform defaults for invalid or unavailable storage. */ }
    }
    const qLang = params.get('lang');
    if (qLang) settings.language = qLang;
    const qTail = params.get('tail');
    if (qTail === 'smart' || qTail === 'custom' || qTail === 'edge' || qTail === 'off') {
      settings.tailKeyMode = qTail;
    }
    const qBreed = params.get('breed');
    if (qBreed) settings.catBreed = qBreed;
    const qTab = params.get('tab');
    if (qTab === 'appearance' || qTab === 'interact' || qTab === 'widgets' || qTab === 'system') activeTab = qTab;
    catList = [...DEFAULT_BUILTIN_CATS];
  }
  for (const [id, url] of [['my-release-link', DOWNLOAD_PAGE_URL], ['author-link', AUTHOR_PAGE_URL]]) {
    const link = document.getElementById(id) as HTMLAnchorElement;
    link.href = url;
    if (inTauri) link.addEventListener('click', event => {
      event.preventDefault();
      void invoke('open_release_page', { url }).catch(error => logDiagnostic('external-link', 'Could not open link', String(error), 'warning'));
    });
  }
  new BoyToolsMenuControls(document.querySelector<HTMLElement>('#boy-tools-card')!);
  arrangeMenuSections();
  const countRow = document.querySelector<HTMLElement>('#boy-tools-card [data-count-position]')?.closest<HTMLElement>('.setting-row');
  const countHost = document.getElementById('count-position-host');
  if (countRow && countHost) countHost.append(countRow);
  syncUI();
  renderFooterUpdateState();
  switchTab(activeTab);
  if(inTauri) {
    await refreshDesktopPresence().catch(()=>{});
    await listen<DesktopPresence>('kuro-desktop-presence',event=>{desktopPresence=event.payload;syncPresenceUI();});
  } else if(isBoyBrowserPreview()) {
    window.addEventListener('message',event=>{
      if(event.origin===location.origin&&event.source===window.parent&&event.data?.type==='boy-preview-presence-sync') {
        desktopPresence=event.data.state;syncPresenceUI();
      }
    });
  }
  await refreshDesktopDisplays().catch(()=>{});
  await refreshMacPermissions();
  for (const [id, pane] of [['accessibility-permission-action', 'accessibility'], ['input-monitoring-permission-action', 'input_monitoring']]) {
    document.getElementById(id)?.addEventListener('click', event => {
      if (!inTauri) return;
      if ((event.currentTarget as HTMLButtonElement).hasAttribute('data-retry')) {
        void refreshMacPermissions();
        return;
      }
      void invoke('open_macos_permission_settings', { pane }).catch(() => {
        if (diagnosticsStatusEl) diagnosticsStatusEl.textContent = '无法打开系统设置';
      });
    });
  }
  window.addEventListener('focus', () => { void refreshMacPermissions(); });
  document.querySelector<HTMLSelectElement>('#desktop-display')!.addEventListener('change',async event=>{
    if(!inTauri)return;
    const select=event.target as HTMLSelectElement;select.disabled=true;
    try {await invoke('select_desktop_display',{id:select.value});}
    catch {const error=document.querySelector<HTMLElement>('#desktop-presence-error')!;error.hidden=false;error.textContent=t('menu.desktop_error');}
    finally {select.disabled=false;}
  });
  await mountVisibilityShortcut(document.querySelector('#visibility-shortcut'), inTauri);
  const shortcutStatus = document.querySelector<HTMLElement>('#visibility-shortcut [data-shortcut-status]');
  if (shortcutStatus) {
    shortcutStatus.classList.add('shortcut-feedback');
    shortcutStatus.setAttribute('aria-live', 'polite');
    document.querySelector('.native-visibility-row')!.insertAdjacentElement('afterend', shortcutStatus);
  }
  await mountMacApplicationMode(document.querySelector('#mac-application-mode'), inTauri);
  document.querySelector('.native-mac-mode')?.toggleAttribute('hidden', document.querySelector<HTMLElement>('#mac-application-mode')!.hidden);
  resolveInitReady();

  if (isBoyBrowserPreview()) {
    window.addEventListener('message', event => {
      if(event.origin===location.origin&&event.source===window.parent&&event.data?.type==='boy-preview-panel-tab') {switchTab('system');return;}
      if (event.origin !== location.origin || event.source !== window.parent || event.data?.type !== 'boy-preview-sync-keyboard') return;
      const { keyboardLayout, keyboardOrientation, headphoneMode, trackpadEnabled, scale } = event.data;
      if (typeof scale === 'number' && Number.isFinite(scale)) settings.scale = Math.max(.2, Math.min(1.5, scale));
      settings.trackpadEnabled = trackpadEnabled === true;
      if (['auto','on','off'].includes(headphoneMode)) settings.headphoneMode=headphoneMode;
      if (isKeyboardLayoutId(keyboardLayout)) settings.keyboardLayout = keyboardLayout;
      if (keyboardOrientation === 'cat' || keyboardOrientation === 'viewer') settings.keyboardOrientation = keyboardOrientation;
      syncUI();
    });
    window.parent.postMessage({ type: 'boy-preview-menu-ready' }, location.origin);
  }

  if (inTauri) {
    const isWin7 = await invoke<boolean>('is_win7_ulw_mode').catch(() => false);
    if (isWin7) {
      document.documentElement.classList.add('win7-ulw-mode');
    }
  }

  document.getElementById('btn-close-menu')?.addEventListener('click', () => closeMenu());

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeMenu();
  });

  if (scaleSliderEl) {
    scaleSliderEl.addEventListener('pointerdown', () => {
      sliderDragging = true;
    });
    scaleSliderEl.addEventListener('input', () => {
      sliderDragging = true;
      const nextScale = Math.max(0.2, Math.min(1.5, Number(scaleSliderEl.value) / 100));
      updateScaleSliderVisual(nextScale);
      if (!inTauri && isBoyBrowserPreview()) {
        window.parent.postMessage({ type: 'boy-preview-settings', patch: { scale: nextScale } }, location.origin);
      } else {
        void invoke('preview_scale', { scale: nextScale }).catch(() => {});
      }
    });
    const commitSliderScale = () => {
      sliderDragging = false;
      const nextScale = Math.max(0.2, Math.min(1.5, Number(scaleSliderEl.value) / 100));
      void applySettingsPatch({ scale: nextScale });
    };
    scaleSliderEl.addEventListener('change', commitSliderScale);
    scaleSliderEl.addEventListener('pointerup', () => {
      sliderDragging = false;
    });
  }

  if (scaleValueEl) {
    scaleValueEl.addEventListener('click', (e) => {
      e.stopPropagation();
      sliderDragging = false;
      updateScaleSliderVisual(1.0);
      void applySettingsPatch({ scale: 1.0 });
    });
  }

  if (opacitySliderEl) {
    opacitySliderEl.addEventListener('pointerdown', () => {
      opacitySliderDragging = true;
    });
    opacitySliderEl.addEventListener('input', () => {
      opacitySliderDragging = true;
      const nextOpacity = Math.max(0.2, Math.min(1.0, Number(opacitySliderEl.value) / 100));
      updateOpacitySliderVisual(nextOpacity);
      if (isBoyBrowserPreview()) {
        window.parent.postMessage({ type: 'boy-preview-settings', patch: { opacity: nextOpacity } }, location.origin);
      } else {
        void invoke('preview_opacity', { opacity: nextOpacity }).catch(() => {});
      }
    });
    const commitSliderOpacity = () => {
      opacitySliderDragging = false;
      const nextOpacity = Math.max(0.2, Math.min(1.0, Number(opacitySliderEl.value) / 100));
      void applySettingsPatch({ opacity: nextOpacity });
    };
    opacitySliderEl.addEventListener('change', commitSliderOpacity);
    opacitySliderEl.addEventListener('pointerup', () => {
      opacitySliderDragging = false;
    });
  }

  if (opacityValueEl) {
    opacityValueEl.addEventListener('click', (e) => {
      e.stopPropagation();
      opacitySliderDragging = false;
      updateOpacitySliderVisual(1.0);
      void applySettingsPatch({ opacity: 1.0 });
    });
  }

  if (!inTauri) return;

  await listen<AppSettings>('kuro-settings', (ev) => {
    settings = ev.payload;
    syncUI();
  });

  await listen<CatSkinConfig[]>('kuro-cats', (ev) => {
    if (Array.isArray(ev.payload) && ev.payload.length > 0) {
      catList = retainedCatCatalog(ev.payload);
      syncUI();
    }
  });

  await listen<UpdateProgressEvent>('kuro-update-status', (ev) => {
    if (ev.payload.info) {
      cachedUpdateInfo = ev.payload.info;
    }
    if (ev.payload.stage === 'available' && cachedUpdateInfo?.hasUpdate) {
      updateBusy = false;
      showVersionResult(cachedUpdateInfo);
      renderFooterUpdateState();
    } else if (
      ev.payload.stage === 'downloading' ||
      ev.payload.stage === 'verifying' ||
      ev.payload.stage === 'installing'
    ) {
      updateBusy = true;
      renderFooterUpdateState(t('menu.checking_short'));
    } else if (ev.payload.stage === 'up_to_date' || ev.payload.stage === 'error') {
      updateBusy = false;
      renderFooterUpdateState();
    }
  });

  await listen('kuro-menu-opened', async () => {
    await Promise.allSettled([refreshDesktopPresence(),refreshDesktopDisplays()]);
    try {
      const [latestSettings, latestCats, cachedUpd, resolvedLoc] = await Promise.all([
        invoke<AppSettings>('get_settings'),
        invoke<CatSkinConfig[]>('get_cats'),
        invoke<UpdateInfo | null>('get_cached_update_info').catch(() => null),
        invoke<string>('get_resolved_locale').catch(() => ''),
      ]);
      settings = latestSettings;
      if (Array.isArray(latestCats) && latestCats.length > 0) {
        catList = retainedCatCatalog(latestCats);
      }
      if (cachedUpd) {
        cachedUpdateInfo = cachedUpd;
      }
      if (resolvedLoc) {
        resolvedBackendLocale = resolvedLoc;
      }
      syncUI();
      renderFooterUpdateState();
      if (tabBodyEl) tabBodyEl.scrollTop = 0;
    } catch {}
  });
}

void bootstrap();

let localeUpdateQueued=false;
new MutationObserver(()=>{
  if(localeUpdateQueued)return;localeUpdateQueued=true;
  requestAnimationFrame(()=>{localeUpdateQueued=false;translatePreview();});
}).observe(document.body,{childList:true,subtree:true,characterData:true});
