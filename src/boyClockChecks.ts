import { KuroCatEngine } from './catEngine';

/** Check real rendered coordinates, including scale, canvas offsets and the
 * complete tuck/return animation. No real timer or saved settings are touched. */
export async function runBoyClockChecks(canvas: HTMLCanvasElement) {
  let checks = 0;
  const failures: string[] = [];
  const assert = (ok: unknown, message: string) => { checks++;if (!ok) failures.push(message); };
  const e: any = new KuroCatEngine(canvas, { embedded: true });
  const tick = () => e.update(1 / 60, performance.now());
  const headBounds = () => {
    const rect = canvas.getBoundingClientRect(), head = e.getCatHitZonesLogical().head;
    // Sample the actual ellipse, not the empty corners of its rotated rectangle.
    const points = Array.from({ length: 120 }, (_, i) => e.logicalToCssPoint(
      head.x + Math.cos(i * Math.PI / 60) * head.rx, head.y + Math.sin(i * Math.PI / 60) * head.ry));
    return { left: rect.left + Math.min(...points.map(p => p.x)), right: rect.left + Math.max(...points.map(p => p.x)),
      top: rect.top + Math.min(...points.map(p => p.y)), bottom: rect.top + Math.max(...points.map(p => p.y)) };
  };
  const verify = (label: string) => {
    const clock = e.getBoyClockAnchor(), rect = canvas.getBoundingClientRect(), head = headBounds();
    assert(clock && Math.abs(clock.size - 46 * clock.scale) < 1e-7, `${label}：时钟严格跟随人物比例，不设最小尺寸`);
    assert(clock && clock.x >= rect.left && clock.y >= rect.top &&
      clock.x + clock.size <= rect.right && clock.y + clock.size <= rect.bottom, `${label}：时钟保持在人物窗口内`);
    assert(clock && !(clock.x < head.right && clock.x + clock.size > head.left &&
      clock.y < head.bottom && clock.y + clock.size > head.top), `${label}：时钟不遮挡头部`);
    return clock;
  };
  for (const skin of ['test-boy'] as const) {
    e.setCatAppearance(skin);await e.dafeiyu.preloadSprites();
    for (const layout of ['65', '108']) for (const view of ['cat', 'viewer']) for (const scale of [0.2, 0.35, 0.5, 0.65, 1]) {
      const label = `${skin}/${layout}/${view}/${scale}`;
      e.setKeyboardConfig(layout, view);e.setRenderScale(scale);e.setPeekPreview('none');e.setPeekEdge('none');
      e.onWindowCursor(-1, -1, false);e.nextIdleActAt = Infinity;
      for (let i = 0; i < 100; i++) tick();
      const normal = verify(label), keyboard = e.getKeyboardClientBounds();
      assert(normal.x >= keyboard.right + 3 * normal.scale || normal.y + normal.size <= keyboard.top - 3 * normal.scale,
        `${label}：普通状态在键盘右侧，极小缩放时也不挡键帽`);
      for (const edge of ['left', 'right'] as const) {
        e.setPeekEdge(edge);
        for (let i = 0; i < 90; i++) { tick();if (i % 6 === 0) verify(`${label}/${edge}/过渡${i}`); }
        const clock = verify(`${label}/${edge}`), head = headBounds(), rect = canvas.getBoundingClientRect();
        assert(clock.peek === edge && (edge === 'left' ? clock.x < rect.left + rect.width / 2 : clock.x > rect.left + rect.width / 2),
          `${label}/${edge}：时钟随人物来到正确侧边`);
        const inset = edge === 'left' ? clock.x - rect.left : rect.right - clock.x - clock.size;
        assert(Math.abs(inset - 5) < 0.1, `${label}/${edge}：按用户标记贴齐窗口侧边`);
        const dog = e.dafeiyu.getCompanionCorners(performance.now(), e.buildDaFeiYuLayout())
          .map((p: { x: number; y: number }) => e.logicalToCssPoint(p.x, p.y));
        const dogBounds = { left: rect.left + Math.min(...dog.map((p: { x: number }) => p.x)),
          right: rect.left + Math.max(...dog.map((p: { x: number }) => p.x)),
          top: rect.top + Math.min(...dog.map((p: { y: number }) => p.y)),
          bottom: rect.top + Math.max(...dog.map((p: { y: number }) => p.y)) };
        assert(!(clock.x < dogBounds.right && clock.x + clock.size > dogBounds.left &&
          clock.y < dogBounds.bottom && clock.y + clock.size > dogBounds.top), `${label}/${edge}：不遮挡肩上小狗`);
        assert(clock.y >= head.bottom && clock.y - Math.max(head.bottom, dogBounds.bottom) < 24,
          `${label}/${edge}：贴近人物或小狗下方`);
        e.setPeekEdge('none');
        for (let i = 0; i < 90; i++) { tick();if (i % 6 === 0) verify(`${label}/${edge}/返回${i}`); }
        const returned = verify(`${label}/${edge}/返回`);
        assert(Math.hypot(returned.x - normal.x, returned.y - normal.y) < 1, `${label}：回到原键盘旁位置`);
      }
    }
  }
  e.setCatAppearance('black');assert(e.getBoyClockAnchor() === null, '原小猫不增加少年时钟');
  e.stop();e.dafeiyu.releaseSprites();
  return { passed: failures.length === 0, checks, failures,
    text: `时钟定位：${checks} 项检查，${failures.length} 项失败${failures.length ? '\n' + failures.slice(0, 12).join('\n') : '。覆盖左右贴边、过渡、缩放、两种配列和视角。'}` };
}
