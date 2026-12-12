import { KuroCatEngine as NingEngine } from '../../src/catEngine.ts';
import { keyboardEventToVk } from '../../website/src/webKeyMap.ts';
import { keyboardViewport, resolveKeyByVk } from '../../src/keyboardLayout.ts';

const get = id => document.getElementById(id);
const playArea = get('play-area');
const status = get('play-status');
const result = get('result');
const dpr = 2;
const viewport = keyboardViewport('108');
const panes = [
  { id: 'ning-balanced', trial: true, motion: false, companion: true },
  { id: 'ning-trial', trial: true, motion: true, companion: true },
  { id: 'ning-no-dog', trial: true, motion: true, companion: false },
].map(({ id, trial, motion, companion }) => {
  const canvas = get(id);
  const engine = new NingEngine(canvas, { embedded: true });
  engine.setCatAppearance('test-boy');
  engine.dafeiyu.ningFitPreview = trial;
  engine.dafeiyu.ningTypingMotionPreview = motion;
  engine.showKeyBubbles = false;
  engine.getViewportTransform = () => {
    const size = engine.getLogicalSize();
    return {
      offsetX: (viewport.width - size.w) * dpr / 2,
      offsetY: (viewport.height - size.h) * dpr,
      uniformScale: dpr,
    };
  };
  engine.resize = () => {
    canvas.width = viewport.width * dpr;
    canvas.height = viewport.height * dpr;
  };
  engine.resize();
  const keyboard = document.createElement('canvas');
  const detail = get(id + '-detail');
  return {
    id, canvas, engine, keyboard, detail, companion,
    keyCtx: keyboard.getContext('2d', { willReadFrequently: true }),
    detailCtx: detail.getContext('2d'),
    info: get(id + '-mouse'),
  };
});
document.querySelector('main').style.setProperty('--stage-width', (viewport.width + 2) + 'px');

const heldKeys = new Set();
const heldButtons = new Set();
let lastKey = null;
let lastInput = 0;
let lastFrame = 0;
let frameId = 0;
let frozen = false;
let demo = null;

function drawComparedFrame(now = performance.now()) {
  const sleeves = get('detail-view').value === 'sleeves';
  const cropWidth = sleeves ? 200 : 150;
  for (const { canvas, engine, detail, detailCtx, keyboard, keyCtx, info, companion } of panes) {
    const center = lastKey ? engine.getKeyWorldCenter(lastKey) : null;
    let cropX = Math.max(0, Math.min(engine.getLogicalSize().w - cropWidth, Math.floor(center
      ? center.x - cropWidth / 2
      : engine.kbCenterX - engine.kbWidth * 0.15)));
    let cropY = Math.floor(engine.kbCenterY - detail.height / (2 * dpr));

    engine.render({ context: engine.ctx, width: canvas.width, height: canvas.height,
      viewport: engine.getViewportTransform(), now, background: '', layers: { companion } });
    keyCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    keyCtx.clearRect(0, 0, keyboard.width / dpr, keyboard.height / dpr);
    engine.drawKeyboard(keyCtx);
    detailCtx.clearRect(0, 0, detail.width, detail.height);
    if (sleeves) {
      const body = engine.dafeiyu.computeGeom(now, engine.buildDaFeiYuLayout());
      cropX = Math.floor(body.charCenterX - cropWidth / 2);
      cropY = Math.floor(body.pivotY - 110);
      const { offsetX, offsetY } = engine.getViewportTransform();
      detailCtx.drawImage(canvas, cropX * dpr + offsetX, cropY * dpr + offsetY,
        detail.width, detail.height, 0, 0, detail.width, detail.height);
    } else {
      detailCtx.drawImage(keyboard, cropX * dpr, cropY * dpr, detail.width, detail.height,
        0, 0, detail.width, detail.height);
    }

    const { mouseBaseX, mouseBaseY, mouseOffsetX, mouseOffsetY } = engine;
    const mouse = engine.getMiniMouseCenter?.() ?? {
      x: mouseBaseX + mouseOffsetX, y: mouseBaseY + mouseOffsetY + engine.deskHopY * 1.35,
    };
    const mouseX = mouse.x.toFixed(1);
    const mouseY = mouse.y.toFixed(1);
    const press = lastKey ? engine.keyAnims.get(lastKey.id)?.pressAmount ?? 0 : 0;
    const depth = press * 2 * (engine.keyboardScale ?? 1);
    const measurement = lastKey ? ' · ' + (lastKey.label || '空格') + ' 下压 ' + depth.toFixed(1) + ' px' : '';
    const angle = engine.dafeiyu.bodyTilt;
    const tilt = ' · 身体倾角 ' + (angle * 180 / Math.PI).toFixed(1) + '°';
    const shift = ' · 平移 ' + engine.dafeiyu.bodyShiftX.toFixed(1) + ' px';
    const dimensions = [engine.kbWidth, engine.kbHeight].map(value => +value.toFixed(1)).join(' × ');
    let reach = '';
    if (demo?.mode === 'reach' && heldButtons.size) {
      const registration = engine.dafeiyu.getPinkRegistration(now, engine.buildDaFeiYuLayout());
      const shoulder = registration.armShoulders.left;
      const hand = registration.hands.left;
      reach = ' · 左肩到手掌 ' + Math.round(Math.hypot(hand.x - shoulder.x, hand.y - shoulder.y)) + ' px';
    }
    const label = '键盘 ' + dimensions + ' px · 鼠标 (' + mouseX + ', ' + mouseY + ')' + tilt + shift + measurement + reach;
    if (info.textContent !== label) info.textContent = label;
  }
}

