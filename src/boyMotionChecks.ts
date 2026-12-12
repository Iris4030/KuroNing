import { KuroCatEngine } from './catEngine';
import type { BoySkinId } from './boySkins';
import { getKeyboardLayout, resolveKeyByVk } from './keyboardLayout';

/** Dev-only regression checks for new human states and the existing input contract. */
export async function runBoyMotionChecks(canvas: HTMLCanvasElement, skin: BoySkinId = 'test-boy') {
  const ning = skin === 'test-boy' ? await runNingArtworkChecks(canvas) : null;
  let checks = 0;const failures: string[] = [];
  const assert = (ok: unknown, message: string) => { checks++;if (!ok) failures.push(message); };
  const e: any = new KuroCatEngine(canvas, { embedded: true });
  e.setCatAppearance(skin);await e.dafeiyu.preloadSprites();
  const reactions: string[] = [];e.onBoyReaction = (reaction: string) => reactions.push(reaction);
  const tick = (frames = 60) => { for (let i = 0; i < frames; i++) e.update(1 / 60, performance.now()); };
  const clean = () => {
    e.setPrivacyMode(false);e.dafeiyu.resetHands();e.triggerWakeDemo();
    e.boyAngryUntil = -10000;e.isCross = false;e.crossAmount = 0;e.crossSpring.x = 0;e.crossSpring.v = 0;
    e.sleepAmount = 0;e.boopUntil = 0;e.boopAmount = 0;e.chinScratchEnergy = 0;e.chinAmount = 0;
    e.curiousUntil = 0;e.curiousSpring.x = 0;e.curiousAmount = 0;e.kneadAmount = 0;e.dozeLidClose = 0;e.dozeNod = 0;
    e.scruffAmount = 0;e.scruffSpring.x = 0;e.scruffSpring.v = 0;e.petEnergy = 0;
    e.lastAnyKeyAt = -10000;e.lastMouseMoveAt = -10000;e.dafeiyu.lastKeyAt = -10000;
    e.nextIdleActAt = Infinity;e.onWindowCursor(-1, -1, false);tick();reactions.length = 0;
  };
  for (const size of ['65', '98', '108', 'macbook']) for (const orientation of ['cat', 'viewer']) {
    e.setKeyboardConfig(size, orientation);clean();
    e.triggerSleepDemo();tick(120);
    assert(e.dafeiyu.getExpression(performance.now(), e.buildDaFeiYuLayout()) === 'blink', `${size}/${orientation}：坐姿睡眠闭眼`);
    assert(e.dafeiyu.pose.sleep > 0.9 && Math.abs(e.dafeiyu.bodyTilt) < 0.1, '睡眠保持小幅坐姿');
    e.onKeyDown(0x41, false);tick();
    assert(!e.asleep && e.dafeiyu.pose.sleep === 0 && e.dafeiyu.hasHeldKeys(), '键盘立即唤醒并保留按键动作');
    const hand = [e.dafeiyu.leftHand, e.dafeiyu.rightHand].find(h => h.heldVks.has(0x41));
    assert(hand && Math.hypot(hand.x - hand.tx, hand.y - hand.ty - e.buildDaFeiYuLayout().keyboardOffsetY) < 0.05, '醒来后圆手仍准确按键');
    e.onKeyUp(0x41);clean();
    e.triggerSleepDemo();tick(90);e.onGlobalMouseMove(e.lastMouseNX < 0.5 ? 0.85 : 0.1, 0.8);tick();
    assert(!e.asleep && e.dafeiyu.pose.sleep === 0, '移动鼠标立即唤醒');
    clean();e.triggerDozeDemo();tick();assert(e.idleAct === null, '人物点头犯困演示已关闭');
    clean();e.triggerCuriousDemo();tick();assert(e.dafeiyu.pose.curious > 0.8, '好奇姿态已接入');
    assert(Math.abs(e.dafeiyu.bodyTilt) < 0.1, '好奇侧头幅度适合人物');
    e.onWindowCursor(0.98, 0.2, false);e.lastMouseMoveAt = performance.now();tick();
    assert(e.dafeiyu.gazeX > 1, '好奇时看向实际光标，键盘输入仍优先');
    clean();
    let zones = e.getCatHitZonesLogical();
    assert(e.hitTestCatZoneLogical(zones.nose.x, zones.nose.y) === 'nose', '鼻子命中区随人物位置');
    assert(e.hitTestCatZoneLogical(zones.chin.x, zones.chin.y) === 'chin', '下巴命中区随人物位置');
    const sizeBounds = e.getLogicalSize();
    e.onWindowCursor(zones.nose.x / sizeBounds.w, zones.nose.y / sizeBounds.h, true);
    e.onMouseDown('left');tick(30);
    assert(e.onCatTapAtClientPoint(0, 0, 'nose') === 'nose' && e.boopUntil > performance.now(), '身体移动后鼻子点击仍触发对眼');
    e.onMouseUp('left');
    e.triggerBoopDemo();e.boopStartAt = performance.now() - 200;tick(60);
    assert(e.dafeiyu.pose.crossEye > 0.9 && e.dafeiyu.getExpression(performance.now(), e.buildDaFeiYuLayout()) === 'idle', '轻点鼻子短暂对眼');
    assert(reactions[reactions.length - 1] === 'cross-eye', '对眼发出一次音效播放请求');
    assert(!e.petEnergy && !e.chinScratchEnergy && !e.dafeiyu.particles.length, '鼻子点击清理开心爱心和下巴旧动作');
    e.onKeyDown(0x41, false);tick();
    assert(e.dafeiyu.hasHeldKeys() && e.dafeiyu.pose.crossEye > 0.9, '对眼时仍可正常打字');
    e.onMouseDown('left');tick();
    assert(e.dafeiyu.pose.crossEye > 0.9 &&
      Math.hypot(e.dafeiyu.leftHand.x - e.buildDaFeiYuLayout().mouseBtnX,
        e.dafeiyu.leftHand.y - e.buildDaFeiYuLayout().mouseBtnY - 2.5) < 0.05, '对眼不抢占鼠标点击');
    e.onMouseUp('left');e.onKeyUp(0x41);
    e.boopUntil = performance.now() - 1;tick(120);
    assert(e.dafeiyu.pose.crossEye === 0, '对眼到时自然恢复');
    clean();e.triggerChinScratchDemo();tick(60);
    assert(e.dafeiyu.getExpression(performance.now(), e.buildDaFeiYuLayout()) === 'angry', '下巴点击也显示生气');
    e.setPrivacyMode(true);tick();
    assert(e.dafeiyu.pose.angry === 0 && e.dafeiyu.getExpression(performance.now(), e.buildDaFeiYuLayout()) === 'privacy', '隐私优先于生气表情和图标');
    clean();zones = e.getCatHitZonesLogical();
    const rubNose = (offsets: number[]) => {
      for (const dx of offsets) e.onWindowCursor((zones.nose.x + dx) / sizeBounds.w, zones.nose.y / sizeBounds.h, true);
    };
    rubNose([0, 0, 0, 0, 0, 0]);tick(30);
    assert(!e.isCross && e.dafeiyu.pose.crossEye === 0, '鼻子静止悬停不会触发动作');
    rubNose([-0.4, 0.4, -0.4, 0.4, -0.4]);tick(30);
    assert(!e.isCross, '鼻子微小抖动不会误触生气');
    clean();zones = e.getCatHitZonesLogical();
    rubNose([-3, -2, -1, 0, 1, 2, 3]);tick(30);
    assert(!e.isCross, '鼻子缓慢单程移动不误触');
    rubNose([2, 1, 0, -1, -2, -3]);tick(60);
    assert(e.isCross && (skin === 'outline-boy' ? reactions.length === 0 : reactions.length === 1 && reactions[0] === 'angry'), '鼻子小幅慢划一次来回即可触发和发声');
    rubNose([-2, -1, 0, 1, 2, 3, 2, 1, 0, -1, -2, -3]);tick();
    assert(reactions.length === (skin === 'outline-boy' ? 0 : 1), '持续晃动只延长生气，不重复请求叠音');
    clean();zones = e.getCatHitZonesLogical();rubNose([-6, 6]);tick(30);
    assert(!e.isCross, '单次经过鼻子不会误触生气');
    rubNose([-6, 6, -6, 6]);tick(60);
    assert(e.dafeiyu.getExpression(performance.now(), e.buildDaFeiYuLayout()) === 'angry' && !e.mouseLeftDown,
      '鼻子区域不按鼠标来回晃动触发生气');
    e.boyAngryUntil = performance.now() - 1;tick(120);
    assert(!e.isCross && e.dafeiyu.getExpression(performance.now(), e.buildDaFeiYuLayout()) !== 'angry', '晃动生气到时恢复');
    clean();e.setPrivacyMode(true);zones = e.getCatHitZonesLogical();rubNose([-6, 6, -6, 6, -6, 6]);tick(30);
    assert(!e.isCross && !reactions.length && e.dafeiyu.getExpression(performance.now(), e.buildDaFeiYuLayout()) === 'privacy', '隐私模式不响应鼻子晃动或发声');
    clean();zones = e.getCatHitZonesLogical();
    for (const dx of [-14, 14, -14, 14, -14, 14]) {
      e.onWindowCursor((zones.chin.x + dx) / sizeBounds.w, zones.chin.y / sizeBounds.h, true);
    }
    tick(60);assert(e.dafeiyu.getExpression(performance.now(), e.buildDaFeiYuLayout()) === 'angry', '真实来回轻挠下巴触发生气');
    clean();zones = e.getCatHitZonesLogical();
    for (const dx of [-4, -3, -2, -1, 0, 1, 2, 3, 4, 3, 2, 1, 0, -1, -2, -3, -4]) {
      e.onWindowCursor((zones.chin.x + dx) / sizeBounds.w, zones.chin.y / sizeBounds.h, true);
    }
    tick(60);assert(e.isCross && (skin === 'outline-boy' ? reactions.length === 0 : reactions.length === 1 && reactions[0] === 'angry'), '下巴小幅慢划一次来回即可触发和发声');
    clean();e.triggerKneadDemo();e.idleAct.t0 = performance.now() - 1200;tick();
    assert(e.dafeiyu.pose.knead > 0.8, '轻拍动作生效');
    assert(![...e.keyAnims.values()].some((a: any) => a.pressed), '轻拍不产生虚假按键');
    e.onMouseDown('left');tick();assert(e.dafeiyu.pose.knead === 0, '鼠标点击优先于轻拍');e.onMouseUp('left');
    clean();e.setDragging(true);e.updateDragVelocity(1.5);tick();
    assert(e.dafeiyu.pose.lift > 0.9 && Math.abs(e.dafeiyu.bodyTilt) < 0.16, '拎起轻晃保持适度');
    e.setDragging(false);tick();assert(e.dafeiyu.landedAt > performance.now() - 1000, '松手触发落地反馈');
    clean();e.triggerSleepDemo();tick();e.setPrivacyMode(true);tick();
    assert(e.dafeiyu.getExpression(performance.now(), e.buildDaFeiYuLayout()) === 'privacy' && e.dafeiyu.pose.sleep === 0, '隐私专用素材优先于所有新状态');
    let extraArms = 0, extraHands = 0;
    const armDraw = e.dafeiyu.drawSleeveArm, handDraw = e.dafeiyu.drawRoundHand;
    let closedImageDraws = 0;
    const imageDraw = e.ctx.drawImage;
    e.ctx.drawImage = function(image: CanvasImageSource, ...args: any[]) {
      return imageDraw.apply(this, [image, ...args]);
    };
    e.dafeiyu.drawSleeveArm = function(...args: any[]) { extraArms++;return armDraw.apply(this, args); };
    e.dafeiyu.drawRoundHand = function(...args: any[]) { extraHands++;return handDraw.apply(this, args); };
    e.render();e.dafeiyu.drawSleeveArm = armDraw;e.dafeiyu.drawRoundHand = handDraw;e.ctx.drawImage = imageDraw;
    assert(extraArms === 0 && extraHands === 0, 'Ning 隐私保留原捂眼素材，不额外绘制手臂');
    clean();e.lastInputAt = performance.now() - 21000;e.update(1 / 60, performance.now());
    assert(e.asleep, '空闲自动进入坐姿睡眠');
    clean();e.lastInputAt = performance.now() - 14500;e.update(1 / 60, performance.now());
    assert(e.idleAct?.kind !== 'doze' && e.dozeNod === 0, '空闲不再点头犯困');
    clean();e.lastInputAt = performance.now() - 11000;e.update(1 / 60, performance.now());
    assert(e.idleAct?.kind !== 'yawn' && !e.isCross, '人物空闲不会随机生气或打哈欠');
  }
  if (skin === 'outline-boy') {
    clean();const layout=e.buildDaFeiYuLayout();
    assert(e.catBreed === 'outline-boy' && e.getBoyClockAnchor() === null, '线条少年没有计时器和水杯锚点');
    const reg=e.dafeiyu.getPinkRegistration(performance.now(),layout)!;
    const c=document.createElement('canvas');c.width=1080;c.height=1456;
    const ctx=c.getContext('2d')!;
    const a=(reg.axisX.x-reg.origin.x)/1080,b=(reg.axisX.y-reg.origin.y)/1080;
    const cc=(reg.axisY.x-reg.origin.x)/1456,d=(reg.axisY.y-reg.origin.y)/1456,det=a*d-b*cc;
    ctx.setTransform(d/det,-b/det,-cc/det,a/det,(cc*reg.origin.y-d*reg.origin.x)/det,(b*reg.origin.x-a*reg.origin.y)/det);
    e.dafeiyu.renderBody(ctx,performance.now(),layout,0,{arms:false,companion:false});
    const pixels=ctx.getImageData(0,0,1080,1456).data;
    const alpha=(x:number,y:number)=>pixels[(y*1080+x)*4+3];
    let headPixels=0,bodyPixels=0;
    for(let y=0;y<1456;y++)for(let x=0;x<1080;x++)if(alpha(x,y)>0){if(y<760)headPixels++;else bodyPixels++;}
    assert(headPixels>1000 && bodyPixels>1000, '线条头部与躯干均实际绘出');
    assert(headPixels<80000 && bodyPixels<20000 && alpha(490,940)===0 && alpha(490,620)===0,
      '头部和身体内部透明，没有填回人物底图');
    c.width=0;c.height=0;
    clean();e.triggerCrossDemo();tick();
    assert(e.dafeiyu.pose.angry>0.8 && !reactions.length, '线条少年生气保留动作但不请求音效');
  }
  clean();e.onKeyDown(0x41, false);e.dafeiyu.heldAt.set(0x41, performance.now() - 16000);
  e.update(1 / 60, performance.now());assert(!e.dafeiyu.hasHeldKeys(), '丢失松键后自动清理');
  e.onKeyDown(0x41, false);e.dafeiyu.heldAt.set(0x41, performance.now() - 16000);e.onKeyDown(0x41, true);
  e.update(1 / 60, performance.now());assert(e.dafeiyu.hasHeldKeys(), '长按重复输入不会被误清理');e.onKeyUp(0x41);
  clean();e.setCatAppearance('black');
  let catZones = e.getCatHitZonesLogical(), catSize = e.getLogicalSize();
  for (const dx of [-8, 8, -8, 8, -8, 8]) e.onWindowCursor((catZones.nose.x + dx) / catSize.w, catZones.nose.y / catSize.h, true);
  assert(e.boopUntil <= performance.now(), '原小猫鼻子悬停晃动仍不触发点击对眼');
  e.resetPetStrokes();catZones = e.getCatHitZonesLogical();
  for (const dx of [-14, 14, -14, 14, -14, 14]) e.onWindowCursor((catZones.chin.x + dx) / catSize.w, catZones.chin.y / catSize.h, true);
  assert(e.chinScratchEnergy > 0, '原小猫来回挠下巴仍触发享受状态');
  e.triggerCrossDemo();tick();assert(e.isCross, '原小猫生气保留');
  e.triggerYawnDemo();assert(e.idleAct?.kind === 'yawn', '原小猫哈欠保留');
  assert(!reactions.length, '原小猫不会播放人物语音');
  e.stop();e.dafeiyu.releaseSprites();
  return { passed: !failures.length && (ning?.passed ?? true), text: `${ning ? ning.text + '\n' : ''}${checks} 项检查，${failures.length} 项失败${failures.length ? '\n' + failures.join('\n') : '。覆盖四种键盘配列、两种视角、状态切换、输入优先级、隐私和小猫回归。'}` };
}

