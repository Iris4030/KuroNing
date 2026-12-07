// Offline Canvas 2D review: run the real engine, without opening a browser,
// starting a preview server, reading user preferences, or changing today's count.
// Requires esbuild and @napi-rs/canvas (NODE_PATH may point to a tool runtime).
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { buildSync } = require('esbuild');
const { createCanvas, Image, GlobalFonts, Path2D } = require('@napi-rs/canvas');

const root = path.resolve(__dirname, '..');
const out = path.resolve(process.argv[2] || path.join(root, 'docs/base-image-state-review'));
const skin = ['pink-boy', 'outline-boy', 'test-boy'].includes(process.argv[3]) ? process.argv[3] : 'dafeiyu';
const referenceDirection = skin !== 'dafeiyu' ? 'cat' : 'viewer';
fs.mkdirSync(out, { recursive: true });
let now = 100000, seed = 42;
Math.random = () => { seed = (seed * 1664525 + 1013904223) >>> 0;return seed / 4294967296; };
Object.defineProperty(globalThis, 'performance', { value: { now: () => now }, configurable: true });
const noop = () => {};
function surface(w = 420, h = 440) {
  const c = createCanvas(w * 2, h * 2);
  c.clientWidth = w;c.clientHeight = h;
  c.getBoundingClientRect = () => ({ x: 0, y: 0, left: 0, top: 0, width: w, height: h, right: w, bottom: h });
  return c;
}
globalThis.Image = Image;globalThis.Path2D = Path2D;
globalThis.requestAnimationFrame = () => 1;
globalThis.cancelAnimationFrame = noop;
globalThis.window = { innerWidth: 420, innerHeight: 440, devicePixelRatio: 2,
  addEventListener: noop, removeEventListener: noop, setTimeout: () => 1, clearTimeout: noop,
  localStorage: { getItem: () => null, setItem: noop } };
globalThis.document = { hidden: false, addEventListener: noop,
  createElement: tag => { if (tag !== 'canvas') throw new Error(`Unexpected element: ${tag}`);return surface(); } };
