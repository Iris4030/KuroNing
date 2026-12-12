import { KuroCatEngine } from '../../src/catEngine.ts';
import { catAudio } from '../../src/audio.ts';
import { boyReactionSound } from '../../src/boyReactionSound.ts';
import { WATER_CUP_ARTWORK } from '../../src/waterCupArtwork.ts';
import { SUNFLOWER_PHASES } from '../../src/sunflowerClock.ts';
import { positionWaterBesideSunflower, spaceForWaterBesideSunflower } from '../../src/waterReminderLayout.ts';
import { positionClockReminder } from '../../src/clockReminderLayout.ts';
import { setPreviewLocale, translatePreview } from './previewLocale.js?v=6';
import { keyboardEventToVk } from '../../website/src/webKeyMap.ts';
import { resolveKeyByVk } from '../../src/keyboardLayout.ts';
import '../../website/src/countdownClock.css';
import '../../src/waterReminderWidget.css';

const $ = id => document.getElementById(id);
const frame = $('stage');
const viewport = $('stage-scroll');
const canvas = $('pet-canvas');
const visuals = $('visuals');
const flower = $('sunflower-widget');
const flowerImage = flower.querySelector('img');
const clock = $('clock-widget');
const digits = $('clock-digits');
const clockReminder = $('clock-reminder');
const cup = $('water-widget');
const actions = $('water-actions');
const readout = $('readout');
const search = new URLSearchParams(location.search);
const integrated = search.has('live');
const platform = search.get('platform') === 'windows' ? 'windows' : 'macos';
const settingsFrame = $('live-settings');
const baseFrameSize = { width: 640, height: 540, dpr: 2 };
let zoom = 1;
let engine;
const heldKeys = new Set();
const demoTimers = new Set();
let heldMouseButton = false;
let lastFrame = 0;
let visualShift = { x: 0, y: 0 };
let liveSettings;
let count = 0;
let shiftHeld = false;
let mousePressed = false;

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const round = value => Math.round(value * 10) / 10;
const currentPeek = () => document.querySelector('input[name="peek"]:checked').value;
const frameSize = () => ({
  width: Math.round(baseFrameSize.width * Math.max(1, zoom)),
  height: Math.round(baseFrameSize.height * Math.max(1, zoom)),
});

function sendAction(action, value) {
  settingsFrame.contentWindow?.postMessage({ type: 'ning-preview-action', action, value }, location.origin);
}

function canOperate() {
  return !integrated || (liveSettings?.visible !== false && (!liveSettings?.clickthrough || shiftHeld));
}

function updateInteractivity() {
  viewport.classList.toggle('is-locked', !canOperate());
}

function setSettingsOpen(open) {
  $('settings-pane').hidden = !open;
  $('settings-toggle').setAttribute('aria-expanded', String(open));
  $('settings-toggle').textContent = open ? '收起设置' : '打开设置';
  if (engine) positionViewport();
}

