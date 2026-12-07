import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { isMacPlatform } from './i18n';
import './visibilityShortcut.css';

export type ShortcutPlatform = 'macos' | 'windows' | 'linux';
const STORAGE = 'kuroning-preview-visibility-shortcut';
const modifiers = ['Control', 'Alt', 'Shift', 'Super'] as const;
const extraKeys = ['Space','Enter','Tab','Escape','Backspace','Delete','Insert','Home','End','PageUp','PageDown','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Minus','Equal','BracketLeft','BracketRight','Backslash','Semicolon','Quote','Backquote','Comma','Period','Slash','Numpad0','Numpad1','Numpad2','Numpad3','Numpad4','Numpad5','Numpad6','Numpad7','Numpad8','Numpad9','NumpadAdd','NumpadSubtract','NumpadMultiply','NumpadDivide','NumpadDecimal','NumpadEnter'];
export function visibilityShortcutPlatform(): ShortcutPlatform {
  // Local-only platform previews use the same layout and event recorder as the app.
  const requested = new URLSearchParams(location.search).get('shortcutPlatform');
  if (import.meta.env.DEV && !('__TAURI_INTERNALS__' in window) && (requested === 'macos' || requested === 'windows')) return requested;
  return isMacPlatform() ? 'macos' : 'windows';
}
export const defaultVisibilityShortcut = (platform = visibilityShortcutPlatform()) => platform === 'macos' ? 'Super+KeyH' : 'Control+KeyH';
export const visibilityShortcutStorageKey = (platform = visibilityShortcutPlatform()) => `${STORAGE}-${platform}`;
export function normalizeVisibilityShortcut(value: string, platform = visibilityShortcutPlatform()): string | null {
  const parts = value.split('+');const key = parts.pop() ?? '';
  const functionKey = /^F([1-9]|1[0-9]|2[0-4])$/.test(key);
  if (!/^(Key[A-Z]|Digit[0-9])$/.test(key) && !functionKey && !extraKeys.includes(key)) return null;
  if (parts.some(part => !modifiers.includes(part as typeof modifiers[number]))) return null;
  const mods = modifiers.filter(mod => parts.includes(mod));
  if (!mods.some(mod => mod !== 'Shift') && !functionKey) return null;
  const result = [...mods, key].join('+');return result === 'Alt+Shift+KeyP' || platform==='macos' && result==='Alt+Super+KeyH' ? null : result;
}
export function previewVisibilityShortcut(platform = visibilityShortcutPlatform()): string {
  try {
    const saved = normalizeVisibilityShortcut(localStorage.getItem(visibilityShortcutStorageKey(platform)) ?? '',platform);
    if (saved) return saved;
    // The old shared preference is only migrated for the current real OS, once.
    const hasPlatformPreference = ['macos','windows'].some(os => localStorage.getItem(`${STORAGE}-${os}`) !== null);
    if (!hasPlatformPreference && platform === (isMacPlatform() ? 'macos' : 'windows')) {
      return normalizeVisibilityShortcut(localStorage.getItem(STORAGE) ?? '') ?? defaultVisibilityShortcut(platform);
    }
  } catch { /* Defaults remain usable when local storage is unavailable. */ }
  return defaultVisibilityShortcut(platform);
}
export function matchesVisibilityShortcut(event: KeyboardEvent, shortcut = previewVisibilityShortcut()): boolean {
  const parts = shortcut.split('+');
  return event.code === parts.at(-1) && event.ctrlKey === parts.includes('Control') && event.altKey === parts.includes('Alt') &&
    event.shiftKey === parts.includes('Shift') && event.metaKey === parts.includes('Super');
}
let nativeRecording = false;
let localRecording = false;
export const isVisibilityShortcutRecording = () => nativeRecording || localRecording;
export function onPreviewVisibilityKey(event: KeyboardEvent, toggle: () => void): boolean {
  if (isVisibilityShortcutRecording() || !matchesVisibilityShortcut(event)) return false;
  event.preventDefault();event.stopImmediatePropagation();if (!event.repeat) toggle();return true;
}
const keyLabels: Record<string,string> = {Space:'空格',Enter:'Enter',Tab:'Tab',Escape:'Esc',Backspace:'⌫',Delete:'Delete',Insert:'Insert',Home:'Home',End:'End',PageUp:'Page Up',PageDown:'Page Down',ArrowUp:'↑',ArrowDown:'↓',ArrowLeft:'←',ArrowRight:'→',Minus:'−',Equal:'=',BracketLeft:'[',BracketRight:']',Backslash:'\\',Semicolon:';',Quote:"'",Backquote:'`',Comma:',',Period:'.',Slash:'/'};
export function formatVisibilityShortcut(value: string, platform = visibilityShortcutPlatform()): string {
  return value.split('+').map(part => part === 'Super' ? platform === 'macos' ? 'Command' : 'Win' :
    part === 'Control' ? platform === 'macos' ? 'Control' : 'Ctrl' : part === 'Alt' && platform === 'macos' ? 'Option' :
    keyLabels[part] ?? part.replace(/^(Key|Digit)/,'').replace(/^Numpad/,'小键盘 ')).join('＋');
}
export function visibilityShortcutFromEvent(event: KeyboardEvent): string | null {
  if (event.isComposing || ['Control','Alt','AltGraph','Shift','Meta','Fn','OS'].includes(event.key)) return null;
  const mods = modifiers.filter(mod => mod === 'Control' ? event.ctrlKey : mod === 'Alt' ? event.altKey : mod === 'Shift' ? event.shiftKey : event.metaKey);
  return normalizeVisibilityShortcut([...mods,event.code].join('+'));
}
interface ShortcutStatus {
  shortcut: string; defaultShortcut: string; platform: ShortcutPlatform; registered: boolean;
  recording: boolean; recordingId: number | null; message: string;
}
type Phase = 'idle' | 'arming' | 'recording' | 'releasing' | 'saving';

