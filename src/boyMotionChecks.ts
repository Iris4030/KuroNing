import { KuroCatEngine } from './catEngine';
import type { BoySkinId } from './boySkins';
import { getKeyboardLayout, resolveKeyByVk } from './keyboardLayout';

/** Dev-only regression checks for new human states and the existing input contract. */
export async function runBoyMotionChecks(canvas: HTMLCanvasElement, skin: BoySkinId = 'dafeiyu') {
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
  for (const size of ['65', '108']) for (const orientation of ['cat', 'viewer']) {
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
    assert(e.isCross && reactions.length === 1 && reactions[0] === 'angry', '鼻子小幅慢划一次来回即可触发和发声');
    rubNose([-2, -1, 0, 1, 2, 3, 2, 1, 0, -1, -2, -3]);tick();
    assert(reactions.length === 1, '持续晃动只延长生气，不重复请求叠音');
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
    tick(60);assert(e.isCross && reactions.length === 1 && reactions[0] === 'angry', '下巴小幅慢划一次来回即可触发和发声');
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
      if (skin === 'pink-boy' && image === e.dafeiyu.pinkClosedImage) closedImageDraws++;
      return imageDraw.apply(this, [image, ...args]);
    };
    e.dafeiyu.drawSleeveArm = function(...args: any[]) { extraArms++;return armDraw.apply(this, args); };
    e.dafeiyu.drawRoundHand = function(...args: any[]) { extraHands++;return handDraw.apply(this, args); };
    e.render();e.dafeiyu.drawSleeveArm = armDraw;e.dafeiyu.drawRoundHand = handDraw;e.ctx.drawImage = imageDraw;
    assert(extraArms === 0 && extraHands === 0, skin === 'pink-boy' ? '粉色少年隐私只闭眼，不绘制捂眼或输入手臂' : '清爽少年隐私保留原捂眼素材，不额外绘制手臂');
    if (skin === 'pink-boy') assert(closedImageDraws === 1 && e.dafeiyu.pinkClosedImage.naturalWidth > 0, '粉色少年隐私使用已生成的闭眼素材');
    clean();e.lastInputAt = performance.now() - 21000;e.update(1 / 60, performance.now());
    assert(e.asleep, '空闲自动进入坐姿睡眠');
    clean();e.lastInputAt = performance.now() - 14500;e.update(1 / 60, performance.now());
    assert(e.idleAct?.kind !== 'doze' && e.dozeNod === 0, '空闲不再点头犯困');
    clean();e.lastInputAt = performance.now() - 11000;e.update(1 / 60, performance.now());
    assert(e.idleAct?.kind !== 'yawn' && !e.isCross, '人物空闲不会随机生气或打哈欠');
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
  return { passed: !failures.length, text: `${checks} 项检查，${failures.length} 项失败${failures.length ? '\n' + failures.join('\n') : '。覆盖四种配列与视角组合、状态切换、输入优先级、隐私和小猫回归。'}` };
}

/** Every supported VK must reach a hand in either boy skin, even when an old
 * whale-tail preset is saved. The key geometry is the independent expectation. */
export async function runBoyInputParityChecks(canvas: HTMLCanvasElement) {
  let checks = 0;const failures: string[] = [];
  const assert = (ok: unknown, label: string) => { checks++;if (!ok) failures.push(label); };
  const e: any = new KuroCatEngine(canvas, { embedded: true });
  for (const skin of ['dafeiyu', 'pink-boy'] as const) {
    e.setCatAppearance(skin);await e.dafeiyu.preloadSprites();
    assert(e.catBreed === skin && e.dafeiyu.skin === skin, `${skin}：独立角色与素材选择`);
    for (const size of ['65', '108'] as const) for (const direction of ['cat', 'viewer'] as const) {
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
    e.setCatAppearance(skin === 'pink-boy' ? 'dafeiyu' : 'pink-boy');
    assert(!e.dafeiyu.hasHeldKeys(), `${skin}：切换角色清理旧手部动作`);
  }
  e.stop();e.dafeiyu.releaseSprites();
  return { passed: !failures.length, text: `${checks} 项按键与切换检查，${failures.length} 项失败${failures.length ? '\n' + failures.slice(0, 12).join('\n') : '。两位少年覆盖两种配列、两种视角、全部按键及四种旧尾巴设置。'}` };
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