function applyLiveSettings(next) {
  const previous = liveSettings;
  liveSettings = next;
  if (!previous || previous.language !== next.language) setPreviewLocale(next.language);
  if (!previous || ['keyboard', 'orientation', 'color'].some(key => next[key] !== previous[key])) {
    $('layout').value = next.keyboard;
    refreshLayout();
  }
  if (!previous || next.scale !== previous.scale) {
    $('scale').value = next.scale;
    $('scale').dispatchEvent(new Event('input'));
  }
  if (!previous || next.opacity !== previous.opacity) {
    $('opacity').value = next.opacity;
    $('opacity').dispatchEvent(new Event('input'));
  }
  if (!previous || next.pointer !== previous.pointer) engine.setTrackpad(next.pointer === 'trackpad');
  if (!previous || next.tablet !== previous.tablet) engine.setTabletActive(next.tablet === 'on');
  if (!previous || next.headphones !== previous.headphones) engine.setHeadphones(next.headphones === 'on');
  if (!previous || next.typingSound !== previous.typingSound) {
    catAudio.setEnabled(next.typingSound);
    catAudio.setTypingSoundEnabled(next.typingSound);
  }
  if (!previous || next.reactionSound !== previous.reactionSound) boyReactionSound.setEnabled(next.reactionSound);
  if (!previous || next.fps !== previous.fps) engine.setFpsCap(Number(next.fps));
  if (!previous || next.privacy !== previous.privacy) engine.setPrivacyMode(privacyActive());
  engine.showKeyBubbles = next.bubbles;
  visuals.hidden = !next.visible;
  $('scene-hidden').hidden = next.visible;
  $('dog-visible').checked = next.dog;
  $('sunflower-visible').checked = next.sunflower;
  $('clock-visible').checked = next.timerMode === 'shown' || Boolean(next.timerReminder);
  $('clock-icon').textContent = next.timerReminder ? '✓' : ['running', 'test'].includes(next.timerPhase) ? 'Ⅱ' : '▶';
  $('clock-face').disabled = next.timerPhase === 'test';
  digits.textContent = next.time;
  clock.dataset.phase = next.timerReminder ? 'finished' : next.timerPhase;
  clockReminder.hidden = !next.timerReminder;
  clockReminder.innerHTML = next.timerReminder === 'test'
    ? '时间到啦！<br>点击闹钟收起提醒'
    : '时间到啦，休息一下吧！<br>点击闹钟收起提醒';
  $('cup-view').value = next.waterMode === 'off' ? 'hidden'
    : next.waterPhase === 'due' ? 'full'
    : (next.waterPhase === 'drank' || (currentPeek() === 'none' && next.waterMode === 'always')) ? 'empty' : 'hidden';
  updateInteractivity();
  renderScene();
  translatePreview();
}

function place(element, x, y, width, height, frameRect) {
  Object.assign(element.style, {
    left: `${x - frameRect.left}px`, top: `${y - frameRect.top}px`,
    width: `${width}px`, height: `${height}px`,
  });
}