function configureLayout() {
  cancelDemo();
  setFrozen(false);
  releaseAll();
  lastKey = null;
  const layout = get('layout').value;
  const orientation = get('orientation').value;
  const white = layout === 'macbook' && get('finish').value === 'white';
  get('finish-row').hidden = layout !== 'macbook';
  for (const { engine, keyboard } of panes) {
    engine.setKeyboardConfig(layout, orientation, white);
    engine.kbBounce = engine.deskHopY = 0;
    for (const anim of engine.keyAnims.values()) anim.pressAmount = 0;
    const { w, h } = engine.getLogicalSize();
    keyboard.width = w * dpr;
    keyboard.height = h * dpr;
  }
  configureDetails();
  // Settle all panes through real small steps, including the guarded trial.
  const settleAt = performance.now();
  for (let step = 0; step < 60; step++) for (const { engine } of panes) {
    engine.dafeiyu.updateHands(1 / 60, settleAt, engine.buildDaFeiYuLayout());
  }
  drawComparedFrame();
  result.textContent = '三版键盘宽度均为 ' + panes[0].engine.kbWidth + ' px。点击「连续打字 · 远键」观察甩动与回位的区别。';
}

function configureDetails() {
  const sleeves = get('detail-view').value === 'sleeves';
  const cropHeight = sleeves ? 140 : Math.ceil(Math.max(...panes.map(({ engine }) => engine.kbHeight)) + 18);
  for (const { detail } of panes) {
    detail.width = (sleeves ? 200 : 150) * dpr;
    detail.height = cropHeight * dpr;
    detail.style.setProperty('--detail-width', detail.width + 'px');
    detail.setAttribute('aria-label', sleeves ? '衣袖与拉链放大' : '键帽放大');
  }
  for (const label of document.querySelectorAll('.detail-label')) {
    label.textContent = sleeves ? '衣袖与拉链局部' : '键帽局部 · 跟随最近按键';
  }
}