/** Every supported VK must reach a hand in either boy skin, even when an old
 * whale-tail preset is saved. The key geometry is the independent expectation. */
export async function runBoyInputParityChecks(canvas: HTMLCanvasElement) {
  let checks = 0;const failures: string[] = [];
  const assert = (ok: unknown, label: string) => { checks++;if (!ok) failures.push(label); };
  const e: any = new KuroCatEngine(canvas, { embedded: true });
  for (const skin of ['outline-boy', 'test-boy'] as const) {
    e.setCatAppearance(skin);await e.dafeiyu.preloadSprites();
    assert(e.catBreed === skin && e.dafeiyu.skin === skin, `${skin}：独立角色与素材选择`);
    for (const size of ['65', '98', '108', 'macbook'] as const) for (const direction of ['cat', 'viewer'] as const) {
      e.setKeyboardConfig(size, direction);e.lastMouseMoveAt = -10000;
      const vks = new Set(getKeyboardLayout(size).keys.flatMap(key => key.vkCodes));
      for (const mode of ['off', 'smart', 'edge', 'custom'] as const) {
        e.setTailKeyConfig(mode, ['enter', 'space', 'bs', 'esc']);
        for (const vk of vks) {
          e.onKeyDown(vk, false);
          const target = e.getKeyWorldCenter(resolveKeyByVk(vk, size));
          const hands = [e.dafeiyu.leftHand, e.dafeiyu.rightHand];
          const point = hands.find(hand => hand.heldVks.has(vk))?.heldVks.get(vk);
          assert(point && Math.hypot(point.x - target.x, point.y - target.y) < 0.001,
            `${skin}/${size}/${direction}/${mode}：按键 ${vk} 对应手和键帽`);
          e.onKeyUp(vk);assert(!e.dafeiyu.hasHeldKeys(), `${skin}：松键清理 ${vk}`);
        }
      }
      checkTwoHandTyping(e, assert, `${skin}/${size}/${direction}`);
      e.onMouseDown('left');e.onKeyDown(0x41, false);
      assert(e.dafeiyu.rightHand.heldVks.has(0x41) && !e.dafeiyu.leftHand.heldVks.size,
        `${skin}/${size}/${direction}：鼠标和键盘同时操作`);
      e.onKeyUp(0x41);e.onMouseUp('left');e.lastMouseMoveAt = -10000;
      e.setPrivacyMode(true);e.onKeyDown(0x41, false);
      assert(!e.dafeiyu.hasHeldKeys(), `${skin}：隐私不暴露输入`);
      e.onKeyUp(0x41);e.setPrivacyMode(false);
    }
    e.onKeyDown(0x41, false);
    e.setCatAppearance(skin === 'test-boy' ? 'outline-boy' : 'test-boy');
    assert(!e.dafeiyu.hasHeldKeys(), `${skin}：切换角色清理旧手部动作`);
  }
  e.stop();e.dafeiyu.releaseSprites();
  return { passed: !failures.length, text: `${checks} 项按键与切换检查，${failures.length} 项失败${failures.length ? '\n' + failures.slice(0, 12).join('\n') : '。两位人物覆盖四种配列、两种视角、全部按键及四种旧尾巴设置。'}` };
}

