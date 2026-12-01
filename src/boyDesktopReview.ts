import { boyReactionSound } from './boyReactionSound';
import { keyboardEventToVk } from '../website/src/webKeyMap';
import { isBoySkin } from './boySkins';
import { boyBrowserPreviewBuild } from './boyBrowserPreview';

// Shared local/hosted composition of the real desktop canvas and original menu.
if (!boyBrowserPreviewBuild) throw new Error('Browser preview build required');
document.querySelector('#checks')!.closest('details')!.hidden = !import.meta.env.DEV;
if (!import.meta.env.DEV) document.querySelector('#review-note')!.textContent =
  '网页试玩响应当前页面内的键鼠操作，尚未打包成安装程序。';
const pet = document.querySelector<HTMLIFrameElement>('#pet-window')!;
const menu = document.querySelector<HTMLIFrameElement>('#menu-window')!;
const character = document.querySelector<HTMLSelectElement>('#character')!;
const requestedSkin = new URLSearchParams(location.search).get('breed');
character.value = isBoySkin(requestedSkin) ? requestedSkin : 'dafeiyu';
const syncCharacter = () => {
  const label = character.value === 'pink-boy' ? '粉色少年' : '清爽少年';
  document.querySelector('#review-title')!.textContent = `${label} · 状态与右键菜单`;
  document.title = `${label} · ${import.meta.env.DEV ? '本地' : '网页'}交互预览`;
};
pet.src = `/dev/boy-stage.html?boyToolsPreview=1&breed=${character.value}`;
menu.src = `/menu.html?breed=${character.value}&tab=interact&lang=zh-CN&boyToolsPreview=1`;
syncCharacter();
const send = (message: object) => pet.contentWindow?.postMessage(message, location.origin);
character.onchange = () => {
  syncCharacter();send({ type: 'boy-preview-settings', patch: { catBreed: character.value } });
  menu.src = `/menu.html?breed=${character.value}&tab=interact&lang=zh-CN&boyToolsPreview=1`;
};
const liveButton = document.querySelector<HTMLButtonElement>('#live')!;
const interactionStatus = document.querySelector<HTMLElement>('#interaction-status')!;
const soundStatus = document.querySelector<HTMLElement>('#reaction-sound-status')!;
boyReactionSound.onStatusChange = state => {
  soundStatus.dataset.phase = state;
  soundStatus.textContent = state === 'playing' ? '正在播放互动音效「干哼么」。'
    : state === 'muted' ? '互动音效已关闭，可在右键菜单 → 互动中开启。'
    : state === 'blocked' ? '点击“实际操作”后再试音效。'
    : state === 'error' ? '音效未能播放，请刷新预览后重试。'
    : state === 'idle' ? '互动音效已开启：生气和对眼时播放「干哼么」。'
    : '互动音效已就绪：生气和对眼时播放「干哼么」。';
};
window.addEventListener('pointerdown', () => boyReactionSound.unlock(), { capture: true });
window.addEventListener('keydown', () => boyReactionSound.unlock(), { capture: true });
let actualMode = false;
const forwardedKeys = new Set<number>();
function syncActualMode(live: boolean) {
  actualMode = live;liveButton.setAttribute('aria-pressed', String(live));
  interactionStatus.textContent = live
    ? '实际操作已开启：直接打字，在人物画面内移动、点击鼠标或来回抚摸；右键可打开设置。'
    : '正在预览单独动作；点击“实际操作”返回键鼠试玩。';
}
liveButton.onclick = () => {
  showMenu(false);send({ type: 'boy-preview-live' });pet.contentWindow?.focus();
};
// Iframe input never bubbles here. Forward only keys received by the outer page,
// leaving menu fields, selectors and button shortcuts in their normal controls.
window.addEventListener('keydown', event => {
  if (!actualMode || event.metaKey || event.ctrlKey && event.key === 'r') return;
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
function showMenu(open: boolean) { menu.hidden = !open;if (open) menu.contentWindow?.focus(); }
document.querySelector('#menu-toggle')!.addEventListener('click', () => showMenu(menu.hidden));
document.querySelectorAll<HTMLButtonElement>('[data-demo]').forEach(button => button.onclick = () => {
  send({ type: 'boy-preview-demo', demo: button.dataset.demo });pet.contentWindow?.focus();
});
const layout = document.querySelector<HTMLSelectElement>('#layout')!, orient = document.querySelector<HTMLSelectElement>('#orient')!;
const syncMenuKeyboard = () => menu.contentWindow?.postMessage({ type: 'boy-preview-sync-keyboard',
  keyboardLayout: layout.value, keyboardOrientation: orient.value }, location.origin);
function resizePet() { pet.style.width = layout.value === '108' ? '540px' : '420px';pet.style.height = layout.value === '108' ? '456px' : '440px'; }
layout.onchange = orient.onchange = () => {
  resizePet();send({ type: 'boy-preview-settings', patch: { keyboardLayout: layout.value, keyboardOrientation: orient.value } });
  syncMenuKeyboard();
  if (actualMode) pet.contentWindow?.focus();
};
window.addEventListener('message', event => {
  if (event.origin !== location.origin) return;
  if (event.source !== pet.contentWindow && event.source !== menu.contentWindow) return;
  const message = event.data;
  if (message?.type === 'boy-preview-menu-ready' && event.source === menu.contentWindow) syncMenuKeyboard();
  if (message?.type === 'boy-preview-menu-open') showMenu(true);
  if (message?.type === 'boy-preview-menu-close') showMenu(false);
  if (message?.type === 'boy-preview-reaction') {
    if (message.reaction === 'angry' || message.reaction === 'cross-eye') boyReactionSound.play(message.reaction);
  }
  if (message?.type === 'boy-preview-settings') {
    if (isBoySkin(message.patch.catBreed)) { character.value = message.patch.catBreed;syncCharacter(); }
    if (typeof message.patch.soundEnabled === 'boolean') boyReactionSound.setEnabled(message.patch.soundEnabled);
    if (message.patch.keyboardLayout) layout.value = message.patch.keyboardLayout;
    if (message.patch.keyboardOrientation) orient.value = message.patch.keyboardOrientation;
    resizePet();send(message);
  }
  if (message?.type === 'boy-preview-touch') {
    document.querySelector('#touch-status')!.textContent = message.privacy
      ? '隐私模式：鼻子和下巴互动已暂停。'
      : message.dragging ? '正在拖动人物，松手结束拖动。'
      : message.zone === 'nose' ? '已对准鼻子：不按键来回晃动会生气；轻点会短暂对眼。'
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