function placeVisuals() {
  const anchor = engine.getBoyClockAnchor();
  if (!anchor) return;
  const frameRect = frame.getBoundingClientRect();
  // The whole pet and its widgets move together during the drag preview.
  // Measure both anchors and frame in that shifted coordinate space.
  const box = { left: frameRect.left + visualShift.x, top: frameRect.top + visualShift.y,
    right: frameRect.right + visualShift.x, bottom: frameRect.bottom + visualShift.y };
  const key = anchor.keyboardBounds;
  const body = anchor.obstacles?.[2];
  const mode = currentPeek();
  const s = anchor.scale;
  const pad = 8 * s;
  const countLabel = $('scene-count');
  countLabel.hidden = !liveSettings?.count || mode !== 'none' || privacyActive();
  if (!countLabel.hidden) {
    countLabel.style.left = `${(key.left + key.right) / 2 - box.left}px`;
    countLabel.style.top = `${key.bottom - box.top + 9 * s}px`;
    countLabel.style.fontSize = `${11 * s}px`;
  }

  // The timer follows the actual visible keyboard bounds, never a saved screen x.
  const clockSize = 56 * s;
  const digitSize = 15 * s;
  const cupWidth = 52 * s;
  const cupHeight = cupWidth * 616 / 680;
  let clockX, clockY;
  if (mode === 'none') {
    clockX = key.right;
    clockY = (key.top + key.bottom - clockSize) / 2;
    if (clockX + clockSize > box.right - pad) {
      clockX = box.right - pad - clockSize;
      clockY = key.top - clockSize - 8 * s;
    }
  } else {
    // Side peeks keep the timer on the matching stage edge. The cup stays
    // immediately to its inside, while both sit below the body.
    clockX = mode === 'left' ? box.left + pad : box.right - pad - clockSize;
    clockY = body.bottom + 3 * s;
  }
  clockX = clamp(clockX, box.left + pad, box.right - pad - clockSize);
  clockY = clamp(clockY, box.top + pad, box.bottom - pad - clockSize);
  clock.hidden = !$('clock-visible').checked;
  place(clock, clockX, clockY, clockSize, clockSize, box);
  if (!clockReminder.hidden) {
    const reminderWidth = Math.min(155 * Math.min(s, 1.5), box.right - box.left - 16);
    clockReminder.style.width = `${reminderWidth}px`;
    clockReminder.style.maxHeight = `${box.bottom - box.top - 16}px`;
    const reminderHeight = clockReminder.getBoundingClientRect().height;
    const position = mode === 'none'
      ? { x: clamp(clockX + clockSize - reminderWidth, box.left + pad, box.right - pad - reminderWidth),
          y: clamp(clockY - reminderHeight - 8 * s, box.top + pad, box.bottom - pad - reminderHeight) }
      : positionClockReminder(box, {
          left: clockX, top: clockY, right: clockX + clockSize, bottom: clockY + clockSize,
        }, reminderWidth, reminderHeight, mode, anchor.obstacles ?? []);
    clockReminder.style.left = `${position.x - clockX}px`;
    clockReminder.style.top = `${position.y - clockY}px`;
    clockReminder.style.right = 'auto';
    clockReminder.style.bottom = 'auto';
  }
  const clockZoom = clockSize / 46;
  clock.style.setProperty('--clock-size', `${clockSize}px`);
  clock.style.setProperty('--clock-zoom', String(clockZoom));
  digits.style.fontSize = `${digitSize / clockZoom}px`;

  // The original PNG is cropped by its alpha bounds; only the visual layer
  // moves behind the real Ning canvas. The source file is never edited.
  const phase = SUNFLOWER_PHASES.find(item => item.id === $('flower-phase').value) ?? SUNFLOWER_PHASES[0];
  const [left, top, right, bottom] = phase.bounds;
  const flowerHeight = 112 * s;
  const flowerWidth = flowerHeight * (right - left) / (bottom - top);
  const waterSpace = spaceForWaterBesideSunflower(s);
  const flowerY = clamp(key.top - flowerHeight + 16 * s,
    box.top + pad + Math.max(0, waterSpace.aboveBottom - flowerHeight), box.bottom - pad - flowerHeight);
  const preferredX = body.right + 20 * s;
  const flowerX = clamp(preferredX, box.left + pad,
    Math.min(box.right - pad - flowerWidth - waterSpace.right, clockX - flowerWidth - 7 * s));
  flower.hidden = mode !== 'none' || !$('sunflower-visible').checked;
  if (!flower.hidden) {
    place(flower, flowerX, flowerY, flowerWidth, flowerHeight, box);
    const factor = flowerHeight / (bottom - top);
    Object.assign(flowerImage.style, {
      left: `${-left * factor}px`, top: `${-top * factor}px`,
      width: `${1080 * factor}px`, height: `${1080 * factor}px`,
    });
    if (flowerImage.src !== new URL(phase.src, location.href).href) flowerImage.src = phase.src;
  }

  const cupMode = $('cup-view').value;
  cup.hidden = cupMode === 'hidden';
  actions.hidden = cupMode !== 'full';
  cup.dataset.cup = cupMode === 'empty' ? 'empty' : 'full';
  if (!cup.hidden) {
    const normalCup = mode === 'none'
      ? positionWaterBesideSunflower({ right: flowerX + flowerWidth, bottom: flowerY + flowerHeight }, s)
      : null;
    const cupX = normalCup?.x ?? clamp(
      mode === 'left' ? clockX + clockSize + 12 * s : clockX - cupWidth - 12 * s, box.left + pad, box.right - pad - cupWidth);
    const cupY = normalCup?.y ?? clamp(clockY + (clockSize - cupHeight) / 2, box.top + pad, box.bottom - pad - cupHeight);
    place(cup, cupX, cupY, cupWidth, cupHeight, box);
    if (!actions.hidden) {
      const actionsWidth = 52 * s, actionsHeight = 50 * s;
      const actionsX = normalCup?.actionsX ?? (mode === 'left' ? cupWidth + 5 * s : -actionsWidth - 5 * s);
      const actionsY = normalCup?.actionsY ?? (cupHeight - actionsHeight) / 2;
      const absoluteX = clamp(cupX + actionsX, box.left + pad, box.right - pad - actionsWidth);
      const absoluteY = clamp(cupY + actionsY, box.top + pad, box.bottom - pad - actionsHeight);
      place(actions, absoluteX, absoluteY, actionsWidth, actionsHeight, box);
      actions.style.gap = `${2 * s}px`;
      actions.querySelectorAll('button').forEach(button => {
        button.style.fontSize = `${12 * s}px`;
        button.style.borderRadius = `${6 * s}px`;
      });
    }
  }

  const keyboardWidth = round(key.right - key.left);
  const flowerText = flower.hidden ? '探头时隐藏' : `${round(flowerWidth)} × ${round(flowerHeight)} px`;
  readout.textContent = `键盘可见宽 ${keyboardWidth} px · 计时器 ${round(clockSize)} px（数字 ${round(digitSize)} px）` +
    ` · 水杯 ${round(cupWidth)} × ${round(cupHeight)} px · 宁小葵 ${flowerText} · 小狗保留原图大小`;
}