globalThis.DOMRect = class {
  constructor(x, y, width, height) {
    Object.assign(this, { x, y, width, height, left: x, top: y, right: x + width, bottom: y + height });
  }
};
for (const font of ['/System/Library/Fonts/PingFang.ttc', '/System/Library/Fonts/Supplemental/Arial.ttf']) {
  if (fs.existsSync(font)) GlobalFonts.registerFromPath(font);
}
const cjkFont = '/System/Library/Fonts/Supplemental/Arial Unicode.ttf';
if (fs.existsSync(cjkFont)) {
  for (const family of ['Review CJK', 'sans-serif', 'system-ui']) GlobalFonts.registerFromPath(cjkFont, family);
}
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'kuroning-offline-render-'));
try {
  buildSync({ stdin: { contents: `export { KuroCatEngine } from './src/catEngine';
    export { getKeyboardLayout } from './src/keyboardLayout';
    export { runBoyMotionChecks, runBoyInputParityChecks } from './src/boyMotionChecks';
    export { runFixedViewportChecks } from './src/fixedViewportChecks';
    export { runUpstreamCompatibilityChecks } from './src/upstreamCompatibilityChecks';
    export { runTestingFixChecks } from './src/testingFixChecks';
    export { runDailyTypingCounterChecks } from './src/dailyTypingCounterChecks';
    export { runBoyClockChecks } from './src/boyClockChecks';
    export { runCountdownTimerChecks } from './src/countdownTimerChecks';
    export { runWaterReminderChecks } from './src/waterReminderChecks';
    export { runWaterReminderPlacementChecks } from './src/waterReminderPlacementChecks';`, resolveDir: root },
    outfile: path.join(temp, 'engine.cjs'), bundle: true, platform: 'node', format: 'cjs',
    loader: { '.png': 'file', '.webp': 'file' }, assetNames: 'assets/[name]-[hash]', logLevel: 'error' });
  // File-loader URLs resolve relative to the generated bundle in browsers; turn
  // them into absolute filesystem paths for the offline Image implementation.
  const bundlePath = path.join(temp, 'engine.cjs');
  let code = fs.readFileSync(bundlePath, 'utf8');
  code = code.replace(/"(\.\/)?assets\/([^"\n]+\.(?:png|webp))"/g,
    (_, prefix, file) => JSON.stringify(path.join(temp, 'assets', file)));
  fs.writeFileSync(bundlePath, code);
  const { KuroCatEngine, getKeyboardLayout, runBoyMotionChecks, runBoyInputParityChecks, runDailyTypingCounterChecks, runBoyClockChecks, runCountdownTimerChecks, runWaterReminderChecks, runWaterReminderPlacementChecks, runTestingFixChecks, runUpstreamCompatibilityChecks, runFixedViewportChecks } = require(bundlePath);
  const labels = {}, reports = [];
  async function create(size = '65', orientation = referenceDirection) {
    const canvas = surface(size === '108' ? 540 : 420, size === '108' ? 456 : 440);
    const e = new KuroCatEngine(canvas, { embedded: true });
    e.setCatAppearance(skin);e.setKeyboardConfig(size, orientation);
    e.showKeyBubbles = false;e.nextIdleActAt = Infinity;
    e.lastMouseMoveAt = -10000;e.lastAnyKeyAt = -10000;
    await e.dafeiyu.preloadSprites();
    return { e, canvas };
  }
  function tick(e, frames = 60, freeze = false) {
    for (let i = 0; i < frames; i++) { if (!freeze) now += 1000 / 60;e.update(1 / 60, now); }
  }
  function keyOnSide(e, side) {
    return getKeyboardLayout(e.keyboardLayout).keys.filter(k =>
      side === 'left' ? e.getKeyWorldCenter(k).x < e.kbCenterX : e.getKeyWorldCenter(k).x >= e.kbCenterX)
      .sort((a, b) => Math.abs(e.getKeyWorldCenter(b).x - e.kbCenterX) - Math.abs(e.getKeyWorldCenter(a).x - e.kbCenterX))[0].vkCodes[0];
  }
  async function shot(id, label, state = id, size = '65', orientation = referenceDirection) {
    const { e, canvas } = await create(size, orientation);tick(e);
    if (['left', 'right', 'both'].includes(state)) {
      if (state !== 'right') e.onKeyDown(keyOnSide(e, 'left'), false);
      if (state !== 'left') e.onKeyDown(keyOnSide(e, 'right'), false);
    }
    if (state === 'space') e.onKeyDown(0x20, false);
    if (state === 'enter') e.onKeyDown(0x0d, false);
    if (['mouse', 'leftclick', 'rightclick', 'combo'].includes(state)) {
      e.onGlobalMouseMove(0.15, 0.7);
      if (state === 'leftclick' || state === 'combo') e.onMouseDown('left');
      if (state === 'rightclick') e.onMouseDown('right');
      if (state === 'combo') e.onKeyDown(0x0d, false);
    }
    if (state === 'happy' || state === 'pet') e.triggerHappyDemo(8000);
    if (state === 'angry') e.triggerCrossDemo();
    if (state === 'curious') e.triggerCuriousDemo(8000);
    if (state === 'sleep') e.triggerSleepDemo();
    if (state === 'knead') e.triggerKneadDemo();
    if (state === 'lift') e.setDragging(true);
    if (state === 'privacy') e.setPrivacyMode(true);
    if (state === 'headphones') e.setHeadphones(true);
    tick(e, 60, true);
    if (['happy', 'pet', 'knead'].includes(state)) tick(e, 40);
    // Short-lived expressions are captured at their plateau, not after expiry.
    if (state === 'boop') { e.triggerBoopDemo();e.boopStartAt = now - 200;tick(e, 60, true); }
    if (state === 'blink') e.dafeiyu.blinkUntil = now + 1000;
    if (state === 'shy') { e.dafeiyu.moodTier = 1;e.dafeiyu.moodChangedAt = now; }
    if (state === 'idle') e.dafeiyu.blinkUntil = 0;
    e.render();
    fs.writeFileSync(path.join(out, `${id}.png`), canvas.toBuffer('image/png'));
    labels[id] = label;
    reports.push({ id, label, size, orientation, expression: e.dafeiyu.getExpression(now, e.buildDaFeiYuLayout()),
      pose: e.dafeiyu.pose, zones: e.dafeiyu.getHitZones(now, e.buildDaFeiYuLayout()) });
    e.stop();
  }
  const groups = [
    ['01-expressions', '表情与状态', [
      ['idle', '待机'], ['blink', '眨眼'], ['shy', '害羞'], ['happy', '开心'],
      ['angry', '生气'], ['boop', '对眼'], ['sleep', '闭眼休息'], ['privacy', skin === 'pink-boy' ? '隐私闭眼' : '隐私捂眼']]],
    ['02-input', '键盘与鼠标', [
      ['left', '画面左手 · 远端按键'], ['right', '画面右手 · 远端按键'], ['both', '双手同时按键'],
      ['space', '空格'], ['enter', '回车'], ['mouse', '鼠标移动 · 手搭后方'],
      ['leftclick', '鼠标左键'], ['rightclick', '鼠标右键'], ['combo', '鼠标 + 回车']]],
    ['03-motion', '动作与配件', [
      ['pet', '抚摸 · 黄色爱心 / 音符'], ['curious', '好奇'], ['knead', '轻拍桌面'],
      ['headphones', '耳机'], ['lift', '拎起'], ['idle-clean', '新底图与现有圆手', 'idle']]],
  ];
  (async () => {
    for (const [name, title, items] of groups) {
      for (const [id, label, state] of items) await shot(id, label, state || id);
      await sheet(name, title, items.map(x => x[0]), name === '01-expressions' ? 4 : 3);
    }
    const views = [];
    for (const size of ['65', '108']) for (const orientation of ['viewer', 'cat']) {
      const id = `view-${size}-${orientation}`;
      await shot(id, `${size}% · ${orientation === 'viewer' ? '面向观众' : '面向自己'} · 双手按键`, 'both', size, orientation);
      views.push(id);
    }
    await sheet('04-views', '两种配列与视角', views, 2);
    const result = await runBoyMotionChecks(surface(), skin);
    const inputs = await runBoyInputParityChecks(surface());
    const fixes=runTestingFixChecks();
    const fixedViewport = await runFixedViewportChecks(surface());
    const upstream = runUpstreamCompatibilityChecks(surface());
    const counter = runDailyTypingCounterChecks();
    const clock = await runBoyClockChecks(surface());
    const timer = runCountdownTimerChecks();
    const water = runWaterReminderChecks(),waterPlacement = await runWaterReminderPlacementChecks(surface());
    fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify({ renderer: 'KuroCatEngine / Canvas 2D (offline Skia)',
      source: skin === 'test-boy' ? 'src/assets/ning/body-idle.png' : skin !== 'dafeiyu' ? 'src/assets/pink-boy/base-v2.png' : 'src/assets/clean-boy-b/base-no-pocket.png',
      closedSource: skin !== 'dafeiyu' && skin !== 'test-boy' ? 'src/assets/pink-boy/closed-v2.png' : undefined, generatedAt: new Date().toISOString(),
      fixedViewportChecks: fixedViewport, upstreamChecks: upstream, fixChecks: fixes, checks: result, inputChecks: inputs, counterChecks: counter, clockChecks: clock, timerChecks: timer, waterChecks:water, waterPlacementChecks:waterPlacement, states: reports }, null, 2));
    console.log(`${reports.length} 张状态图 + 4 张对照图，保存至 ${out}\n${result.text}\n${inputs.text}\n${counter.text}\n${clock.text}\n${timer.text}\n${water.text}\n${waterPlacement.text}\n${fixes.text}\n${upstream.text}\n${fixedViewport.text}`);
    if (!fixedViewport.passed || !upstream.passed || !fixes.passed || !result.passed || !inputs.passed || !counter.passed || !clock.passed || !timer.passed || !water.passed || !waterPlacement.passed) process.exitCode = 1;
  })().catch(error => { console.error(error);process.exitCode = 1; }).finally(() => fs.rmSync(temp, { recursive: true, force: true }));
  async function sheet(name, title, ids, cols) {
    const cellW = 420, cellH = 480, header = 76, pad = 18;
    const c = createCanvas(cols * cellW + pad * 2, header + Math.ceil(ids.length / cols) * cellH + pad);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#14202b';ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = '#ecf2f8';ctx.font = '27px "Review CJK", sans-serif';ctx.fillText(title, 28, 39);
    ctx.fillStyle = '#a9bdcc';ctx.font = '14px "Review CJK", sans-serif';ctx.fillText(`${skin === 'test-boy' ? 'Ning' : skin === 'pink-boy' ? '粉色少年' : '清爽少年'} · 程序圆手 / 袖子 · 实际渲染代码输出`, 28, 63);
    for (let i = 0; i < ids.length; i++) {
      const x = pad + i % cols * cellW, y = header + Math.floor(i / cols) * cellH;
      ctx.fillStyle = '#1c2a36';ctx.fillRect(x + 4, y + 4, cellW - 8, cellH - 8);
      const image = new Image();image.src = path.join(out, `${ids[i]}.png`);await image.decode();
      // Frame the actual opaque artwork rather than its transparent window margin.
      const measure = createCanvas(image.width, image.height), paint = measure.getContext('2d');
      paint.drawImage(image, 0, 0);const pixels = paint.getImageData(0, 0, image.width, image.height).data;
      let left = image.width, top = image.height, right = 0, bottom = 0;
      for (let iy = 0; iy < image.height; iy++) for (let ix = 0; ix < image.width; ix++) {
        if (pixels[(iy * image.width + ix) * 4 + 3] < 24) continue;
        left = Math.min(left, ix);right = Math.max(right, ix);top = Math.min(top, iy);bottom = Math.max(bottom, iy);
      }
      // Pink comparison cells share the complete viewport and one display
      // scale. Per-expression tight crops would change the apparent proportion.
      if (skin === 'pink-boy') { left = 0;top = 0;right = image.width - 1;bottom = image.height - 1; }
      const w = right - left + 1, h = bottom - top + 1;
      const factor = Math.min((cellW - 32) / w, 420 / h);
      ctx.drawImage(image, left, top, w, h, x + (cellW - w * factor) / 2, y + 12 + (420 - h * factor) / 2, w * factor, h * factor);
      ctx.fillStyle = '#e3edf4';ctx.font = '17px "Review CJK", sans-serif';ctx.textAlign = 'center';
      ctx.fillText(labels[ids[i]], x + cellW / 2, y + cellH - 22);ctx.textAlign = 'left';
    }
    fs.writeFileSync(path.join(out, `${name}.png`), c.toBuffer('image/png'));
  }
} catch (error) { fs.rmSync(temp, { recursive: true, force: true });throw error; }