/** Record one combination, wait for release, then register and persist it transactionally. */
export async function mountVisibilityShortcut(root: HTMLElement | null, native: boolean): Promise<void> {
  if (!root) return;
  root.classList.add('visibility-shortcut');
  root.innerHTML = `<div class="shortcut-title">显示／隐藏快捷键 <span data-shortcut-platform></span></div>
    <button type="button" class="shortcut-record" data-shortcut-record aria-label="修改显示／隐藏快捷键" aria-describedby="visibility-shortcut-hint">
      <kbd data-shortcut-current></kbd><span class="shortcut-record-hint" data-shortcut-action>点击录入</span>
    </button><div class="shortcut-actions"><button type="button" data-shortcut-reset>恢复默认</button><button type="button" data-shortcut-cancel hidden>取消</button></div>
    <p id="visibility-shortcut-hint" class="shortcut-note">点击上方框，按组合键，松开后自动保存；Esc 取消。</p>
    <p data-shortcut-status role="status"></p><p class="shortcut-note" data-shortcut-scope></p>`;
  const field = root.querySelector<HTMLButtonElement>('[data-shortcut-record]')!;
  const current = root.querySelector<HTMLElement>('[data-shortcut-current]')!;
  const note = root.querySelector<HTMLElement>('[data-shortcut-status]')!;
  const action = root.querySelector<HTMLElement>('[data-shortcut-action]')!;
  const cancel = root.querySelector<HTMLButtonElement>('[data-shortcut-cancel]')!;
  const reset = root.querySelector<HTMLButtonElement>('[data-shortcut-reset]')!;
  const platformLabel = root.querySelector<HTMLElement>('[data-shortcut-platform]')!;
  root.querySelector<HTMLElement>('[data-shortcut-scope]')!.textContent = native
    ? '全局生效。系统占用时会提示，继续使用原快捷键。'
    : '网页仅在当前页面生效；系统级占用需在桌面版检查。';
  let status: ShortcutStatus = {shortcut:previewVisibilityShortcut(),defaultShortcut:defaultVisibilityShortcut(),platform:visibilityShortcutPlatform(),registered:true,recording:false,recordingId:null,message:''};
  let phase: Phase = 'idle', token: number | null = null, generation = 0, candidate = '';
  let timer: ReturnType<typeof setTimeout> | null = null;
  const held = new Set<string>();
  const render = () => {
    root.dataset.phase=phase;root.dataset.platform=status.platform;
    platformLabel.textContent=status.platform === 'macos' ? 'macOS' : status.platform === 'windows' ? 'Windows' : 'Linux';
    field.setAttribute('aria-busy',String(phase==='arming'||phase==='saving'));
    current.textContent=phase==='idle' ? formatVisibilityShortcut(status.shortcut,status.platform) : phase==='arming' ? '正在准备…' : candidate ? formatVisibilityShortcut(candidate,status.platform) : '请按组合键…';
    action.textContent=phase==='idle' ? '点击录入' : phase==='releasing' ? '松开以保存' : phase==='saving' ? '正在保存' : 'Esc 取消';
    cancel.hidden=phase==='idle'||phase==='saving';reset.disabled=phase!=='idle';
  };
  const clear = () => {
    generation++;phase='idle';token=null;candidate='';held.clear();localRecording=false;
    if(timer!==null)clearTimeout(timer);timer=null;render();
  };
  const receive = (next: ShortcutStatus) => {
    nativeRecording=next.recording;status=next;
    if(token!==null && next.recordingId!==token && phase!=='saving')clear();
    render();if(phase==='idle')note.textContent=next.message||(!next.registered?'快捷键未启用，点击框重新录入。':'');
  };
  const cancelRecording = async (message='已取消录入，继续使用原快捷键') => {
    const activeToken=token;clear();note.textContent=message;
    if(native&&activeToken!==null){try{receive(await invoke<ShortcutStatus>('cancel_visibility_shortcut_recording',{recordingId:activeToken}));}catch(error){note.textContent='恢复快捷键失败：'+String(error);}}
  };
  const save = async (value: string, recordingId: number | null) => {
    phase='saving';candidate=value;render();
    try {
      if(native)receive(await invoke<ShortcutStatus>('set_visibility_shortcut',{shortcut:value,recordingId}));
      else {localStorage.setItem(visibilityShortcutStorageKey(status.platform),value);status={...status,shortcut:value,registered:true,recording:false,recordingId:null,message:''};}
      clear();note.textContent='已保存：'+formatVisibilityShortcut(status.shortcut,status.platform);
    } catch(error) {
      if(native){try{receive(await invoke<ShortcutStatus>('get_visibility_shortcut'));}catch{/* Keep the displayed prior combination. */}}
      if(native&&token!==null){try{receive(await invoke<ShortcutStatus>('cancel_visibility_shortcut_recording',{recordingId:token}));}catch{/* Native lease also expires automatically. */}}
      clear();note.textContent=String(error)+'；原设置未更改。';
    }
  };
  const begin = async () => {
    if(phase!=='idle')return;
    const attempt=++generation;phase='arming';localRecording=true;candidate='';held.clear();note.textContent='';render();
    try {
      if(native){const next=await invoke<ShortcutStatus>('begin_visibility_shortcut_recording');
        if(attempt!==generation || document.activeElement!==field){if(next.recordingId!==null)await invoke('cancel_visibility_shortcut_recording',{recordingId:next.recordingId});return;}
        status=next;token=next.recordingId;nativeRecording=true;
      }
      if(attempt!==generation)return;
      phase='recording';render();note.textContent=status.platform==='macos'?'按下 Command、Control、Option 等组合，或功能键。':'按下 Ctrl、Alt、Win 等组合，或功能键。';
      timer=setTimeout(()=>void cancelRecording('录入已超时，继续使用原快捷键'),30_000);
    } catch(error){clear();note.textContent='无法开始录入：'+String(error);}
  };
  field.onclick=()=>void begin();cancel.onclick=()=>void cancelRecording();reset.onclick=()=>{if(phase==='idle')void save(status.defaultShortcut,null);};
  window.addEventListener('keydown',event=>{
    if(phase==='idle')return;
    event.preventDefault();event.stopImmediatePropagation();
    if(event.key==='Escape'&&phase!=='saving'){void cancelRecording();return;}
    if(phase!=='recording'&&phase!=='releasing')return;
    // Tab without a shortcut modifier should still let keyboard users leave the field.
    if(event.key==='Tab'&&!event.ctrlKey&&!event.altKey&&!event.metaKey){void cancelRecording();field.blur();return;}
    held.add(event.code);if(phase==='releasing'||event.repeat)return;
    const value=visibilityShortcutFromEvent(event);
    if(!value){
      if(!['Control','Alt','Shift','Meta','Fn','OS'].includes(event.key))note.textContent=event.metaKey&&event.altKey&&!event.ctrlKey&&!event.shiftKey&&event.code==='KeyH'&&visibilityShortcutPlatform()==='macos'?'Command＋Option＋H 已用于切换 Mac 运行模式，请换一个组合。':event.altKey&&event.shiftKey&&event.code==='KeyP'?'此组合已用于暂停监听，请换一个。':'请配合修饰键使用，或选择功能键 F1–F24。';
      return;
    }
    candidate=value;phase='releasing';note.textContent='松开全部按键后自动保存。';render();
  },{capture:true});
  window.addEventListener('keyup',event=>{
    if(phase==='idle')return;event.preventDefault();event.stopImmediatePropagation();held.delete(event.code);
    if(phase==='releasing'&&held.size===0&&!event.ctrlKey&&!event.altKey&&!event.shiftKey&&!event.metaKey)void save(candidate,token);
  },{capture:true});
  field.addEventListener('blur',()=>{if(phase!=='idle'&&phase!=='saving')void cancelRecording();});
  window.addEventListener('blur',()=>{if(phase!=='idle'&&phase!=='saving')void cancelRecording();});
  document.addEventListener('pointerdown',event=>{if(phase!=='idle'&&phase!=='saving'&&!field.contains(event.target as Node))void cancelRecording();},{capture:true});
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&phase!=='idle'&&phase!=='saving')void cancelRecording();});
  window.addEventListener('pagehide',()=>{if(phase!=='idle'&&phase!=='saving')void cancelRecording();});
  render();
  if(native){
    await listen<ShortcutStatus>('kuro-visibility-shortcut',event=>receive(event.payload));
    await listen<{recordingId:number;message:string}>('kuro-visibility-shortcut-recording-conflict',event=>{
      if(event.payload.recordingId===token&&phase==='recording')note.textContent=event.payload.message;
    });
    await listen<{recordingId:number;shortcut:string;pressed:boolean}>('kuro-visibility-shortcut-recorded',event=>{
      const recorded=event.payload;
      if(recorded.recordingId!==token || (phase!=='recording'&&phase!=='releasing'))return;
      const key=recorded.shortcut.split('+').at(-1)!;
      if(recorded.pressed){
        if(phase==='recording'){candidate=recorded.shortcut;phase='releasing';note.textContent='松开全部按键后自动保存。';render();}
        held.add(key);
      }else{
        held.delete(key);
        if(phase==='releasing'&&held.size===0)void save(candidate,token);
      }
    });
    try{receive(await invoke<ShortcutStatus>('get_visibility_shortcut'));}catch(error){note.textContent='无法读取快捷键：'+String(error);}
  }else{
    window.addEventListener('storage',event=>{if(phase==='idle'&&event.key===visibilityShortcutStorageKey(status.platform))receive({...status,shortcut:previewVisibilityShortcut(status.platform)});});
    window.addEventListener('keydown',event=>onPreviewVisibilityKey(event,()=>window.parent.postMessage({type:'boy-preview-toggle-visible'},location.origin)),{capture:true});
  }
}
