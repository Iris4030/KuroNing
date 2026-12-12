import { onPreviewVisibilityKey } from './visibilityShortcut';
import { onPreviewApplicationModeKey } from './macApplicationMode';
import { keyboardViewport, normalizeKeyboardLayout } from './keyboardLayout';
import './previewDiagnostics';
import { nextDesktopPresence, type DesktopPresence } from './desktopPresence';
import { boyReactionSound } from './boyReactionSound';
import { keyboardEventToVk } from '../website/src/webKeyMap';
import { isBoySkin, normalizeCharacterId, boySkinName } from './boySkins';
import { boyBrowserPreviewBuild } from './boyBrowserPreview';

// Shared local/hosted composition of the real desktop canvas and original menu.
if (!boyBrowserPreviewBuild) throw new Error('Browser preview build required');
document.querySelector('#checks')!.closest('details')!.hidden = !import.meta.env.DEV;
if (!import.meta.env.DEV) document.querySelector('#review-note')!.textContent =
  '网页试玩响应当前页面内的键鼠操作，尚未打包成安装程序。';
const pet = document.querySelector<HTMLIFrameElement>('#pet-window')!;
const menu = document.querySelector<HTMLIFrameElement>('#menu-window')!;
const reviewSurface = document.querySelector<HTMLElement>('#desktop-preview-surface')!;
const annotationFrame = document.querySelector<HTMLElement>('.preview-annotation-frame')!;
const annotationLayer = document.querySelector<HTMLElement>('#annotation-layer')!;
type PreviewNote = { id: number; x: number; y: number; text: string };
const annotationStorageKey = 'kuroning-local-preview-annotations-v1';
let previewNotes: PreviewNote[] = (() => {
  try {
    const parsed = JSON.parse(localStorage.getItem(annotationStorageKey) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((item): item is PreviewNote =>
      Number.isInteger(item?.id) && Number.isFinite(item?.x) && Number.isFinite(item?.y) && typeof item?.text === 'string') : [];
  } catch { return []; }
})();
const annotationStatus = document.querySelector<HTMLElement>('#annotation-status')!;
function savePreviewNotes() {
  localStorage.setItem(annotationStorageKey, JSON.stringify(previewNotes));
  renderPreviewNotes();
}
function editPreviewNote(note: PreviewNote) {
  const value = prompt(`批注 ${previewNotes.indexOf(note) + 1}：\n留空可删除；取消则保留。`, note.text);
  if (value === null) return;
  if (!value.trim()) previewNotes = previewNotes.filter(item => item.id !== note.id);
  else note.text = value.trim();
  savePreviewNotes();
}
function renderPreviewNotes() {
  annotationLayer.replaceChildren();
  const list = document.querySelector<HTMLElement>('#annotation-list')!;
  list.replaceChildren();
  previewNotes.forEach((note, index) => {
    const pin = document.createElement('button');pin.type = 'button';pin.className = 'annotation-pin';
    pin.textContent = String(index + 1);pin.title = `${note.text}（点击编辑）`;
    pin.style.left = `${note.x * 100}%`;pin.style.top = `${note.y * 100}%`;
    pin.addEventListener('click', event => { event.stopPropagation();editPreviewNote(note); });
    annotationLayer.append(pin);
    const item = document.createElement('li');item.textContent = `${index + 1}. ${note.text}`;
    item.title = '点击编辑或删除';item.tabIndex = 0;item.addEventListener('click', () => editPreviewNote(note));
    list.append(item);
  });
}
renderPreviewNotes();
document.querySelector<HTMLButtonElement>('#annotation-mode')!.onclick = event => {
  const button = event.currentTarget as HTMLButtonElement;
  const marking = button.getAttribute('aria-pressed') !== 'true';
  button.setAttribute('aria-pressed', String(marking));button.textContent = marking ? '关闭画面批注' : '开启画面批注';
  reviewSurface.dataset.marking = String(marking);
  annotationStatus.textContent = marking ? '批注模式已开启：点画面位置添加说明；已有编号可点击编辑。' : '批注模式已关闭，人物预览的键鼠交互已恢复。';
};
annotationLayer.addEventListener('click', event => {
  if (event.target !== annotationLayer || reviewSurface.dataset.marking !== 'true') return;
  const bounds = annotationFrame.getBoundingClientRect();
  const x = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width));
  const y = Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height));
  const text = prompt('写下这里需要调整的内容：');
  if (!text?.trim()) return;
  previewNotes.push({ id: Date.now(), x, y, text: text.trim() });savePreviewNotes();
  annotationStatus.textContent = `已保存 ${previewNotes.length} 条批注，可点击编号修改。`;
});
document.querySelector<HTMLButtonElement>('#annotation-copy')!.onclick = async () => {
  const report = previewNotes.map((note, index) => `${index + 1}. (${Math.round(note.x * 100)}%, ${Math.round(note.y * 100)}%) ${note.text}`).join('\n');
  if (!report) { annotationStatus.textContent = '还没有批注。';return; }
  try { await navigator.clipboard.writeText(report);annotationStatus.textContent = '批注已复制，可直接粘贴到聊天里。'; }
  catch {
    const input = document.createElement('textarea');input.value = report;document.body.append(input);input.select();
    const copied = document.execCommand('copy');input.remove();
    annotationStatus.textContent = copied ? '批注已复制，可直接粘贴到聊天里。' : '复制失败，请选中下方批注列表手动复制。';
  }
};
document.querySelector<HTMLButtonElement>('#annotation-clear')!.onclick = () => {
  if (!previewNotes.length || !confirm('清空这台电脑保存的所有画面批注？')) return;
  previewNotes = [];savePreviewNotes();annotationStatus.textContent = '批注已清空。';
};
document.querySelectorAll<HTMLButtonElement>('[data-preview-key]').forEach(button => button.onclick = () => {
  const vk = Number(button.dataset.previewKey);
  pet.contentWindow?.postMessage({ type: 'boy-preview-test-key', vk }, location.origin);
});
document.querySelector<HTMLElement>('#test-environment')!.hidden = !import.meta.env.DEV;
document.querySelector<HTMLElement>('#environment-note')!.hidden = !import.meta.env.DEV;
const character = document.querySelector<HTMLSelectElement>('#character')!;
const params = new URLSearchParams(location.search);
const shortcutPlatformParam = import.meta.env.DEV && ['macos','windows'].includes(params.get('shortcutPlatform') ?? '') ? `&shortcutPlatform=${params.get('shortcutPlatform')}` : '';
const requestedSkin = params.get('breed');
const normalIntro = document.querySelector('#review-intro')!.textContent;
character.value = params.get('armOutline') === '1' ? 'outline-boy' : normalizeCharacterId(requestedSkin ?? 'test-boy');
const syncCharacter = () => {
  const label = boySkinName(character.value);
  document.querySelector('#review-title')!.textContent = `${label} · 状态与右键菜单`;
  const minimal = character.value === 'outline-boy';
  const ning = character.value === 'test-boy';
  document.querySelector<HTMLElement>('#demo-controls')!.hidden = false;
  document.querySelectorAll<HTMLElement>('[data-ning-demo]').forEach(button => button.hidden = !ning);
  document.querySelector<HTMLElement>('[data-demo=boop]')!.textContent = '轻点鼻子 · 对眼';
  document.querySelector<HTMLElement>('#preview-audio')!.closest('label')!.hidden = false;
  document.querySelector<HTMLElement>('#preview-dock')!.closest('label')!.hidden = false;
  document.querySelector<HTMLElement>('[data-demo=privacy]')!.hidden = false;
  document.querySelector<HTMLElement>('#reaction-sound-status')!.hidden = false;
  document.querySelector<HTMLElement>('#touch-status')!.hidden = false;
  document.querySelector<HTMLElement>('#environment-note')!.textContent = 'Dock 为网页位置示意，耳机为模拟输出；Mac 安装版读取实际系统状态。';
  document.querySelector('#review-intro')!.textContent = ning
    ? 'Ning：人物与小狗分别绘制并同步睁眼、闭眼、腮红、闭眼笑和生气；保留现有完整互动、今日次数、计时器与喝水提醒。点击“实际操作”试打字和鼠标，上方可切换视角。'
    : minimal ? '线条少年：保留键盘、鼠标、表情、隐私和侧边互动；不显示计时器、水杯，生气时不播放音效。' : normalIntro;
  document.querySelector<HTMLButtonElement>('[data-demo="headphones"]')!.hidden = minimal;
  boyReactionSound.onStatusChange?.(boyReactionSound.getState());
  document.title = `${label} · ${import.meta.env.DEV ? '本地' : '网页'}交互预览`;
};
pet.src = `/dev/boy-stage.html?boyToolsPreview=1&breed=${character.value}${shortcutPlatformParam}`;
menu.src = `/menu.html?breed=${character.value}&tab=interact&lang=zh-CN&boyToolsPreview=1${shortcutPlatformParam}`;
syncCharacter();
let previewHeadphoneMode: 'auto'|'on'|'off' = 'off';
const send = (message: object) => pet.contentWindow?.postMessage(message, location.origin);
let previewRegularMode=false;
const publishApplicationMode=()=>{
  document.body.dataset.applicationMode=previewRegularMode?'regular':'accessory';
  menu.contentWindow?.postMessage({type:'boy-preview-application-mode-state',regular:previewRegularMode},location.origin);
};
window.addEventListener('keydown',event=>onPreviewApplicationModeKey(event,()=>{previewRegularMode=!previewRegularMode;publishApplicationMode();}),{capture:true});
document.querySelector<HTMLSelectElement>('#preview-sunflower')!.onchange = event =>
  send({type:'boy-preview-sunflower',phase:(event.target as HTMLSelectElement).value});
