import { keyboardViewport } from './keyboardLayout';
import { isMacPlatform } from './i18n';
import type { BrowserPreviewPlatform } from './browserPreviewPlatform';

const pet = document.querySelector<HTMLIFrameElement>('#pet-frame')!;
const menu = document.querySelector<HTMLIFrameElement>('#menu-frame')!;
const previewParams = new URLSearchParams(location.search);
const requestedPlatform = previewParams.get('platform');
const previewSession = `confirmation-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
let platform: BrowserPreviewPlatform = requestedPlatform === 'windows' ? 'windows'
  : requestedPlatform === 'macos' || isMacPlatform() ? 'macos' : 'windows';
document.querySelector<HTMLElement>('#preview-platform-label')!.textContent = `${platform === 'macos' ? 'macOS' : 'Windows'} · v17 布局`;
document.querySelectorAll<HTMLButtonElement>('[data-preview-platform]').forEach(button => {
  button.disabled = false;
  button.setAttribute('aria-pressed', String(button.dataset.previewPlatform === platform));
  button.onclick = () => {
    if (button.dataset.previewPlatform === platform) return;
    platform = button.dataset.previewPlatform as BrowserPreviewPlatform;
    latestSettings = null;
    pet.style.visibility = 'visible';
    noseHitOverlay.toggleAttribute('hidden', true);
    const url = new URL(location.href);
    url.searchParams.set('platform', platform);
    history.replaceState(null, '', url.href);
    loadPlatformFrames(true);
  };
});
const stageWrap = document.querySelector<HTMLElement>('#pet-frame-wrap')!;
const stateLabel = document.querySelector<HTMLElement>('#pet-state')!;
const badge = document.querySelector<HTMLElement>('#pet-badge')!;
const sendPet = (message: object) => pet.contentWindow?.postMessage(message, location.origin);
const sendMenu = (message: object) => menu.contentWindow?.postMessage(message, location.origin);
let latestSettings: Record<string, any> | null = null;
const annotationsKey = 'companion-ning-preview-notes-v1';
type Note = { id: number; x: number; y: number; text: string };
let notes: Note[] = [];
try { const saved = JSON.parse(localStorage.getItem(annotationsKey) ?? '[]');if (Array.isArray(saved)) notes = saved; } catch { /* Start with an empty list. */ }
const layer = document.querySelector<HTMLElement>('#annotation-layer')!;
const noteList = document.querySelector<HTMLOListElement>('#note-list')!;
const noseHitOverlay = document.querySelector<SVGSVGElement>('#nose-hit-overlay')!;
const noseHitEllipse = document.querySelector<SVGEllipseElement>('#nose-hit-ellipse')!;
const noseHitCenter = document.querySelector<SVGCircleElement>('#nose-hit-center')!;
let noseHitEnabled = false;
let noseHitTimer: number | null = null;

function updateNoseHitOverlay() {
  noseHitOverlay.toggleAttribute('hidden', true);
  if (!noseHitEnabled) return;
  const engine = (pet.contentWindow as (Window & { __boyPreview?: { engine: any } }) | null)?.__boyPreview?.engine;
  const canvas = engine?.canvas as HTMLCanvasElement | undefined;
  const zone = engine?.getCatHitZonesLogical?.().nose;
  const viewport = engine?.getViewportTransform?.();
  if (!canvas || !zone || !viewport || engine.peekAmount > 0.05) return;
  const canvasRect = canvas.getBoundingClientRect();
  const iframeRect = pet.getBoundingClientRect();
  const wrapRect = stageWrap.getBoundingClientRect();
  const scaleX = canvasRect.width / canvas.width;
  const scaleY = canvasRect.height / canvas.height;
  const x = iframeRect.left - wrapRect.left + canvasRect.left + (viewport.offsetX + zone.x * viewport.uniformScale) * scaleX;
  const y = iframeRect.top - wrapRect.top + canvasRect.top + (viewport.offsetY + zone.y * viewport.uniformScale) * scaleY;
  const rx = zone.rx * viewport.uniformScale * scaleX;
  const ry = zone.ry * viewport.uniformScale * scaleY;
  noseHitOverlay.setAttribute('viewBox', `0 0 ${stageWrap.clientWidth} ${stageWrap.clientHeight}`);
  noseHitEllipse.setAttribute('cx', String(x));noseHitEllipse.setAttribute('cy', String(y));
  noseHitEllipse.setAttribute('rx', String(rx));noseHitEllipse.setAttribute('ry', String(ry));
  noseHitEllipse.setAttribute('transform', `rotate(${(zone.rotation ?? 0) * 180 / Math.PI} ${x} ${y})`);
  noseHitCenter.setAttribute('cx', String(x));noseHitCenter.setAttribute('cy', String(y));
  noseHitOverlay.toggleAttribute('hidden', false);
}

function saveNotes() {
  localStorage.setItem(annotationsKey, JSON.stringify(notes));layer.replaceChildren();noteList.replaceChildren();
  notes.forEach((note, i) => {
    const pin = document.createElement('button');pin.type = 'button';pin.className = 'pin';pin.textContent = String(i + 1);
    pin.title = `${note.text}（点击编辑）`;pin.style.left = `${note.x * 100}%`;pin.style.top = `${note.y * 100}%`;
    pin.onclick = event => { event.stopPropagation();editNote(note); };layer.append(pin);
    const row = document.createElement('li');row.textContent = note.text;row.title = '点击编辑或删除';row.onclick = () => editNote(note);noteList.append(row);
  });
}
function editNote(note: Note) {
  const next = prompt('修改批注；留空删除，取消保留。', note.text);if (next === null) return;
  if (!next.trim()) notes = notes.filter(item => item.id !== note.id);else note.text = next.trim();saveNotes();
}
saveNotes();

function syncLayout(settings: Record<string, any>) {
  latestSettings=settings;
  const size=keyboardViewport(settings.keyboardLayout??'65');
  const scale=Math.max(1,settings.scale??1);
  pet.style.width=`${size.width*scale}px`;pet.style.height=`${size.height*scale}px`;

  sendPet({type:'boy-preview-settings',patch:settings});

}
pet.addEventListener('load',()=>{if(latestSettings)syncLayout(latestSettings);sendPet({type:'boy-preview-demo',demo:'idle'});});

document.querySelector<HTMLButtonElement>('#start-interaction')!.onclick = event => {
  sendPet({ type: 'boy-preview-live' });
  const button = event.currentTarget as HTMLButtonElement;button.setAttribute('aria-pressed', 'true');button.textContent = '键鼠互动已开启';
  stateLabel.textContent = '可直接在人物画面内打字、拖动、触摸互动；设置页里的外观、计时器和喝水提醒可以实际操作。';
};
document.querySelectorAll<HTMLButtonElement>('[data-scene]').forEach(button => button.onclick = () =>
  sendPet({ type: 'boy-preview-demo', demo: button.dataset.scene }));
document.querySelector<HTMLButtonElement>('#nose-hit-toggle')!.onclick = event => {
  noseHitEnabled = !noseHitEnabled;
  const button = event.currentTarget as HTMLButtonElement;
  button.setAttribute('aria-pressed', String(noseHitEnabled));
  button.textContent = noseHitEnabled ? '隐藏鼻子命中范围' : '显示鼻子命中范围';
  if (noseHitEnabled) {
    updateNoseHitOverlay();noseHitTimer = window.setInterval(updateNoseHitOverlay, 80);
  } else {
    if (noseHitTimer !== null) window.clearInterval(noseHitTimer);noseHitTimer = null;
    noseHitOverlay.toggleAttribute('hidden', true);
  }
};
document.querySelector<HTMLButtonElement>('#mark-toggle')!.onclick = event => {
  const button = event.currentTarget as HTMLButtonElement;const enabled = button.getAttribute('aria-pressed') !== 'true';
  button.setAttribute('aria-pressed', String(enabled));button.textContent = enabled ? '关闭画面批注' : '开启画面批注';
  stageWrap.dataset.marking = String(enabled);
};
layer.onclick = event => {
  if (event.target !== layer || stageWrap.dataset.marking !== 'true') return;
  const rect = stageWrap.getBoundingClientRect();const text = prompt('写下此处需要调整的内容：');if (!text?.trim()) return;
  notes.push({ id: Date.now(), x: (event.clientX - rect.left) / rect.width, y: (event.clientY - rect.top) / rect.height, text: text.trim() });saveNotes();
};

window.addEventListener('message', event => {
  if (event.origin !== location.origin || (event.source !== menu.contentWindow && event.source !== pet.contentWindow)) return;
  const message = event.data;
  if (message?.type === 'boy-preview-native-settings' && event.source === menu.contentWindow) syncLayout(message.settings??{});
  if (message?.type === 'boy-preview-settings' && event.source === menu.contentWindow) syncLayout({...latestSettings,...message.patch});
  if (message?.type === 'boy-preview-ning-display' && event.source === menu.contentWindow) {
    sendPet({ type: 'boy-preview-ning-display', patch: message.patch });
  }
  if (message?.type === 'boy-preview-menu-ready')sendPet({type:'boy-preview-live'});
  if (message?.type === 'boy-preview-menu-open')menu.focus();
  if(message?.type==='boy-preview-toggle-visible'){
    const visible=pet.style.visibility==='hidden';
    sendMenu({type:'boy-preview-presence-sync',state:{visible,paused:false}});pet.style.visibility=visible?'visible':'hidden';sendPet({type:'boy-preview-visibility',visible});
  }
  if (message?.type === 'boy-preview-presence' && event.source === menu.contentWindow) {
    const state = message.state;pet.style.visibility = state.visible ? 'visible' : 'hidden';
    sendPet({ type: 'boy-preview-pause', paused: state.paused });
    sendPet({type:'boy-preview-visibility',visible:state.visible});
    sendMenu({ type: 'boy-preview-presence-sync', state });
    stateLabel.textContent = state.paused ? '预览：暂停监听并隐藏。' : state.visible ? '桌宠已显示。' : '宁已隐藏；计时器和已开启的打字音效继续运行。';
  }
  if (message?.type === 'boy-preview-touch') badge.textContent = message.zone === 'nose' ? '鼻子命中区' : message.zone === 'chin' ? '下巴命中区' : message.dragging ? '拖动中' : '互动预览';
  if (message?.type === 'boy-preview-state') stateLabel.textContent = message.text;
  if (message?.type === 'boy-preview-checks') {
    badge.textContent = message.passed ? '渲染检查通过' : '检查有失败项';badge.title = message.text ?? '';
    if (!message.passed) stateLabel.textContent = `有渲染自检未通过；可先照常检查画面。详情：${message.text ?? '无详情'}`;
  }
});

window.addEventListener('storage', event => {
  if (event.key === 'kuroning-ning-dog-visible')
    sendPet({ type: 'boy-preview-companion', enabled: event.newValue !== 'false' });
});
window.addEventListener('resize', updateNoseHitOverlay);

// Configure both frames before loading them so browser OS detection and the
// menu/desktop message bridge always agree on the selected preview platform.
function loadPlatformFrames(showAppearance: boolean) {
  document.querySelector<HTMLElement>('#preview-platform-label')!.textContent = `${platform === 'macos' ? 'macOS' : 'Windows'} · v17 布局`;
  document.querySelectorAll<HTMLButtonElement>('[data-preview-platform]').forEach(button =>
    button.setAttribute('aria-pressed', String(button.dataset.previewPlatform === platform)));
  for (const frame of [pet, menu]) {
    const url = new URL(frame.dataset.previewSrc!, location.href);
    url.searchParams.set('previewPlatform', platform);
    url.searchParams.set('previewSession', `${previewSession}-${platform}`);
    if (frame === menu && showAppearance) url.searchParams.set('tab', 'appearance');
    frame.src = url.href;
  }
}
loadPlatformFrames(Boolean(requestedPlatform));