/** Exercise transitions that per-key reachability cannot catch: two hands must
 * stay independent when returning from the mouse or holding a long chord. */
function checkTwoHandTyping(e: any, assert: (ok: unknown, label: string) => void, label: string) {
  const leftVk = e.keyboardOrientation === 'cat' ? 0x4a : 0x46; // J / F
  const rightVk = e.keyboardOrientation === 'cat' ? 0x46 : 0x4a;
  const left = e.dafeiyu.leftHand, right = e.dafeiyu.rightHand;
  const reset = () => {
    e.onKeyUp(leftVk);e.onKeyUp(rightVk);e.onKeyUp(0x20);
    e.mouseLeftDown = e.mouseRightDown = e.mouseMiddleDown = false;
    e.lastMouseMoveAt = -10000;e.lastAnyKeyAt = -10000;e.dafeiyu.resetHands();
  };
  const chord = () => { e.onKeyDown(leftVk, false);e.onKeyDown(rightVk, false); };
  const split = () => left.heldVks.has(leftVk) && right.heldVks.has(rightVk) &&
    left.heldVks.size === 1 && right.heldVks.size === 1;
  const settle = () => { for (let i = 0; i < 60; i++) e.update(1 / 60, performance.now()); };
  reset();chord();
  assert(split(), `${label}：F 与 J 同时按下，字母区由双手分担`);
  settle();
  for (const [hand, vk] of [[left, leftVk], [right, rightVk]]) {
    const target = e.getKeyWorldCenter(resolveKeyByVk(vk, e.keyboardLayout));
    assert(Math.hypot(hand.x - target.x, hand.y - target.y - e.buildDaFeiYuLayout().keyboardOffsetY) < 0.05,
      `${label}：双手分别落到各自按住的键帽`);
  }
  reset();e.lastMouseMoveAt = performance.now() - 400;chord();
  assert(split(), `${label}：鼠标已停 400 毫秒时，双手可立即打字`);
  settle();assert(split(), `${label}：后续帧不会把左手按键抢给右手`);

  for (const button of ['left', 'right', 'middle']) {
    reset();chord();e.onMouseDown(button);settle();
    assert(!left.heldVks.size && right.heldVks.size === 2, `${label}：按住鼠标${button}时保留键盘组合`);
    e.onMouseUp(button);e.lastMouseMoveAt = performance.now() - 400;settle();
    assert(split(), `${label}：松开鼠标后，仍按住的组合恢复双手`);
    e.onKeyUp(leftVk);
    assert(!left.heldVks.size && right.heldVks.has(rightVk), `${label}：恢复双手后单独松键不影响另一手`);
  }
  reset();e.lastMouseMoveAt = performance.now() - 100;chord();
  assert(!left.heldVks.size && right.heldVks.size === 2, `${label}：真实近期鼠标活动仍使用一手键盘`);
  e.lastMouseMoveAt = performance.now() - 400;settle();
  assert(split(), `${label}：鼠标移动结束后不必重新按键即可恢复双手`);
  e.onKeyDown(leftVk, true);
  assert(split(), `${label}：长按重复不改变左右手分配`);

  e.lastAnyKeyAt = performance.now() - 2000;
  e.lastMouseMoveAt = -10000;e.lastMouseNX = e.lastMouseNY = 0.5;
  e.onGlobalMouseMove(0.51, 0.5);settle();
  assert(e.lastMouseMoveAt === -10000 && split(), `${label}：长按组合时鼠标轻微抖动不抢占左手`);
  e.onGlobalMouseMove(0.8, 0.5);settle();
  assert(!left.heldVks.size && right.heldVks.size === 2, `${label}：长按组合时主动移动鼠标仍响应`);

  reset();const spaces: string[] = [];
  for (let i = 0; i < 4; i++) {
    e.onKeyDown(0x20, false);spaces.push(left.heldVks.has(0x20) ? 'left' : 'right');e.onKeyUp(0x20);
  }
  assert(spaces.every((side, index) => index === 0 || side !== spaces[index - 1]), `${label}：连续空格交替使用双手`);
  reset();e.onMouseDown('left');e.onKeyDown(0x20, false);
  assert(!left.heldVks.size && right.heldVks.has(0x20), `${label}：鼠标按住时空格由空闲手完成`);
  reset();assert(!e.dafeiyu.hasHeldKeys(), `${label}：松开组合后没有残留按键`);
}