document.querySelector<HTMLSelectElement>('#preview-background')!.onchange=event=>document.body.classList.toggle('preview-light',(event.target as HTMLSelectElement).value==='light');
document.querySelector<HTMLSelectElement>('#preview-dock')!.onchange=event=>{
  const side=(event.target as HTMLSelectElement).value;
  document.querySelector<HTMLElement>('#desktop-preview-surface')!.dataset.dock=side;
  send({type:'boy-preview-demo',demo:side==='none'?'peek-none':`peek-${side}`});
};
document.querySelector<HTMLSelectElement>('#preview-audio')!.onchange=event=>
  send({type:'boy-preview-audio-output',kind:(event.target as HTMLSelectElement).value});
character.onchange = () => {
  syncCharacter();send({ type: 'boy-preview-settings', patch: { catBreed: character.value } });
  menu.src = `/menu.html?breed=${character.value}&tab=interact&lang=zh-CN&boyToolsPreview=1${shortcutPlatformParam}`;
};
const liveButton = document.querySelector<HTMLButtonElement>('#live')!;
const interactionStatus = document.querySelector<HTMLElement>('#interaction-status')!;
const soundStatus = document.querySelector<HTMLElement>('#reaction-sound-status')!;
if (character.value === 'outline-boy') soundStatus.textContent = '线条少年：生气时不播放音效。';
boyReactionSound.onStatusChange = state => {
  soundStatus.dataset.phase = state;
  soundStatus.textContent = character.value === 'outline-boy' && state !== 'playing' && state !== 'error'
    ? '线条少年：生气时不播放音效。' : state === 'playing' ? '正在播放鼻子点击音效「干横么」（音量 50%）。'
    : state === 'muted' ? '互动音效已关闭，可在右键菜单 → 互动中开启。'
    : state === 'blocked' ? '点击“实际操作”后再试音效。'
    : state === 'error' ? '音效未能播放，请刷新预览后重试。'
    : state === 'idle' ? '互动音效已开启：仅轻点鼻子对眼时播放「干横么」（音量 50%）。'
    : '互动音效已就绪：仅轻点鼻子对眼时播放「干横么」（音量 50%）。';
};
window.addEventListener('pointerdown', () => boyReactionSound.unlock(), { capture: true });
window.addEventListener('keydown', () => boyReactionSound.unlock(), { capture: true });
let desktopPresence:DesktopPresence={visible:true,paused:false};
let actualMode = false;
const forwardedKeys = new Set<number>();
function syncActualMode(live: boolean) {
  actualMode = live;liveButton.setAttribute('aria-pressed', String(live));
  interactionStatus.textContent = live
    ? character.value==='test-boy'?'实际操作已开启：打字、鼠标、抚摸、鼻子和下巴互动均可试，人物和小狗会同步切换表情。':'实际操作已开启：直接打字，在人物画面内移动、点击鼠标或来回抚摸；右键可打开设置。'
    : '正在预览单独动作；点击“实际操作”返回键鼠试玩。';
}
liveButton.onclick = () => {
  showMenu(false);send({ type: 'boy-preview-live' });pet.contentWindow?.focus();
};
// Iframe input never bubbles here. Forward only keys received by the outer page,
// leaving menu fields, selectors and button shortcuts in their normal controls.
window.addEventListener('keydown', event => {
  if (onPreviewVisibilityKey(event,togglePreviewVisibility)) return;
  if (desktopPresence.paused || !actualMode || event.metaKey || event.ctrlKey && event.key === 'r') return;
  const target = event.target as HTMLElement | null;
  if (target?.closest('input,select,textarea,button,summary') || target?.isContentEditable) return;
  const vk = keyboardEventToVk(event);if (vk === null) return;
  event.preventDefault();forwardedKeys.add(vk);
  send({ type: 'boy-preview-key', vk, down: true, repeat: event.repeat });
});
window.addEventListener('keyup', event => {
  const vk = keyboardEventToVk(event);if (vk === null || !forwardedKeys.delete(vk)) return;
  send({ type: 'boy-preview-key', vk, down: false });
});
window.addEventListener('blur', () => {
  for (const vk of forwardedKeys) send({ type: 'boy-preview-key', vk, down: false });
  forwardedKeys.clear();
});
function applyPresence(state:DesktopPresence) {
  desktopPresence=state;
    for(const vk of forwardedKeys)send({type:'boy-preview-key',vk,down:false});forwardedKeys.clear();
    pet.style.visibility=desktopPresence.visible?'visible':'hidden';
    // Hidden iframe cannot receive input; paused previews also discard forwarded input.
    send({type:'boy-preview-pause',paused:desktopPresence.paused});
    const status=document.querySelector<HTMLElement>('#presence-preview-status')!;
    status.hidden=desktopPresence.visible&&!desktopPresence.paused;
    status.textContent=desktopPresence.paused?'已暂停监听。点击“菜单栏面板（示意）”可恢复。':'角色已隐藏。点击“菜单栏面板（示意）”可恢复。';
  menu.contentWindow?.postMessage({type:'boy-preview-presence-sync',state:desktopPresence},location.origin);
}
function togglePreviewVisibility() {applyPresence(nextDesktopPresence(desktopPresence,'toggle-visible'));showMenu(false);window.focus();}
function showMenu(open:boolean) {
  menu.hidden=!open;
  if(open) {menu.contentWindow?.postMessage({type:'boy-preview-presence-sync',state:desktopPresence},location.origin);menu.contentWindow?.focus();}
}
document.querySelector('#menubar-toggle')!.addEventListener('click',()=>{
  showMenu(menu.hidden);
  if(!menu.hidden)menu.contentWindow?.postMessage({type:'boy-preview-panel-tab',tab:'system'},location.origin);
});
document.querySelector('#menu-toggle')!.addEventListener('click', () => showMenu(menu.hidden));
document.querySelectorAll<HTMLButtonElement>('[data-demo]').forEach(button => button.onclick = () => {
  send({ type: 'boy-preview-demo', demo: button.dataset.demo });pet.contentWindow?.focus();
});
const layout = document.querySelector<HTMLSelectElement>('#layout')!, orient = document.querySelector<HTMLSelectElement>('#orient')!;
let previewTrackpad = false;
let previewTabletMode='mouse',previewHoverFade='off',previewWhiteKeyboard=false;
let previewScale = 1;
const pointerSelect = document.querySelector<HTMLSelectElement>('#preview-pointer')!;
pointerSelect.onchange = () => {
  previewTrackpad = pointerSelect.value === 'trackpad';
  previewTabletMode=pointerSelect.value==='tablet'?'tablet':'mouse';
  send({type:'boy-preview-settings',patch:{trackpadEnabled:previewTrackpad,tabletMode:pointerSelect.value==='tablet'?'tablet':'mouse'}});
  syncMenuKeyboard();
};
const syncMenuKeyboard = () => menu.contentWindow?.postMessage({ type: 'boy-preview-sync-keyboard',
  keyboardLayout: layout.value, keyboardOrientation: orient.value, headphoneMode: previewHeadphoneMode, trackpadEnabled: previewTrackpad, tabletMode:previewTabletMode,hoverFadeMode:previewHoverFade,whiteKeyboard:previewWhiteKeyboard,scale: previewScale }, location.origin);