function renderScene(settle = false) {
  if (!engine) return;
  if (settle) {
    let now = performance.now();
    for (let i = 0; i < 115; i++) {
      now += 1000 / 60;
      engine.update(1 / 60, now);
    }
  }
  const now = performance.now();
  engine.render({ context: engine.ctx, width: canvas.width, height: canvas.height,
    viewport: engine.getViewportTransform(), now, background: '',
    layers: { companion: $('dog-visible').checked, hud: integrated } });
  placeVisuals();
}

function positionViewport() {
  const maxX = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
  const maxY = Math.max(0, viewport.scrollHeight - viewport.clientHeight);
  const mode = currentPeek();
  let normalX = maxX * 0.7;
  if (integrated && maxX > 0) {
    const anchor = engine.getBoyClockAnchor();
    if (anchor) {
      const left = Math.min(anchor.mouse?.left ?? Infinity, anchor.keyboardBounds.left);
      const right = Math.max(anchor.keyboardBounds.right, clock.hidden ? -Infinity : clock.getBoundingClientRect().right,
        cup.hidden ? -Infinity : cup.getBoundingClientRect().right);
      normalX = (left + right) / 2 - frame.getBoundingClientRect().left - viewport.clientWidth / 2;
    }
  }
  viewport.scrollLeft = mode === 'left' ? 0 : mode === 'right' ? maxX : clamp(normalX, 0, maxX);
  viewport.scrollTop = maxY * (mode === 'none' ? 0.425 : 0.62);
}

function setVisualShift(x, y) {
  visualShift = { x: clamp(x, -110, 110), y: clamp(y, -75, 75) };
  visuals.style.transform = `translate3d(${visualShift.x}px, ${visualShift.y}px, 0)`;
}

function resetVisualPosition() {
  setVisualShift(0, 0);
  $('play-status').textContent = '人物已回到预览中心。按住身体或头部拖动可测试晃动。';
}

function refreshLayout() {
  if (!engine) return;
  stopDemo();
  releaseKeys();
  setVisualShift(0, 0);
  const layout = $('layout').value;
  const orientation = liveSettings?.orientation === 'ning' ? 'cat' : 'viewer';
  engine.setKeyboardConfig(layout, orientation, layout !== 'macbook' || liveSettings?.color !== 'black');
  engine.resize();
  engine.dafeiyu.resetHands();
  renderScene(true);
  positionViewport();
}

function releaseKeys() {
  for (const vk of heldKeys) releaseKey(vk);
  heldKeys.clear();
  if (heldMouseButton) engine.onMouseUp('left');
  heldMouseButton = false;
  if (mousePressed) {
    engine.onMouseUp('left');
    catAudio.playMouseUp('left');
    mousePressed = false;
  }
}

function stopDemo() {
  for (const timer of demoTimers) clearTimeout(timer);
  demoTimers.clear();
}

function scheduleDemo(delay, action) {
  const timer = window.setTimeout(() => {
    demoTimers.delete(timer);
    action();
  }, delay);
  demoTimers.add(timer);
}