async function runNingArtworkChecks(canvas: HTMLCanvasElement) {
  let checks = 0;const failures: string[] = [];
  const assert = (ok: unknown, label: string) => { checks++;if (!ok) failures.push(label); };
  const e: any = new KuroCatEngine(canvas, { embedded: true });
  e.setCatAppearance('test-boy');await e.dafeiyu.preloadSprites();
  const r = e.dafeiyu, artwork = r.ningArtwork;
  for (const expression of ['idle','blink','shy','happy','angry','privacy']) {
    const { body, dog } = artwork.getFrames(expression);
    assert(body.naturalWidth === 1080 && body.naturalHeight === 1456 &&
      dog.naturalWidth === 1080 && dog.naturalHeight === 1456, `${expression}：人物与小狗保留完整画布`);
    assert(body !== dog, `${expression}：人物与小狗是独立素材`);
    const parts = artwork.getDogParts(expression);
    assert(parts?.back.width === 240 && parts.front.height === 270, `${expression}：小型前爪缓存已就绪`);
    const reference = document.createElement('canvas'), combined = document.createElement('canvas');
    reference.width = combined.width = 240;reference.height = combined.height = 270;
    const ref = reference.getContext('2d')!, painted = combined.getContext('2d')!;
    ref.drawImage(dog, -575, -585);painted.drawImage(parts.back, 0, 0);painted.drawImage(parts.front, 0, 0);
    const originalPixels=ref.getImageData(0,0,240,270).data, combinedPixels=painted.getImageData(0,0,240,270).data;
    let sameAlpha=true,sameColor=true;
    for(let i=0;i<originalPixels.length;i+=4) {
      if(originalPixels[i+3]!==combinedPixels[i+3])sameAlpha=false;
      for(let channel=0;channel<3;channel++)if(Math.abs(originalPixels[i+channel]-combinedPixels[i+channel])>1)sameColor=false;
    }
    assert(sameAlpha && sameColor, `${expression}：前后两层合并保持原小狗像素，没有缺口或重叠`);
    reference.width=reference.height=combined.width=combined.height=0;
  }
  assert(!('sprites' in r) && !('dogImage' in r) && !('pinkClosedImage' in r), '旧人物表情和旧小狗加载器已移除');
  const sleeveCanvas=document.createElement('canvas');sleeveCanvas.width=160;sleeveCanvas.height=220;
  const sleevePaint=sleeveCanvas.getContext('2d')!;
  const clothPixels=(handY:number)=>{
    sleevePaint.clearRect(0,0,160,220);r.drawSleeveArm(sleevePaint,100,50,100,handY,'left',0,false);
    return sleevePaint.getImageData(94,90,6,30).data;
  };
  const shortCloth=clothPixels(150),longCloth=clothPixels(190),clothColors=new Set<string>();
  let opaqueCloth=true;
  for(let i=0;i<shortCloth.length;i+=4) {
    clothColors.add(`${shortCloth[i]},${shortCloth[i+1]},${shortCloth[i+2]}`);
    if(shortCloth[i+3]!==255 || longCloth[i+3]!==255)opaqueCloth=false;
  }
  assert(clothColors.size>20,'程序袖子实际绘出原捂眼布料的颗粒与深浅，而非单色');
  assert(opaqueCloth,'布料内部保持不透明，只有原领口规则允许局部渐隐');
  const maxClothDelta=shortCloth.reduce((largest,channel,index)=>Math.max(largest,Math.abs(channel-longCloth[index])),0);
  assert(maxClothDelta<=1,`手臂伸长时颗粒密度不拉伸、纹理不随机重绘（最大色差 ${maxClothDelta}）`);
  const grain=r.sleeveTexture.getContext('2d').getImageData(0,0,160,160).data;
  let mirrorDifference=0;
  for(let y=0;y<160;y++)for(let x=0;x<80;x++) {
    for(let channel=0;channel<3;channel++)mirrorDifference+=Math.abs(grain[(y*160+x)*4+channel]-grain[(y*160+159-x)*4+channel]);
  }
  assert(mirrorDifference/(160*80*3)>3,`布料不再镜像平铺，避免对称重复形成圆圈（镜像色差 ${mirrorDifference/(160*80*3)}）`);
  sleeveCanvas.width=sleeveCanvas.height=0;
  const tick = (frames = 60) => { for (let i=0;i<frames;i++) e.update(1/60,performance.now()); };
  const mouseTilts = new Map<string, number>();
  let idleSize: { width: number; height: number } | undefined;
  for (const size of ['65','98','108','macbook']) for (const view of ['cat','viewer']) {
    e.setKeyboardConfig(size,view);e.triggerWakeDemo();e.lastInputAt=performance.now();e.nextIdleActAt=Infinity;
    e.lastMouseMoveAt=-10000;r.resetHands();tick();
    assert(e.getBoyClockAnchor() !== null, `${size}/${view}：今日次数、时钟与喝水提醒可用`);
    const layout=e.buildDaFeiYuLayout();
    for (const expression of ['idle','blink','shy','happy','angry','privacy']) {
      const expected=artwork.getFrames(expression);
      const calls: {image:CanvasImageSource;args:number[]}[]=[];
      const draw=e.ctx.drawImage;
      e.ctx.drawImage=function(image:CanvasImageSource,...args:number[]){calls.push({image,args});};
      const getExpression=r.getExpression;
      r.getExpression=()=>expression;r.gazeX=0;r.gazeY=0;r.pose.crossEye=0;r.pose.curious=0;
      r.renderBody(e.ctx,performance.now(),layout,0,{arms:false});
      assert(calls.some(c=>c.image===expected.body)&&calls.some(c=>c.image===expected.dog), `${expression}：同一帧绘制匹配的人物和小狗表情`);
      const person=calls.find(c=>c.image===expected.body),dog=calls.find(c=>c.image===expected.dog);
      const geom=r.computeGeom(performance.now(),layout);
      assert(person && dog && Math.abs(dog.args[0]-person.args[0]+4/geom.scaleX)<1e-8 &&
        JSON.stringify(person.args.slice(1))===JSON.stringify(dog.args.slice(1)), `${expression}：小狗随袖根左移4，完整画布比例不变`);
      calls.length=0;r.renderBody(e.ctx,performance.now(),layout,0,{arms:false,companion:false});
      assert(calls.some(c=>c.image===expected.body)&&!calls.some(c=>c.image===expected.dog), `${expression}：可独立隐藏小狗而保留人物`);
      e.ctx.drawImage=draw;r.getExpression=getExpression;
    }
    // Compare registration at the same instant: breathing moves the body with time.
    const registrationAt=performance.now();
    const geom=r.computeGeom(registrationAt,layout),reg=r.getPinkRegistration(registrationAt,layout);
    idleSize ??= { width: geom.drawW, height: geom.drawH };
    assert(geom.drawW === idleSize.width && geom.drawH === idleSize.height,
      `${size}/${view}：键盘配列不改变 Ning 的素材显示尺寸`);
    assert(Math.hypot(reg.shoulders.left.x-geom.sourcePointToWorld({x:318.83,y:869.62}).x,
      reg.shoulders.left.y-geom.sourcePointToWorld({x:318.83,y:869.62}).y)<1e-8, '保留原左肩坐标');
    assert(Math.hypot(reg.shoulders.right.x-geom.sourcePointToWorld({x:660.11,y:869.65}).x,
      reg.shoulders.right.y-geom.sourcePointToWorld({x:660.11,y:869.65}).y)<1e-8, '保留原右肩坐标');
    assert(reg.armShoulders.left.x===reg.shoulders.left.x && reg.armShoulders.left.y===reg.shoulders.left.y &&
      Math.abs(reg.armShoulders.right.x-reg.shoulders.right.x+4*Math.cos(r.bodyTilt))<1e-8 &&
      Math.abs(reg.armShoulders.right.y-reg.shoulders.right.y+4*Math.sin(r.bodyTilt))<1e-8,
      '右袖根保留左移4并随身体旋转，原图肩部坐标与左袖根不动');
    for (const button of ['left','right','middle']) {
      const before=r.bodyTilt;e.onMouseDown(button);tick(1);
      assert(Math.abs(r.bodyTilt-before)<0.005, `${button}：鼠标倾斜平滑进入，不突然跳动`);
      tick(90);assert(r.bodyTilt < -0.03 && r.bodyTilt > -0.066, `${button}：鼠标操作时小幅向鼠标倾斜`);
      if (view === 'cat' && button === 'left') mouseTilts.set(size, Math.abs(r.bodyTilt));
      const mouse=e.buildDaFeiYuLayout();
      assert(Math.hypot(r.leftHand.x-mouse.mouseBtnX,r.leftHand.y-mouse.mouseBtnY-2.5)<.05,
        `${button}：身体倾斜不改变鼠标手心落点`);
      const tilted=r.getPinkRegistration(performance.now(),mouse);
      assert(Math.hypot(tilted.armShoulders.right.x-tilted.shoulders.right.x+4*Math.cos(r.bodyTilt),
        tilted.armShoulders.right.y-tilted.shoulders.right.y+4*Math.sin(r.bodyTilt))<1e-8,
        '倾斜时右袖根与呆米保持同一个旋转偏移');
      e.onMouseUp(button);e.lastMouseMoveAt=-10000;r.resetHands();tick(120);
      assert(Math.abs(r.bodyTilt)<0.0001,'结束鼠标操作后平滑回正');
    }
    // End the mouse phase explicitly: these deterministic ticks intentionally
    // hold performance.now fixed and do not wait out the normal handoff window.
    e.lastMouseMoveAt=-10000;r.resetHands();
    for (const vk of [0x41,0x4c,0x27]) {
      e.onKeyDown(vk,false);tick(90);
      const hand=[r.leftHand,r.rightHand].find(h=>h.heldVks.has(vk));
      const direction=Math.sign(hand.tx-e.buildDaFeiYuLayout().kbCenterX);
      assert(r.bodyTilt*direction>0.0001 && Math.abs(r.bodyTilt)<0.045,
        `${size}/${view}/${vk}：按键方向决定小幅倾斜，长按不丢失倾斜（角度 ${r.bodyTilt}，键位 ${hand.tx}，中心 ${e.buildDaFeiYuLayout().kbCenterX}）`);
      if (Math.abs(hand.tx-layout.kbCenterX)<layout.kbWidth*0.05) {
        assert(Math.abs(r.bodyTilt)<0.005,'靠近键盘中心的按键保持接近直立');
      }
      assert(Math.hypot(hand.x-hand.tx,hand.y-hand.ty-e.buildDaFeiYuLayout().keyboardOffsetY)<.05,
        '单手打字倾斜时手心仍落在原键帽');
      e.onKeyUp(vk);r.resetHands();tick(120);
      assert(Math.abs(r.bodyTilt)<0.0001,'停止打字后平滑回正');
    }
    e.onKeyDown(0x41,false);e.onKeyDown(0x4c,false);tick();
    assert(r.leftHand.heldVks.size===1&&r.rightHand.heldVks.size===1, '双手同时打字仍分别响应');
    for (const hand of [r.leftHand,r.rightHand]) assert(Math.hypot(hand.x-hand.tx,hand.y-hand.ty-e.buildDaFeiYuLayout().keyboardOffsetY)<.05,'手心落在原按键目标');
    assert(Math.abs(r.bodyTilt)<0.026,'双手打字按两手目标平衡倾斜，幅度保持克制');
    e.onKeyUp(0x41);e.onKeyUp(0x4c);
    const order: {layer:string;expression?:string;x?:number}[]=[];
    const dogPart=artwork.drawDogPart,arms=r.renderArms,getExpression=r.getExpression;
    artwork.drawDogPart=function(ctx:CanvasRenderingContext2D,expression:string,x:number,...args:any[]) {
      order.push({layer:args[args.length-1],expression,x});return dogPart.call(this,ctx,expression,x,...args);
    };
    r.renderArms=function(...args:any[]) { if(args[3]==='front')order.push({layer:'sleeves'});return arms.apply(this,args); };
    for(const expression of ['idle','shy','angry']) {
      order.length=0;r.getExpression=()=>expression;e.render();
      const back=order.findIndex(v=>v.layer==='back'),sleeves=order.findIndex(v=>v.layer==='sleeves'),front=order.findIndex(v=>v.layer==='front');
      assert(back>=0 && sleeves>back && front>sleeves, `${expression}：呆米身体、袖子、前爪按顺序绘制`);
      assert(order[back]?.expression===expression && order[front]?.expression===expression && order[back]?.x===order[front]?.x,
        `${expression}：身体与前爪同步表情和位置`);
    }
    for(const expression of ['blink','happy','privacy']) {
      order.length=0;r.getExpression=()=>expression;e.render();
      assert(!order.some(v=>v.layer==='back'||v.layer==='front'), `${expression}：闭眼时隐藏呆米的两个图层`);
    }
    r.getExpression=()=> 'idle';
    order.length=0;e.render({layers:{companion:false}});
    assert(!order.some(v=>v.layer==='back'||v.layer==='front'),'独立隐藏呆米同时隐藏前爪');
    artwork.drawDogPart=dogPart;r.renderArms=arms;r.getExpression=getExpression;
  }
  assert(Math.abs(mouseTilts.get('65')! - mouseTilts.get('macbook')!) < 0.001 &&
    mouseTilts.get('65')! < mouseTilts.get('98')! && mouseTilts.get('98')! < mouseTilts.get('108')!,
    '同宽键盘的鼠标倾斜幅度一致，较宽键盘的倾斜略大');
  r.releaseSprites();assert(r.ningArtwork===null && artwork.dogParts.size===0 && artwork.pawMask===null && r.sleeveTexture===null,
    '切换角色时释放 Ning 素材、前爪、视线与袖子纹理缓存');e.stop();
  return {passed:!failures.length,text:`Ning 分层与坐标：${checks} 项检查，${failures.length} 项失败${failures.length?'\n'+failures.join('\n'):''}`};
}
