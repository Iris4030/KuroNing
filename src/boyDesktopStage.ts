import { KuroCatEngine } from './catEngine';
import { DesktopBoyTools } from './desktopBoyTools';
import { keyboardEventToVk } from '../website/src/webKeyMap';
import { dailyTypingCounter } from './dailyTypingCounter';
import { runBoyMotionChecks, runBoyInputParityChecks } from './boyMotionChecks';
import { runDailyTypingCounterChecks } from './dailyTypingCounterChecks';
import { runBoyClockChecks } from './boyClockChecks';
import { runCountdownTimerChecks } from './countdownTimerChecks';
import { runWaterReminderChecks } from './waterReminderChecks';
import { runWaterReminderPlacementChecks } from './waterReminderPlacementChecks';
import { isBoySkin } from './boySkins';
import './boyTouchCursor.css';
import { boyBrowserPreviewBuild } from './boyBrowserPreview';
if (!boyBrowserPreviewBuild) throw new Error('Browser preview build required');
const canvas = document.querySelector<HTMLCanvasElement>('#preview')!;
const engine: any = new KuroCatEngine(canvas);
const requestedSkin = new URLSearchParams(location.search).get('breed');
engine.setCatAppearance(isBoySkin(requestedSkin) ? requestedSkin : 'dafeiyu');engine.setKeyboardConfig('65', 'cat');
engine.showKeyBubbles = true;
// Read-only access to the actual preview instance for browser verification.
// The stage itself is development-only; no alternate geometry is installed.
Object.assign(window, { __boyPreview: { engine } });
const report = (value: object) => window.parent.postMessage(value, location.origin);
engine.onBoyReaction = (reaction: 'angry' | 'cross-eye') => report({ type: 'boy-preview-reaction', reaction });
const tools = new DesktopBoyTools(engine, () => report({ type: 'boy-preview-menu-open' }));tools.setActive(true);
const pressed = new Set<number>();
let actualMode = false;
let hoverPoint: { x: number; y: number } | null = null;
let touchSignature = '';
let headphones = false, privacy = false, down: { x: number; y: number; dragging: boolean; zone: ReturnType<KuroCatEngine['hitTestCatZoneAtClientPoint']> } | null = null;
function syncTouchCursor(): void {
  const dragging = Boolean(down?.dragging);
  const zone = engine.privacyMode || !hoverPoint || dragging ? null
    : down ? down.zone : engine.hitTestCatZoneAtClientPoint(hoverPoint.x, hoverPoint.y);
  const touchZone = zone === 'nose' || zone === 'chin' ? zone : null;
  const signature = `${touchZone}/${dragging}/${engine.privacyMode}`;
  if (signature === touchSignature) return;
  touchSignature = signature;
  canvas.classList.toggle('pet-hover', touchZone !== null);
  canvas.classList.toggle('pet-dragging', dragging);
  if (touchZone) canvas.dataset.touchZone = touchZone;else delete canvas.dataset.touchZone;
  canvas.title = touchZone === 'nose' ? '鼻子：来回晃动生气，轻点对眼'
    : touchZone === 'chin' ? '下巴：轻点或来回轻划' : '';
  report({ type: 'boy-preview-touch', zone: touchZone, dragging, privacy: engine.privacyMode });
}
function clearTouchCursor(): void { hoverPoint = null;syncTouchCursor(); }
function release() {
  for (const vk of pressed) engine.onKeyUp(vk);pressed.clear();
  engine.onMouseUp('left');engine.onMouseUp('right');engine.onMouseUp('middle');
  if (down?.dragging) engine.setDragging(false);down = null;clearTouchCursor();
}
function markActualOperation(): void {
  if (actualMode) return;
  actualMode = true;report({ type: 'boy-preview-mode', live: true });
}
function keyInput(vk: number, isDown: boolean, repeat = false): void {
  if (!isDown) { pressed.delete(vk);engine.onKeyUp(vk);return; }
  markActualOperation();pressed.add(vk);engine.onKeyDown(vk, repeat);
  if (!privacy) dailyTypingCounter.record(repeat);
}
function enableActualOperation(): void {
  release();privacy = false;engine.setPrivacyMode(false);
  engine.setPeekEdge('none');engine.setPeekPreview('none');
  engine.triggerWakeDemo();engine.petEnergy = 0;engine.chinScratchEnergy = 0;
  engine.boopUntil = 0;engine.curiousUntil = 0;engine.dafeiyu.resetHands();
  engine.onWindowCursor(-1, -1, false);engine.lastMouseMoveAt = -10000;
  actualMode = false;markActualOperation();engine.start();canvas.focus();
}
window.addEventListener('keydown', event => {
  if (event.metaKey || event.ctrlKey && event.key === 'r') return;
  if ((event.target as HTMLElement)?.closest('input,select,button')) return;
  const vk = keyboardEventToVk(event);if (vk === null) return;
  event.preventDefault();keyInput(vk, true, event.repeat);
});
window.addEventListener('keyup', event => { const vk = keyboardEventToVk(event);if (vk !== null) keyInput(vk, false); });
window.addEventListener('blur', release);
canvas.addEventListener('pointermove', event => {
  hoverPoint = { x: event.clientX, y: event.clientY };
  const pt = engine.clientToLogical(event.clientX, event.clientY);if (!pt) return;
  const size = engine.getLogicalSize(), zone = engine.hitTestCatZoneLogical(pt.x, pt.y);
  engine.onWindowCursor(pt.x / size.w, pt.y / size.h, zone === 'head' || zone === 'nose' || zone === 'chin');
  if (zone) engine.onPointerSpeedSample(event.clientX / 1440, event.clientY / 1440);
  if (!zone) engine.onGlobalMouseMove(event.clientX / innerWidth, event.clientY / innerHeight);
  if (down && Math.hypot(event.clientX - down.x, event.clientY - down.y) > 4) {
    if (!down.dragging) { down.dragging = true;engine.setDragging(true); }
    engine.updateDragVelocity((event.clientX - down.x) / 60);down.x = event.clientX;down.y = event.clientY;
  }
  syncTouchCursor();
});
canvas.addEventListener('pointerleave', () => { engine.onWindowCursor(-1, -1, false);clearTouchCursor(); });
canvas.addEventListener('pointerdown', event => {
  canvas.focus();markActualOperation();hoverPoint = { x: event.clientX, y: event.clientY };
  const button = event.button === 2 ? 'right' : event.button === 1 ? 'middle' : 'left';
  if (button === 'middle') event.preventDefault();
  if (button === 'left') {
    canvas.setPointerCapture(event.pointerId);
    down = { x: event.clientX, y: event.clientY, dragging: false, zone: engine.hitTestCatZoneAtClientPoint(event.clientX, event.clientY) };
  }
  engine.onMouseDown(button);syncTouchCursor();
});
canvas.addEventListener('pointerup', event => {
  const button = event.button === 2 ? 'right' : event.button === 1 ? 'middle' : 'left';
  engine.onMouseUp(button);if (button !== 'left') { syncTouchCursor();return; }
  if (down?.dragging) engine.setDragging(false);
  else if (down) engine.onCatTapAtClientPoint(event.clientX, event.clientY, down.zone);
  down = null;syncTouchCursor();
});
canvas.addEventListener('pointercancel', release);
canvas.addEventListener('contextmenu', event => { event.preventDefault();report({ type: 'boy-preview-menu-open' }); });
window.addEventListener('message', event => {
  if (event.origin !== location.origin || event.source !== window.parent) return;
  const message = event.data;
  if (message?.type === 'boy-preview-live') { enableActualOperation();return; }
  if (message?.type === 'boy-preview-key') {
    if (actualMode && Number.isInteger(message.vk)) keyInput(message.vk, message.down === true, message.repeat === true);
    return;
  }
  if (message?.type === 'boy-preview-settings') {
    const patch = message.patch;
    if (patch.keyboardLayout || patch.keyboardOrientation) engine.setKeyboardConfig(patch.keyboardLayout ?? engine.keyboardLayout, patch.keyboardOrientation ?? engine.keyboardOrientation);
    if (patch.scale !== undefined) engine.setRenderScale(patch.scale);
    if (patch.headphoneMode) { headphones = patch.headphoneMode === 'on';engine.setHeadphones(headphones); }
    if (patch.catBreed) { release();engine.setCatAppearance(patch.catBreed);tools.setActive(isBoySkin(patch.catBreed)); }
    if (patch.showKeyBubbles !== undefined) engine.showKeyBubbles = patch.showKeyBubbles;
    engine.resize();if (actualMode) canvas.focus();return;
  }
  if (message?.type !== 'boy-preview-demo') return;
  release();engine.onWindowCursor(-1, -1, false);engine.lastMouseMoveAt = -10000;
  const actions: Record<string, () => void> = {
    idle: () => { engine.setPeekEdge('none');engine.setPeekPreview('none');engine.triggerWakeDemo();engine.petEnergy = 0;engine.chinScratchEnergy = 0;engine.boopUntil = 0;engine.curiousUntil = 0; },
    'peek-left': () => engine.setPeekEdge('left'), 'peek-right': () => engine.setPeekEdge('right'),
    'peek-none': () => engine.setPeekEdge('none'),
    angry: () => engine.triggerCrossDemo(), sleep: () => engine.triggerSleepDemo(), wake: () => engine.triggerWakeDemo(),
    'nose-rub': () => engine.triggerCrossDemo(),
    curious: () => engine.triggerCuriousDemo(), boop: () => engine.triggerBoopDemo(), chin: () => engine.triggerChinScratchDemo(),
    knead: () => engine.triggerKneadDemo(), lift: () => engine.triggerScruffDemo(), happy: () => engine.triggerHappyDemo(),
    privacy: () => { privacy = !privacy;engine.setPrivacyMode(privacy); },
    headphones: () => { headphones = !headphones;engine.setHeadphones(headphones); },
  };
  actions[message.demo]?.();
  if (message.demo !== 'privacy' && message.demo !== 'headphones') {
    actualMode = false;report({ type: 'boy-preview-mode', live: false });
  }
  canvas.focus();syncTouchCursor();
});
window.addEventListener('resize', () => engine.resize());
engine.start();
// Hit-test only: following breathing/leaning must never synthesize pet strokes.
const touchTicker = setInterval(syncTouchCursor, 80);
window.addEventListener('pagehide', () => clearInterval(touchTicker), { once: true });
setInterval(() => report({ type: 'boy-preview-state', text: `${engine.catBreed === 'pink-boy' ? '粉色少年' : '清爽少年'}：${engine.getStateSummary().mood} · 今日 ${dailyTypingCounter.getToday().toLocaleString()} 次` }), 400);
if (import.meta.env.DEV) void (async () => {
  const canvas = document.querySelector<HTMLCanvasElement>('#scratch')!;
  const blue = await runBoyMotionChecks(canvas, 'dafeiyu');
  const pink = await runBoyMotionChecks(canvas, 'pink-boy');
  const inputs = await runBoyInputParityChecks(canvas);
  const counter = runDailyTypingCounterChecks();
  const clock = await runBoyClockChecks(canvas);
  const timer = runCountdownTimerChecks();
  const water = runWaterReminderChecks(),waterPlacement=await runWaterReminderPlacementChecks(canvas);
  return { passed: blue.passed && pink.passed && inputs.passed && counter.passed && clock.passed && timer.passed && water.passed && waterPlacement.passed,
    text: `清爽少年：${blue.text}\n粉色少年：${pink.text}\n${inputs.text}\n${counter.text}\n${clock.text}\n${timer.text}\n${water.text}\n${waterPlacement.text}` };
})().then(result => report({ type: 'boy-preview-checks', ...result })).catch(error => report({ type: 'boy-preview-checks', passed: false, text: String(error) }));