function pressKey(vk, repeat = false) {
  if (!resolveKeyByVk(vk, $('layout').value)) return false;
  const alreadyHeld = heldKeys.has(vk);
  heldKeys.add(vk);
  engine.onKeyDown(vk, alreadyHeld && repeat);
  if (!alreadyHeld && integrated) {
    if (!privacyActive()) catAudio.playKeyDown(vk);
    if (!privacyActive()) $('scene-count').textContent = `今日已敲 ${(++count).toLocaleString()} 字`;
  }
  return true;
}

function releaseKey(vk) {
  if (!heldKeys.delete(vk)) return;
  engine.onKeyUp(vk);
  if (integrated && !privacyActive()) catAudio.playKeyUp(vk);
}

function privacyActive() {
  return Boolean(liveSettings?.privacy && $('privacy-test').checked);
}

function setupLiveControls() {
  document.body.classList.add('integrated');
  $('settings-toggle').hidden = false;
  $('privacy-test-row').hidden = false;
  $('preview-note').textContent = '150% 可拖动画布空白查看。系统权限、真实 Dock 及窗口置顶需在安装版验证。';
  setSettingsOpen(true);
  const permissionPreview = search.get('permission') === 'missing' && platform === 'macos'
    ? `&permission=missing${search.get('permissionDialog') === '1' ? '&permissionDialog=1' : ''}` : '';
  settingsFrame.src = `../ning-settings-ui-preview/?v=19&embed&platform=${platform}${permissionPreview}`;
  settingsFrame.addEventListener('load', () => sendAction('sync'));
  window.addEventListener('message', event => {
    if (event.origin !== location.origin || event.source !== settingsFrame.contentWindow) return;
    const { type, state } = event.data ?? {};
    if (type === 'ning-preview-settings' && state) applyLiveSettings(state);
    if (type === 'ning-preview-reset') resetVisualPosition();
  });
  $('settings-toggle').onclick = () => setSettingsOpen($('settings-pane').hidden);
  $('show-ning').onclick = () => sendAction('show');
  $('clock-face').tabIndex = 0;
  $('clock-face').onclick = () => { if (canOperate()) sendAction('timer-toggle'); };
  actions.querySelectorAll('button').forEach((button, index) => {
    button.tabIndex = 0;
    button.onclick = () => { if (canOperate()) sendAction(index === 0 ? 'water-drank' : 'water-later'); };
  });
  $('privacy-test').onchange = () => {
    engine.setPrivacyMode(privacyActive());
    renderScene();
  };
  viewport.addEventListener('contextmenu', event => {
    event.preventDefault();
    if (canOperate()) setSettingsOpen(true);
  });
  window.addEventListener('keydown', event => {
    if (event.key === 'Shift') { shiftHeld = true; updateInteractivity(); return; }
    if (!liveSettings || event.repeat || event.isComposing) return;
    const modifiers = [];
    if (event.metaKey) modifiers.push(platform === 'macos' ? 'Command' : 'Win');
    if (event.ctrlKey) modifiers.push(platform === 'macos' ? 'Control' : 'Ctrl');
    if (event.altKey) modifiers.push(platform === 'macos' ? 'Option' : 'Alt');
    if (event.shiftKey) modifiers.push('Shift');
    const key = event.code.match(/^(?:Key|Digit)(\w)$/)?.[1] || (event.key === ' ' ? '空格' : event.key.toUpperCase());
    const shortcut = [...modifiers, key].join('＋');
    if (shortcut !== liveSettings.shortcut && (platform !== 'macos' || shortcut !== liveSettings.modeShortcut)) return;
    event.preventDefault();
    sendAction('shortcut', shortcut);
  });
  window.addEventListener('keyup', event => {
    if (event.key === 'Shift') { shiftHeld = false; updateInteractivity(); }
  });
  window.addEventListener('blur', () => { shiftHeld = false; updateInteractivity(); });
}

function moveMouse(x, y) {
  engine.onGlobalMouseMove(x, y);
  engine.onWindowCursor(x, y, false);
}

