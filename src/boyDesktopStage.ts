import { onPreviewVisibilityKey } from './visibilityShortcut';
import { onPreviewApplicationModeKey } from './macApplicationMode';
import './style.css';
import { applyDeviceSettings, hoverFadeActive, type DeviceSettings } from './deviceOptions';
import { runFixedViewportChecks } from './fixedViewportChecks';
import './previewDiagnostics';
import { runUpstreamCompatibilityChecks } from './upstreamCompatibilityChecks';
import { runTestingFixChecks } from './testingFixChecks';
import { usesHeadphoneOutput, type AudioOutputInfo } from './headphoneOutput';
import { KuroCatEngine } from './catEngine';
import { catAudio } from './audio';
import { boyReactionSound } from './boyReactionSound';
import { DesktopBoyTools } from './desktopBoyTools';
import { keyboardEventToVk } from '../website/src/webKeyMap';
import { dailyTypingCounter } from './dailyTypingCounter';
import { runBoyMotionChecks, runBoyInputParityChecks } from './boyMotionChecks';
import { runDailyTypingCounterChecks } from './dailyTypingCounterChecks';
import { runBoyClockChecks } from './boyClockChecks';
import { runCountdownTimerChecks } from './countdownTimerChecks';
import { runWaterReminderChecks } from './waterReminderChecks';
import { runWaterReminderPlacementChecks } from './waterReminderPlacementChecks';
import { isBoySkin, normalizeCharacterId, hasBoyTools, boySkinName } from './boySkins';
import './boyTouchCursor.css';
import { boyBrowserPreviewBuild } from './boyBrowserPreview';
if (!boyBrowserPreviewBuild) throw new Error('Browser preview build required');
const canvas = document.querySelector<HTMLCanvasElement>('#preview')!;
const engine: any = new KuroCatEngine(canvas, { fitToViewport: false });
const params = new URLSearchParams(location.search);
const requestedSkin = params.get('armOutline') === '1' ? 'outline-boy' : params.get('breed');
const deviceSettings: DeviceSettings & {clickThroughLocked?:boolean} = {};
if (params.has('approvedNing')) engine.useApprovedNingPresentation();
engine.setCatAppearance(normalizeCharacterId(requestedSkin ?? 'test-boy'));engine.setKeyboardConfig('65', 'cat');
// Development-only scale audit: keep the viewport fixed while rendering the
// same engine and DOM tools at different scales. No saved preferences are changed.
const auditScale = Number(params.get('auditScale'));
if (import.meta.env.DEV && params.has('auditScale') && Number.isFinite(auditScale)) {
  engine.setRenderScale(Math.max(.2, Math.min(1.5, auditScale)));
}
engine.showKeyBubbles = true;
function syncNingDisplayOptions(): void {
  try {
    engine.setNingDisplayOptions({
      companion: localStorage.getItem('kuroning-ning-dog-visible') !== 'false',
      dailyCount: localStorage.getItem('kuroning-ning-count-visible') !== 'false',
    });
  } catch { engine.setNingDisplayOptions({ companion: true, dailyCount: true }); }
}
syncNingDisplayOptions();
window.addEventListener('storage', event => {
  if (event.key === 'kuroning-ning-dog-visible' || event.key === 'kuroning-ning-count-visible') syncNingDisplayOptions();
});
const syncCanvasLabel=()=>canvas.setAttribute('aria-label','在此打字、移动鼠标或抚摸人物');
syncCanvasLabel();
// Read-only access to the actual preview instance for browser verification.
// The stage itself is development-only; no alternate geometry is installed.
Object.assign(window, { __boyPreview: { engine } });
const report = (value: object) => window.parent.postMessage(value, location.origin);
engine.onBoyReaction = (reaction: 'angry' | 'cross-eye') => {
  boyReactionSound.play(reaction);report({ type: 'boy-preview-reaction', reaction });
};
const tools = new DesktopBoyTools(engine, () => report({ type: 'boy-preview-menu-open' }));tools.setActive(hasBoyTools(engine.catBreed));
const pressed = new Set<number>();
let actualMode = false;
let listeningPaused = false;
let hoverPoint: { x: number; y: number } | null = null;
let touchSignature = '';
let headphoneMode: 'auto' | 'on' | 'off' = 'off';
let previewOutput: AudioOutputInfo = {available:false,deviceName:null,dataSource:null,transport:null};
const previewOutputs: Record<string, AudioOutputInfo> = {
  unknown: {available:true,deviceName:'USB Audio',dataSource:null,transport:'usb '},
  speaker: {available:true,deviceName:'Built-in Output',dataSource:'Internal Speakers',transport:'bltn',outputTerminals:['spkr']},
  wired: {available:true,deviceName:'Built-in Output',dataSource:'Headphones',transport:'bltn',outputTerminals:['hdph']},
  bluetooth: {available:true,deviceName:'AirPods Pro',dataSource:null,transport:'blue',outputTerminals:['hdph']},
  usb: {available:true,deviceName:'USB Audio',dataSource:null,transport:'usb ',outputTerminals:['hdph']},
};
function syncHeadphones() { headphones=headphoneMode==='on'||headphoneMode==='auto'&&usesHeadphoneOutput(previewOutput)===true;engine.setHeadphones(headphones);report({type:'boy-preview-headphone-mode',mode:headphoneMode}); }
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
  if (!isDown) {
    pressed.delete(vk);if (typingSoundEnabled) catAudio.playKeyUp(vk);engine.onKeyUp(vk);return;
  }
  if (listeningPaused) return;
  markActualOperation();pressed.add(vk);engine.onKeyDown(vk, repeat);
  if (!repeat && typingSoundEnabled) catAudio.playKeyDown(vk);
  if (!privacy) dailyTypingCounter.record(repeat);
}
let typingSoundEnabled = false;
function unlockPreviewAudio(): void { catAudio.unlockTypingAudio();boyReactionSound.unlock(); }
canvas.addEventListener('pointerdown', unlockPreviewAudio, { capture: true });
window.addEventListener('keydown', unlockPreviewAudio, { capture: true });
function enableActualOperation(): void {
  release();privacy = false;engine.setPrivacyMode(false);
  engine.setPeekEdge('none');engine.setPeekPreview('none');
  engine.triggerWakeDemo();engine.petEnergy = 0;engine.chinScratchEnergy = 0;
  engine.boopUntil = 0;engine.curiousUntil = 0;engine.dafeiyu.resetHands();
  engine.onWindowCursor(-1, -1, false);engine.lastMouseMoveAt = -10000;
  actualMode = false;markActualOperation();engine.start();canvas.focus();
}
window.addEventListener('keydown', event => {
  if(onPreviewApplicationModeKey(event,()=>report({type:'boy-preview-application-mode',toggle:true}))) {release();return;}
  if(onPreviewVisibilityKey(event,()=>report({type:'boy-preview-toggle-visible'}))) {release();return;}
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
  if (typingSoundEnabled) catAudio.playMouseDown(button);
  if (button === 'middle') event.preventDefault();
  if (button === 'left') {
    canvas.setPointerCapture(event.pointerId);
    down = { x: event.clientX, y: event.clientY, dragging: false, zone: engine.hitTestCatZoneAtClientPoint(event.clientX, event.clientY) };
  }
  engine.onMouseDown(button);syncTouchCursor();
});
canvas.addEventListener('pointerup', event => {
  const button = event.button === 2 ? 'right' : event.button === 1 ? 'middle' : 'left';
  if (typingSoundEnabled) catAudio.playMouseUp(button);
  engine.onMouseUp(button);if (button !== 'left') { syncTouchCursor();return; }
  if (down?.dragging) engine.setDragging(false);
  else if (down) engine.onCatTapAtClientPoint(event.clientX, event.clientY, down.zone);
  down = null;syncTouchCursor();
});
canvas.addEventListener('wheel', event => { if (!listeningPaused) engine.onMouseWheel(event.deltaY); }, {passive:true});
canvas.addEventListener('pointercancel', release);
canvas.addEventListener('contextmenu', event => { event.preventDefault();report({ type: 'boy-preview-menu-open' }); });
window.addEventListener('message', event => {
  if (event.origin !== location.origin || event.source !== window.parent) return;
  const message = event.data;
  if (message?.type === 'boy-preview-sunflower' && import.meta.env.DEV) {
    if (typeof message.enabled === 'boolean') tools.previewSetSunflowerEnabled(message.enabled);
    else tools.previewSunflowerPhase(message.phase);return;
  }
  if (message?.type === 'boy-preview-components' && import.meta.env.DEV) {
    tools.previewSetComponentModes(message.timerMode,message.waterMode,message.timerMinutes,message.waterMinutes);return;
  }
  if (message?.type === 'boy-preview-timer-test' && import.meta.env.DEV) { tools.previewTestTimer();return; }
  if (message?.type === 'boy-preview-water-test' && import.meta.env.DEV) { tools.previewTestWater();return; }
  if (message?.type === 'boy-preview-visibility') {
    canvas.style.visibility = message.visible === false ? 'hidden' : 'visible';tools.setDesktopHidden(message.visible===false);return;
  }
  if (message?.type === 'boy-preview-audio-output' && import.meta.env.DEV) {
    previewOutput=previewOutputs[message.kind]??previewOutputs.unknown;
    headphoneMode='auto';syncHeadphones();return;
  }
  if (message?.type === 'boy-preview-pause') { listeningPaused=message.paused===true;release();engine.onWindowCursor(-1,-1,false);return; }
  if (message?.type === 'boy-preview-live') { enableActualOperation();return; }
  if (message?.type === 'boy-preview-key') {
    if (actualMode && Number.isInteger(message.vk)) keyInput(message.vk, message.down === true, message.repeat === true);
    return;
  }
  if (message?.type === 'boy-preview-test-key' && import.meta.env.DEV && Number.isInteger(message.vk)) {
    // A local-only keycap check for the reported white MacBook K/L highlights.
    // It bypasses OS input and text entry while exercising the real canvas path.
    const vk = Number(message.vk);engine.onKeyDown(vk, false);
    window.setTimeout(() => engine.onKeyUp(vk), 850);
    return;
  }
  if (message?.type === 'boy-preview-render-sleep') {
    tools.setDisplaySleeping(Boolean(message.sleeping));
    engine.setDisplaySleeping(Boolean(message.sleeping));
    document.body.classList.toggle('display-sleeping',Boolean(message.sleeping));
    if(!message.sleeping)tools.refreshAfterWake();return;
  }
  if (message?.type === 'boy-preview-companion') {
    engine.setNingDisplayOptions({ companion: message.enabled !== false });return;
  }
  if (message?.type === 'boy-preview-ning-display') {
    if (message.patch && typeof message.patch === 'object') engine.setNingDisplayOptions(message.patch);return;
  }
  if (message?.type === 'boy-preview-settings') {
    const patch = message.patch;
    if (patch.keyboardLayout || patch.keyboardOrientation || typeof patch.whiteKeyboard === 'boolean') engine.setKeyboardConfig(patch.keyboardLayout ?? engine.keyboardLayout, patch.keyboardOrientation ?? engine.keyboardOrientation, patch.whiteKeyboard ?? deviceSettings.whiteKeyboard);
    Object.assign(deviceSettings,patch);applyDeviceSettings(engine,deviceSettings);
    if (typeof patch.opacity === 'number') {
      canvas.style.opacity = String(patch.opacity);
      tools.setOpacity(patch.opacity);
    }
    if (patch.scale !== undefined) engine.setRenderScale(patch.scale);
    if (['auto','on','off'].includes(patch.headphoneMode)) { headphoneMode=patch.headphoneMode;syncHeadphones(); }
    if (patch.catBreed && patch.catBreed !== engine.catBreed) {
      release();engine.setCatAppearance(patch.catBreed);syncCanvasLabel();tools.setActive(hasBoyTools(patch.catBreed));
    }
    if (patch.showKeyBubbles !== undefined) engine.showKeyBubbles = patch.showKeyBubbles;
    if (typeof patch.fpsCap === 'number') engine.setFpsCap(patch.fpsCap);
    if (typeof patch.typingSoundEnabled === 'boolean') {
      typingSoundEnabled = patch.typingSoundEnabled;catAudio.setTypingSoundEnabled(typingSoundEnabled);
    }
    if (typeof patch.soundEnabled === 'boolean') {
      catAudio.setEnabled(patch.soundEnabled);boyReactionSound.setEnabled(patch.soundEnabled);
    }
    engine.resize();if (actualMode) canvas.focus();return;
  }
  if (message?.type !== 'boy-preview-demo') return;
  release();engine.onWindowCursor(-1, -1, false);engine.lastMouseMoveAt = -10000;
  if (engine.catBreed === 'test-boy' && ['idle','blink','shy','happy','angry','boop','nose-rub','chin'].includes(message.demo)) {
    // A selected expression demo replaces the previous demo instead of waiting
    // for its petting energy, blush dwell or blink timeout to fade out.
    engine.triggerWakeDemo();engine.petEnergy = 0;engine.chinScratchEnergy = 0;
    engine.boopUntil = 0;engine.curiousUntil = 0;
    engine.dafeiyu.typingHeat = 0;engine.dafeiyu.keyTimes.length = 0;
    engine.dafeiyu.moodTier = 0;engine.dafeiyu.moodChangedAt = performance.now();
    engine.dafeiyu.blinkUntil = 0;
  }
  const actions: Record<string, () => void> = {
    blink: () => { engine.dafeiyu.blinkUntil = performance.now() + 1800; },
    shy: () => { engine.dafeiyu.moodTier = 1;engine.dafeiyu.moodChangedAt = performance.now(); },
    idle: () => { engine.setPeekEdge('none');engine.setPeekPreview('none');engine.triggerWakeDemo();engine.petEnergy = 0;engine.chinScratchEnergy = 0;engine.boopUntil = 0;engine.curiousUntil = 0; },
    'peek-left': () => engine.setPeekEdge('left'), 'peek-right': () => engine.setPeekEdge('right'),
    'peek-none': () => engine.setPeekEdge('none'),
    angry: () => engine.triggerCrossDemo(), sleep: () => engine.triggerSleepDemo(), wake: () => engine.triggerWakeDemo(),
    'nose-rub': () => engine.triggerCrossDemo(),
    curious: () => engine.triggerCuriousDemo(), boop: () => engine.triggerBoopDemo(), chin: () => engine.triggerChinScratchDemo(),
    knead: () => engine.triggerKneadDemo(), lift: () => engine.triggerScruffDemo(), happy: () => engine.triggerHappyDemo(),
    privacy: () => { privacy = !privacy;engine.setPrivacyMode(privacy); },
    headphones: () => { headphones = !headphones;headphoneMode=headphones?'on':'off';syncHeadphones(); },
  };
  actions[message.demo]?.();
  if (message.demo !== 'privacy' && message.demo !== 'headphones') {
    actualMode = false;report({ type: 'boy-preview-mode', live: false });
  }
  canvas.focus();syncTouchCursor();
});
window.addEventListener('resize', () => engine.resize());
if ((engine.catBreed === 'outline-boy' || engine.catBreed === 'test-boy')) enableActualOperation();
engine.start();
// Hit-test only: following breathing/leaning must never synthesize pet strokes.
const touchTicker = setInterval(syncTouchCursor, 80);
window.addEventListener('pagehide', () => clearInterval(touchTicker), { once: true });
setInterval(() => report({ type: 'boy-preview-state', text: `${boySkinName(engine.catBreed)}：${engine.getStateSummary().mood}${!hasBoyTools(engine.catBreed) ? '' : ` · 今日 ${dailyTypingCounter.getToday().toLocaleString()} 次`}` }), 400);
if (import.meta.env.DEV) void (async () => {
  const canvas = document.querySelector<HTMLCanvasElement>('#scratch')!;
  const outline = await runBoyMotionChecks(canvas, 'outline-boy');
  const testBoy = await runBoyMotionChecks(canvas, 'test-boy');
  const fixes=runTestingFixChecks();
  const fixedViewport = await runFixedViewportChecks(canvas);
  const upstream = runUpstreamCompatibilityChecks(canvas);
  const inputs = await runBoyInputParityChecks(canvas);
  const counter = runDailyTypingCounterChecks();
  const clock = await runBoyClockChecks(canvas);
  const timer = runCountdownTimerChecks();
  const water = runWaterReminderChecks(),waterPlacement=await runWaterReminderPlacementChecks(canvas);
  return { passed: fixedViewport.passed && upstream.passed && outline.passed && testBoy.passed && fixes.passed && inputs.passed && counter.passed && clock.passed && timer.passed && water.passed && waterPlacement.passed,
    text: `线条少年：${outline.text}\nNing：${testBoy.text}\n${inputs.text}\n${counter.text}\n${clock.text}\n${timer.text}\n${water.text}\n${waterPlacement.text}\n${fixes.text}\n${upstream.text}\n${fixedViewport.text}` };
})().then(result => report({ type: 'boy-preview-checks', ...result })).catch(error => report({ type: 'boy-preview-checks', passed: false, text: String(error) }));