function animate(now) {
  frameId = 0;
  if (frozen) return;
  let freezeAfterFrame = demo && advanceDemo(now);
  const dt = lastFrame ? Math.max(0, Math.min(0.05, (now - lastFrame) / 1000)) : 1 / 60;
  lastFrame = now;
  for (const { engine } of panes) engine.update(dt, now);
  if (demo?.mode === 'rest' && now - demo.startAt >= 900) {
    const positions = panes.flatMap(({ engine }) => {
      const { leftHand, rightHand } = engine.dafeiyu;
      return [leftHand.x, leftHand.y, rightHand.x, rightHand.y];
    });
    const stableHands = demo.previousHands &&
      positions.every((value, i) => Math.abs(value - demo.previousHands[i]) < 0.02);
    const stableBodies = panes.every(({ engine }) => {
      const body = engine.dafeiyu;
      return !body.hasHeldKeys() && Math.abs(body.bodyTilt) < 0.001 &&
        Math.abs(body.bodyTiltVel) < 0.01 && Math.abs(body.bodyShiftX) < 0.05 &&
        Math.abs(body.bodyShiftVel) < 0.1;
    });
    demo.stableFrames = stableHands && stableBodies ? (demo.stableFrames ?? 0) + 1 : 0;
    demo.previousHands = positions;
    freezeAfterFrame = demo.stableFrames >= 6;
  }
  drawComparedFrame(now);
  if (freezeAfterFrame) {
    const mode = demo.mode;
    setFrozen(true);
    status.textContent = mode === 'fast' ? '同步连续打字：外侧键、同手换键，再到数字区；每次短按后留出同样间隔。'
    : mode === 'repeat' ? '同步连续短按 A 键，观察手掌是否每次都急着缩回。'
    : mode === 'reach' ? '已定格在三个角色同时伸向鼠标的画面。'
      : mode === 'return' ? '已定格在松开 F 键约 85 毫秒后。'
      : mode === 'rest' ? '已定格在松键并完全回位后。'
      : '已定格在 F 键按下后约 90 毫秒。';
    return;
  }
  const mouseSettling = panes.some(({ engine }) => now - engine.lastMouseMoveAt < 3300);
  if (demo || heldKeys.size || heldButtons.size || mouseSettling || now - lastInput < 1100) {
    frameId = requestAnimationFrame(animate);
  } else {
    lastFrame = 0;
  }
}

function refreshMotion() {
  lastInput = performance.now();
  if (!frameId && !frozen) frameId = requestAnimationFrame(animate);
}

function setKey(vk, down, repeat = false) {
  if (down) {
    const key = resolveKeyByVk(vk, get('layout').value);
    if (!key) return false;
    lastKey = key;
    const isRepeat = heldKeys.has(vk);
    heldKeys.add(vk);
    for (const { engine } of panes) engine.onKeyDown(vk, isRepeat && repeat);
  } else {
    if (!heldKeys.delete(vk)) return false;
    for (const { engine } of panes) engine.onKeyUp(vk);
  }
  if (!demo) refreshMotion();
  return true;
}

function moveMouse(x, y) {
  for (const { engine } of panes) {
    engine.onGlobalMouseMove(x, y);
    engine.onWindowCursor(x, y, false);
  }
  if (!demo) refreshMotion();
}

function setButton(button, down) {
  if (down) {
    if (heldButtons.has(button)) return;
    heldButtons.add(button);
    for (const { engine } of panes) engine.onMouseDown(button);
  } else {
    if (!heldButtons.delete(button)) return;
    for (const { engine } of panes) engine.onMouseUp(button);
  }
  if (!demo) refreshMotion();
}

function releaseAll() {
  for (const vk of heldKeys) setKey(vk, false);
  for (const button of heldButtons) setButton(button, false);
}

function cancelDemo() {
  if (!demo) return;
  demo = null;
  releaseAll();
}

const keyMoves = [
  { at: 0, action: () => setKey(0x46, true) },
  { at: 300, action: () => setKey(0x46, false) },
  { at: 560, action: () => setKey(0x4a, true) },
  { at: 860, action: () => setKey(0x4a, false) },
  { at: 1220, action: () => { setKey(0x46, true); setKey(0x4a, true); } },
  { at: 1660, action: () => { setKey(0x46, false); setKey(0x4a, false); } },
];
const mouseClicks = [
  { at: 600, action: () => setButton('left', true) },
  { at: 900, action: () => setButton('left', false) },
  { at: 1320, action: () => setButton('right', true) },
  { at: 1590, action: () => setButton('right', false) },
];