function showExpression(name) {
  stopDemo();
  releaseKeys();
  engine.onWindowCursor(-1, -1, false);
  engine.lastMouseMoveAt = -10000;
  // Match the existing desktop preview: each selection starts with a clear
  // expression state so the previous blush or reaction cannot mask it.
  if (['idle', 'blink', 'shy', 'happy', 'angry', 'boop', 'chin'].includes(name)) {
    engine.triggerWakeDemo();
    engine.petEnergy = 0;
    engine.chinScratchEnergy = 0;
    engine.boopUntil = 0;
    engine.curiousUntil = 0;
    engine.dafeiyu.typingHeat = 0;
    engine.dafeiyu.keyTimes.length = 0;
    engine.dafeiyu.moodTier = 0;
    engine.dafeiyu.moodChangedAt = performance.now();
    engine.dafeiyu.blinkUntil = 0;
  }
  const actions = {
    idle: () => engine.triggerWakeDemo(),
    blink: () => { engine.dafeiyu.blinkUntil = performance.now() + 1800; },
    shy: () => { engine.dafeiyu.moodTier = 1; engine.dafeiyu.moodChangedAt = performance.now(); },
    happy: () => engine.triggerHappyDemo(),
    angry: () => engine.triggerCrossDemo(),
    boop: () => engine.triggerBoopDemo(),
    chin: () => engine.triggerChinScratchDemo(),
    sleep: () => engine.triggerSleepDemo(),
    wake: () => engine.triggerWakeDemo(),
  };
  actions[name]?.();
  $('play-status').textContent = `已触发「${document.querySelector(`[data-expression="${name}"]`)?.textContent ?? name}」。`;
}

function playTypingDemo() {
  stopDemo();
  releaseKeys();
  engine.triggerWakeDemo();
  const keys = [0x41, 0x53, 0x44, 0x46, 0x4a, 0x4b, 0x4c, 0x0d,
    ...($('layout').value === '108' || $('layout').value === '98' ? [0x67, 0x61] : [])];
  keys.forEach((vk, index) => {
    scheduleDemo(index * 210, () => pressKey(vk));
    scheduleDemo(index * 210 + 115, () => releaseKey(vk));
  });
  $('play-status').textContent = '正在演示左右手打字、按键变色、手臂抬起与回位。';
}

function playMouseDemo() {
  stopDemo();
  releaseKeys();
  engine.triggerWakeDemo();
  [[0.18, 0.54], [0.4, 0.46], [0.77, 0.52], [0.82, 0.68]].forEach(([x, y], index) =>
    scheduleDemo(index * 340, () => moveMouse(x, y)));
  scheduleDemo(1150, () => { heldMouseButton = true; engine.onMouseDown('left'); });
  scheduleDemo(1390, () => { heldMouseButton = false; engine.onMouseUp('left'); });
  $('play-status').textContent = '正在演示鼠标跟随、伸手和点击。';
}

function animate(now) {
  const interval = liveSettings?.fps === '30' ? 1000 / 30 : 1000 / 60;
  if (lastFrame && now - lastFrame < interval - 1.25) {
    requestAnimationFrame(animate);
    return;
  }
  const dt = lastFrame ? clamp((now - lastFrame) / 1000, 0, 0.05) : 1 / 60;
  lastFrame = now;
  try {
    engine.update(dt, now);
    if (!visuals.hidden) engine.render({ context: engine.ctx, width: canvas.width, height: canvas.height,
      viewport: engine.getViewportTransform(), now, background: '',
      layers: { companion: $('dog-visible').checked, hud: integrated } });
  } catch (error) {
    $('play-status').textContent = `互动预览绘制失败：${error instanceof Error ? error.message : String(error)}`;
    console.error(error);
  }
  requestAnimationFrame(animate);
}

