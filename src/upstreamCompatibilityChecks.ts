import { KuroCatEngine } from './catEngine';
import { Trackpad, padPosition } from './trackpad';

/** Recovery and contact routing regressions; no artwork or alternate geometry. */
export function runUpstreamCompatibilityChecks(canvas: HTMLCanvasElement) {
  let checks = 0;
  const failures: string[] = [];
  const assert = (condition: unknown, message: string) => { checks++;if (!condition) failures.push(message); };
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-7;
  const pad = new Trackpad();pad.setEnabled(true);
  const points = [{id: 1, x: 0.2, y: 0.3}, {id: 2, x: 0.6, y: 0.7}];
  pad.setContacts(points, 100);
  assert(near(pad.getTarget(100)!.x, 0.4) && near(pad.getTarget(100)!.y, 0.5), '多指操作使用触点中心');
  points[0].x = 1;
  assert(near(pad.getTarget(100)!.x, 0.4), '触点快照不会被外部数组改写');
  pad.setContacts([], 200);
  assert(near(pad.getTarget(300)!.x, 0.4), '抬手后短暂停留，避免跳回中心');
  assert(pad.getTarget(5000) === undefined, '空闲后触点自然回落');
  pad.onPointerMove(0.7, 0.2, 6000);pad.onScroll(120, 6010);
  assert(Number.isFinite(pad.getTarget(6020)?.y), '无原生触点时指针和滚动可接管');
  pad.press({id: 1, x: 0.7, y: 0.4}, 6100);
  assert(near(pad.getTarget(6150)!.y, 0.4), '点击后保持落点');
  pad.setContacts([{id: 3, x: NaN, y: 0.5}, {id: 4, x: 2, y: -3}], 6200);
  assert(pad.points.length === 1 && pad.points[0].x === 1 && pad.points[0].y === 0, '无效触点过滤、边缘坐标夹紧');
  pad.setEnabled(false);
  assert(pad.points.length === 0 && !pad.getTarget(6300) && !pad.clickMark(6300), '关闭后清除触点与点击特效');
  for (const facing of [true, false]) {
    const p = padPosition({id:1,x:0.2,y:0.8}, facing, 80, 40);
    assert(near(p.x, facing ? 24 : -24) && near(p.y, facing ? -12 : 12), '视角只旋转一次');
  }
  for (const skin of ['black', 'outline-boy', 'test-boy']) {
    const engine = new KuroCatEngine(canvas, {embedded: true});
    // Access the actual layout used by the renderer, rather than duplicating its equations.
    const e = engine as any;
    try {
      engine.setCatAppearance(skin);
      for (const layout of ['65', '98', '108', 'macbook'] as const) for (const view of ['cat', 'viewer'] as const) {
        engine.setKeyboardConfig(layout, view);
        engine.setTrackpad(false);
        const before = e.buildDaFeiYuLayout();
        const keyboard = [e.kbCenterX, e.kbCenterY, e.kbWidth, e.kbHeight, e.kbTiltRad].join();
        engine.setTrackpad(true);
        for (const point of [{id:1,x:0.1,y:0.1}, {id:1,x:0.9,y:0.9}]) {
          engine.onTrackpad([point]);
          const target = e.padWorldPoint();
          const actual = e.buildDaFeiYuLayout();
          assert(near(actual.mouseBtnX, target.x) && near(actual.mouseBtnY, target.y), `${skin}/${layout}/${view} 按下时手准确落在触点`);
          assert(near(actual.mouseRestX, target.x) && near(actual.mouseRestY, target.y), `${skin}/${layout}/${view} 未点击时手跟随触点`);
          assert(target.x > 0 && target.x < e.logicalW && target.y > 0 && target.y < e.logicalH, `${skin}/${layout}/${view} 触点留在画面内`);
        }
        // Typing resumes after fingers lift and the existing 320ms mouse handoff expires.
        engine.onTrackpad([]);e.lastMouseMoveAt = performance.now() - 400;
        engine.onKeyDown(0x46, false);engine.onKeyDown(0x4a, false);
        if (skin !== 'black') {
          assert(e.dafeiyu.leftHand.heldVks.size > 0 && e.dafeiyu.rightHand.heldVks.size > 0, `${skin}/${layout}/${view} 松开触控板后双手仍可同时打字`);
        }
        engine.onKeyUp(0x46);engine.onKeyUp(0x4a);
        engine.setTrackpad(false);
        const after = e.buildDaFeiYuLayout();
        assert(near(before.mouseRestX, after.mouseRestX) && near(before.mouseRestY, after.mouseRestY), `${skin}/${layout}/${view} 鼠标默认位置恢复`);
        assert([e.kbCenterX,e.kbCenterY,e.kbWidth,e.kbHeight,e.kbTiltRad].join() === keyboard, `${skin}/${layout}/${view} 键盘与手心落点未移动`);
      }
    } finally { engine.stop();engine.releaseCachedResources(); }
  }
  return {checks, failures, passed: failures.length === 0, text: `上游适配回归：${checks} 项检查，${failures.length} 项失败${failures.length ? '\n'+failures.slice(0,12).join('\n') : ''}`};
}