function advanceDemo(now) {
  const run = demo;
  if (now < run.startAt) return;
  const elapsed = now - run.startAt;
  while (run.index < run.actions.length && elapsed >= run.actions[run.index].at) {
    run.actions[run.index++].action();
  }
  if (run.mode === 'mouse') {
    const phase = Math.min(1, elapsed / 1800);
    moveMouse(0.5 - 0.44 * Math.sin(phase * Math.PI * 2), 0.5 - 0.27 * Math.sin(phase * Math.PI));
  }
  if (run.mode === 'lift') return elapsed >= 90;
  if (run.mode === 'return') return elapsed >= 385;
  if (run.mode === 'rest') return false;
  if (run.mode === 'reach') return elapsed >= 420;
  if (elapsed < Math.max(2380, (run.actions.at(-1)?.at ?? 0) + 1150)) return false;
  demo = null;
  status.textContent = '演示结束。可重播，也可以开始试玩。';
  return false;
}

function startDemo(mode) {
  cancelDemo();
  setFrozen(false);
  releaseAll();
  lastKey = null;
  for (const { engine } of panes) {
    engine.triggerWakeDemo();
    engine.lastMouseMoveAt = -10000;
  }
  const reach = { at: 0, action: () => { moveMouse(0.2, 0.5); setButton('left', true); } };
  const quickKeys = mode === 'repeat' ? Array(9).fill(0x41)
    : [0x41, 0x44, 0x41, 0x44, 0x4c, 0x4a, 0x4c, 0x4a, 0x69, 0x61, 0x24, 0x0d]
      .filter(vk => resolveKeyByVk(vk, get('layout').value));
  const quickActions = quickKeys.flatMap((vk, i) => [
    { at: i * 175, action: () => setKey(vk, true) },
    { at: i * 175 + 55, action: () => setKey(vk, false) },
  ]);
  const actions = mode === 'fast' || mode === 'repeat' ? quickActions
    : mode === 'reach' ? [reach]
    : mode === 'lift' ? keyMoves.slice(0, 1)
    : mode === 'return' || mode === 'rest' ? keyMoves.slice(0, 2)
    : mode === 'key' ? keyMoves : mouseClicks;
  demo = { mode, startAt: performance.now() + 350, actions, index: 0 };
  status.textContent = mode === 'fast' ? '同步连续打字：外侧键、同手换键，再到数字区；每次短按后留出同样间隔。'
    : mode === 'repeat' ? '同步连续短按 A 键，观察手掌是否每次都急着缩回。'
    : mode === 'reach' ? '准备同步够到鼠标并定格。'
    : mode === 'lift' ? '准备同步按下 F 键并定格。'
    : mode === 'return' ? '准备同步按下并松开 F 键。'
    : mode === 'rest' ? '准备松键，等待手臂完全回位。'
    : mode === 'key' ? '同步打字：F → J → F 与 J 同时按下。'
    : '同步鼠标：横向移动，再依次点击左键和右键。';
  refreshMotion();
}

function setFrozen(next) {
  if (frozen === next) return;
  frozen = next;
  const button = get('freeze');
  button.setAttribute('aria-pressed', String(next));
  button.textContent = next ? '恢复试玩' : '定格画面';
  if (next) {
    cancelDemo();
    releaseAll();
    cancelAnimationFrame(frameId);
    frameId = 0;
    lastFrame = 0;
    status.textContent = '画面已定格。';
  } else {
    status.textContent = '在任一画面移鼠标，或点击「开始试玩」后打字。';
    refreshMotion();
  }
}