try {
  catAudio.setEnabled(false);
  catAudio.setTypingSoundEnabled(false);
  $('water-cup').innerHTML = WATER_CUP_ARTWORK;
  engine = new KuroCatEngine(canvas, { embedded: true });
  engine.setCatAppearance('test-boy');
  engine.useApprovedNingPresentation();
  engine.dafeiyu.showDailyCount = false;
  if (integrated) engine.onBoyReaction = reaction => boyReactionSound.play(reaction);
  engine.showKeyBubbles = false;
  engine.resize = () => {
    const size = frameSize();
    frame.style.width = `${size.width}px`;
    frame.style.height = `${size.height}px`;
    canvas.style.width = `${size.width}px`;
    canvas.style.height = `${size.height}px`;
    canvas.width = size.width * baseFrameSize.dpr;
    canvas.height = size.height * baseFrameSize.dpr;
  };
  engine.getViewportTransform = () => {
    const { w, h } = engine.getLogicalSize();
    const scale = baseFrameSize.dpr * zoom;
    return { offsetX: (canvas.width - w * scale) / 2,
      offsetY: (canvas.height - h * scale) * 0.52, uniformScale: scale };
  };
  engine.resize();
  await engine.dafeiyu.preloadSprites();
  refreshLayout();
  $('layout').addEventListener('change', refreshLayout);
  document.querySelectorAll('input[name="peek"]').forEach(radio => radio.addEventListener('change', () => {
    setVisualShift(0, 0);
    engine.setPeekEdge(currentPeek());
    if (liveSettings) applyLiveSettings(liveSettings);
    renderScene(true);
    positionViewport();
  }));
  $('scale').addEventListener('input', event => {
    setVisualShift(0, 0);
    zoom = Number(event.target.value) / 100;
    $('scale-value').value = event.target.value + '%';
    engine.setRenderScale(zoom);
    engine.resize();
    renderScene(!integrated);
    positionViewport();
  });
  $('opacity').addEventListener('input', event => {
    visuals.style.opacity = String(Number(event.target.value) / 100);
    $('opacity-value').value = event.target.value + '%';
  });
  for (const id of ['dog-visible','sunflower-visible','clock-visible','cup-view','flower-phase']) {
    $(id).addEventListener('change', () => renderScene());
  }
  $('play-area').addEventListener('keydown', event => {
    if (event.isComposing || event.metaKey || event.ctrlKey || event.key === 'Tab' || event.key === 'Escape') return;
    const vk = keyboardEventToVk(event);
    if (vk === null) return;
    if (integrated) catAudio.unlockTypingAudio();
    stopDemo();
    if (pressKey(vk, event.repeat)) {
      event.preventDefault();
      $('play-status').textContent = '正在试打字；可观察键帽下压、双手动作和表情。';
    }
  });
  $('play-area').addEventListener('keyup', event => {
    const vk = keyboardEventToVk(event);
    if (vk !== null && heldKeys.has(vk)) { releaseKey(vk); event.preventDefault(); }
  });
  $('play-area').addEventListener('blur', releaseKeys);
  $('demo-typing').addEventListener('click', playTypingDemo);
  $('demo-mouse').addEventListener('click', playMouseDemo);
  $('reset-position').addEventListener('click', resetVisualPosition);
  document.querySelectorAll('[data-expression]').forEach(button =>
    button.addEventListener('click', () => showExpression(button.dataset.expression)));
  window.addEventListener('blur', () => {
    stopDemo(); releaseKeys();
    if (drag?.mode === 'character') engine.setDragging(false);
    drag = null;
    viewport.classList.remove('dragging', 'character-dragging');
  });
  let drag = null;
  viewport.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !canOperate() || event.target.closest('#clock-face, #water-actions')) return;
    if (integrated) {
      catAudio.unlockTypingAudio();
      boyReactionSound.unlock();
      const mouse = engine.getBoyClockAnchor()?.mouse;
      if (mouse && event.clientX >= mouse.left && event.clientX <= mouse.right &&
          event.clientY >= mouse.top && event.clientY <= mouse.bottom && currentPeek() === 'none') {
        mousePressed = true;
        engine.onMouseDown('left');
        catAudio.playMouseDown('left');
        viewport.setPointerCapture(event.pointerId);
        return;
      }
    }
    drag = { x: event.clientX, y: event.clientY, left: viewport.scrollLeft, top: viewport.scrollTop,
      lastX: event.clientX, originX: visualShift.x, originY: visualShift.y,
      mode: 'pending', zone: engine.hitTestCatZoneAtClientPoint(event.clientX, event.clientY) };
    viewport.setPointerCapture(event.pointerId);
  });
  viewport.addEventListener('pointermove', event => {
    if (!canOperate() && !drag) return;
    if (drag?.mode === 'pending' && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 4) {
      drag.mode = drag.zone ? 'character' : zoom > 1 ? 'pan' : 'none';
      if (drag.mode === 'character') {
        engine.onWindowCursor(-1, -1, false);
        engine.setDragging(true);
        viewport.classList.add('character-dragging');
        $('play-status').textContent = '正在拖动人物：观察身体摇晃，松手后会回弹。';
      } else if (drag.mode === 'pan') viewport.classList.add('dragging');
    }
    if (drag?.mode === 'character') {
      engine.updateDragVelocity((event.clientX - drag.lastX) / 60);
      setVisualShift(drag.originX + event.clientX - drag.x, drag.originY + event.clientY - drag.y);
      drag.lastX = event.clientX;
      return;
    }
    if (drag?.mode === 'pan') {
      viewport.scrollLeft = drag.left + drag.x - event.clientX;
      viewport.scrollTop = drag.top + drag.y - event.clientY;
      return;
    }
    const pt = engine.clientToLogical(event.clientX, event.clientY);
    if (pt) {
      const { w, h } = engine.getLogicalSize();
      const zone = engine.hitTestCatZoneLogical(pt.x, pt.y);
      engine.onWindowCursor(pt.x / w, pt.y / h, zone !== null);
      if (mousePressed || (integrated && zone === null)) engine.onGlobalMouseMove(clamp(pt.x / w, 0, 1), clamp(pt.y / h, 0, 1));
      viewport.classList.toggle('pettable', zone === 'head' || zone === 'chin' || zone === 'nose');
      if (engine.petEnergy > 0.3) $('play-status').textContent = '已触发摸头开心：可继续在头部来回轻划。';
    }
  });
  viewport.addEventListener('pointerup', event => {
    if (mousePressed) {
      engine.onMouseUp('left');
      catAudio.playMouseUp('left');
      mousePressed = false;
    }
    if (drag?.mode === 'character') {
      engine.setDragging(false);
      $('play-status').textContent = '已松手：观察落地回弹。点击「重置拖动位置」可再试。';
    } else if (drag?.mode === 'pending' && drag.zone) {
      const zone = engine.onCatTapAtClientPoint(event.clientX, event.clientY, drag.zone);
      $('play-status').textContent = zone === 'nose' ? '轻点鼻子：对眼。' : zone === 'chin' ? '已轻点下巴；来回轻划可以抚摸。' : '已轻点人物。';
    }
    drag = null;
    viewport.classList.remove('dragging', 'character-dragging');
  });
  viewport.addEventListener('pointercancel', () => {
    releaseKeys();
    if (drag?.mode === 'character') engine.setDragging(false);
    drag = null;
    viewport.classList.remove('dragging', 'character-dragging');
  });
  viewport.addEventListener('pointerleave', () => {
    viewport.classList.remove('pettable');
    engine.onWindowCursor(-1, -1, false);
  });
  window.addEventListener('resize', () => renderScene());
  if (integrated) setupLiveControls();
  let translationPending = false;
  new MutationObserver(() => {
    if (translationPending) return;
    translationPending = true;
    queueMicrotask(() => { translationPending = false; translatePreview(); });
  }).observe(document.body, { childList: true, characterData: true, subtree: true });
  requestAnimationFrame(animate);
  window.__ningWidgetVisual = { engine, renderScene, placeVisuals, showExpression, playTypingDemo, resetVisualPosition };
} catch (error) {
  readout.textContent = `预览加载失败：${error instanceof Error ? error.message : String(error)}`;
  console.error(error);
}