function resizePet() {
  // Keep each keyboard layout's preview canvas fixed while the engine scales
  // its contents. The native window sizing behavior is unchanged.
  pet.style.boxSizing = 'content-box';
  pet.style.width = keyboardViewport(normalizeKeyboardLayout(layout.value)).width+'px';
  pet.style.height = keyboardViewport(normalizeKeyboardLayout(layout.value)).height+'px';
}
resizePet();
layout.onchange = orient.onchange = () => {
  resizePet();send({ type: 'boy-preview-settings', patch: { keyboardLayout: layout.value, keyboardOrientation: orient.value } });
  syncMenuKeyboard();
  if (actualMode) pet.contentWindow?.focus();
};
window.addEventListener('message', event => {
  if (event.origin !== location.origin) return;
  if (event.source !== pet.contentWindow && event.source !== menu.contentWindow) return;
  const message = event.data;
  if(message?.type==='boy-preview-application-mode-ready'){publishApplicationMode();return;}
  if(message?.type==='boy-preview-application-mode'){previewRegularMode=message.toggle?!previewRegularMode:message.regular===true;publishApplicationMode();return;}
  if (message?.type === 'boy-preview-headphone-mode') { previewHeadphoneMode=message.mode;syncMenuKeyboard(); }
  if (message?.type === 'boy-preview-menu-ready' && event.source === menu.contentWindow) {
    syncMenuKeyboard();menu.contentWindow?.postMessage({type:'boy-preview-presence-sync',state:desktopPresence},location.origin);
  }
  if(message?.type==='boy-preview-toggle-visible') togglePreviewVisibility();
  if(message?.type==='boy-preview-presence'&&event.source===menu.contentWindow) {
    applyPresence(message.state);
  }
  if (message?.type === 'boy-preview-menu-open') showMenu(true);
  if (message?.type === 'boy-preview-menu-close') showMenu(false);
  if (message?.type === 'boy-preview-reaction') {
    if (message.reaction === 'angry' || message.reaction === 'cross-eye') boyReactionSound.play(message.reaction);
  }
  if (message?.type === 'boy-preview-settings') {
    if (isBoySkin(message.patch.catBreed)) { character.value = message.patch.catBreed;syncCharacter(); }
    if (typeof message.patch.trackpadEnabled === 'boolean') { previewTrackpad = message.patch.trackpadEnabled;pointerSelect.value = previewTrackpad ? 'trackpad' : 'mouse';syncMenuKeyboard(); }
    if (message.patch.tabletMode)previewTabletMode=message.patch.tabletMode;
    if (message.patch.hoverFadeMode){previewHoverFade=message.patch.hoverFadeMode;document.querySelector<HTMLSelectElement>('#preview-hover')!.value=previewHoverFade;}
    if (typeof message.patch.whiteKeyboard==='boolean')previewWhiteKeyboard=message.patch.whiteKeyboard;
    if(message.patch.tabletMode)pointerSelect.value=previewTabletMode==='tablet'?'tablet':previewTrackpad?'trackpad':'mouse';
    if (message.patch.headphoneMode) previewHeadphoneMode=message.patch.headphoneMode;
    if (typeof message.patch.scale === 'number' && Number.isFinite(message.patch.scale)) { previewScale = Math.max(.2, Math.min(1.5, message.patch.scale));syncMenuKeyboard(); }
    if (typeof message.patch.soundEnabled === 'boolean') boyReactionSound.setEnabled(message.patch.soundEnabled);
    if (message.patch.keyboardLayout) layout.value = message.patch.keyboardLayout;
    if (message.patch.keyboardOrientation) orient.value = message.patch.keyboardOrientation;
    resizePet();send(message);
  }
  if (message?.type === 'boy-preview-touch') {
    document.querySelector('#touch-status')!.textContent = message.privacy
      ? '隐私模式：鼻子和下巴互动已暂停。'
      : message.dragging ? '正在拖动人物，松手结束拖动。'
      : message.zone === 'nose' ? '已对准鼻子：不按键来回晃动时人物和小狗同步生气；轻点会短暂对眼。'
      : message.zone === 'chin' ? '已对准下巴：轻点，或不按鼠标来回轻划，会触发生气。'
      : '对准鼻子或下巴时，光标会变成黑色小手。';
  }
  if (message?.type === 'boy-preview-mode') syncActualMode(message.live === true);
  if (message?.type === 'boy-preview-state') document.querySelector('#state')!.textContent = message.text;
  if (message?.type === 'boy-preview-checks') {
    document.querySelector('#checks')!.textContent = message.text;
    document.body.dataset.tests = message.passed ? 'passed' : 'failed';
  }
});

const hoverSelect=document.querySelector<HTMLSelectElement>('#preview-hover')!;
hoverSelect.onchange=()=>{previewHoverFade=hoverSelect.value;send({type:'boy-preview-settings',patch:{hoverFadeMode:previewHoverFade,clickThroughLocked:previewHoverFade==='locked'}});};
let simulatedSleep=false;document.querySelector<HTMLButtonElement>('#preview-sleep')!.onclick=e=>{
  simulatedSleep=!simulatedSleep;send({type:'boy-preview-render-sleep',sleeping:simulatedSleep});
  (e.currentTarget as HTMLButtonElement).textContent=simulatedSleep?'恢复画面':'模拟锁屏／熄屏';
};