function localPointer(event, canvas, engine) {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const unit = value => Math.max(0, Math.min(1, value));
  const { offsetX, offsetY, uniformScale } = engine.getViewportTransform();
  const { w, h } = engine.getLogicalSize();
  moveMouse(
    unit(((event.clientX - rect.left) / rect.width * canvas.width - offsetX) / (w * uniformScale)),
    unit(((event.clientY - rect.top) / rect.height * canvas.height - offsetY) / (h * uniformScale)),
  );
}

try {
  await Promise.all(panes.map(pane => pane.engine.dafeiyu.preloadSprites()));
  configureLayout();
  for (const id of ['layout', 'orientation', 'finish']) get(id).addEventListener('change', configureLayout);
  get('detail-view').addEventListener('change', () => {
    configureDetails();
    drawComparedFrame();
  });
  get('actual-size').addEventListener('change', event =>
    document.querySelector('main').classList.toggle('actual-size', event.target.checked));
  get('play').addEventListener('click', () => {
    cancelDemo();
    setFrozen(false);
    playArea.focus({ preventScroll: true });
    status.textContent = '试玩已开启。按键或在任一画面中移动鼠标。';
  });
  get('demo-key').addEventListener('click', () => startDemo('key'));
  get('demo-fast').addEventListener('click', () => startDemo('fast'));
  get('demo-repeat').addEventListener('click', () => startDemo('repeat'));
  get('demo-mouse').addEventListener('click', () => startDemo('mouse'));
  get('demo-lift').addEventListener('click', () => startDemo('lift'));
  get('demo-return').addEventListener('click', () => startDemo('return'));
  get('demo-rest').addEventListener('click', () => startDemo('rest'));
  get('demo-reach').addEventListener('click', () => startDemo('reach'));
  get('freeze').addEventListener('click', () => setFrozen(!frozen));
  for (const id of ['play', 'demo-key', 'demo-fast', 'demo-repeat', 'demo-mouse', 'demo-lift', 'demo-return', 'demo-rest', 'demo-reach', 'freeze']) get(id).disabled = false;

  playArea.addEventListener('keydown', event => {
    if (frozen || event.isComposing || event.metaKey || event.ctrlKey ||
        event.key === 'Tab' || event.key === 'Escape') return;
    const vk = keyboardEventToVk(event);
    if (vk === null) return;
    cancelDemo();
    if (setKey(vk, true, event.repeat)) event.preventDefault();
  });
  playArea.addEventListener('keyup', event => {
    const vk = keyboardEventToVk(event);
    if (vk !== null && setKey(vk, false)) event.preventDefault();
  });
  playArea.addEventListener('focusout', releaseAll);

  const buttons = ['left', 'middle', 'right'];
  for (const { canvas, engine } of panes) {
    canvas.addEventListener('pointermove', event => {
      if (!frozen && !demo) localPointer(event, canvas, engine);
    });
    canvas.addEventListener('pointerdown', event => {
      if (frozen || !buttons[event.button]) return;
      event.preventDefault();
      cancelDemo();
      playArea.focus({ preventScroll: true });
      canvas.setPointerCapture(event.pointerId);
      localPointer(event, canvas, engine);
      setButton(buttons[event.button], true);
    });
    canvas.addEventListener('pointerup', event => {
      if (buttons[event.button]) setButton(buttons[event.button], false);
    });
    canvas.addEventListener('pointercancel', releaseAll);
    canvas.addEventListener('lostpointercapture', releaseAll);
    canvas.addEventListener('contextmenu', event => event.preventDefault());
  }
  window.addEventListener('blur', () => { cancelDemo(); releaseAll(); });
  window.addEventListener('resize', () => drawComparedFrame());
  window.__ningComparison = { panes, setKey, moveMouse, setButton, releaseAll, configureLayout,
    setFrozen, drawComparedFrame, startDemo, cancelDemo }; 
} catch (error) {
  result.textContent = '对比页加载失败。' + error.message;
  console.error(error);
}