// Visual hover-fade simulation. Native click-through is verified by the desktop hit-test policy.
let previewPointer={x:-1,y:-1,shift:false,buttons:0};
function updateHoverPreview(){
  const r=canvas.getBoundingClientRect();
  const inside=previewPointer.x>=r.left&&previewPointer.x<=r.right&&previewPointer.y>=r.top&&previewPointer.y<=r.bottom;
  const at=document.elementFromPoint(previewPointer.x,previewPointer.y);
  const tool=Boolean(at?.closest('#clock-widget,#water-widget,#clock-reminder,.water-actions'));
  document.body.classList.toggle('hover-faded',hoverFadeActive(deviceSettings.hoverFadeMode,inside,Boolean(deviceSettings.clickThroughLocked),previewPointer.shift,previewPointer.buttons!==0||tool||Boolean(engine.isDragging)));
}
window.addEventListener('pointermove',e=>{previewPointer={x:e.clientX,y:e.clientY,shift:e.shiftKey,buttons:e.buttons};updateHoverPreview();},{capture:true});
window.addEventListener('keydown',e=>{previewPointer.shift=e.shiftKey;updateHoverPreview();},{capture:true});
window.addEventListener('keyup',e=>{previewPointer.shift=e.shiftKey;updateHoverPreview();},{capture:true});
window.addEventListener('blur',()=>{previewPointer.shift=false;previewPointer.buttons=0;updateHoverPreview();});
window.addEventListener('pointerleave',()=>{previewPointer.x=-1;previewPointer.y=-1;updateHoverPreview();});
