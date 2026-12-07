import { KuroCatEngine } from './catEngine';
import { hasBoyTools } from './boySkins';
import { positionWaterReminder } from './waterReminderLayout';

/** Exercise the preview camera without resizing its canvas or saved preferences. */
export async function runFixedViewportChecks(canvas: HTMLCanvasElement) {
  let checks = 0;
  const failures: string[] = [];
  const assert = (ok: unknown, message: string) => { checks++;if (!ok) failures.push(message); };
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
  const e: any = new KuroCatEngine(canvas, { fitToViewport: false });
  const settle = () => { for (let i=0;i<100;i++) e.update(1/60,performance.now()); };
  try {
    for (const skin of ['outline-boy','test-boy']) {
      e.setCatAppearance(skin);await e.dafeiyu.preloadSprites();
      e.nextIdleActAt = Infinity;
      for (const layout of ['65','108']) for (const view of ['cat','viewer']) {
        e.setKeyboardConfig(layout,view);e.setPeekEdge('none');e.setRenderScale(1);e.resize();settle();
        const viewport=canvas.getBoundingClientRect(), dimensions=[canvas.width,canvas.height];
        const baseKeyboard=e.getKeyboardClientBounds();
        for (const scale of [.2,.25,.5,.65,1,1.5]) {
          const label=`${skin}/${layout}/${view}/${scale}`;
          e.setPeekEdge('none');e.setRenderScale(scale);e.resize();settle();
          const keyboard=e.getKeyboardClientBounds(), current=canvas.getBoundingClientRect();
          assert(current.width===viewport.width&&current.height===viewport.height&&
            canvas.width===dimensions[0]&&canvas.height===dimensions[1],`${label}：画布尺寸固定`);
          assert(near(keyboard.width,baseKeyboard.width*scale)&&near(keyboard.height,baseKeyboard.height*scale),
            `${label}：键盘随画面元素缩放，150% 也继续放大`);
          for (const peek of ['none','left','right'] as const) {
            e.setPeekEdge(peek);settle();
            const head=e.getCatHitZonesLogical().head, point=e.logicalToCssPoint(head.x,head.y);
            const logical=e.clientToLogical(viewport.left+point.x,viewport.top+point.y);
            assert(logical&&near(logical.x,head.x)&&near(logical.y,head.y),`${label}/${peek}：光标坐标与绘制一致`);
            if (peek!=='none') assert(peek==='left'?point.x<viewport.width/2:point.x>viewport.width/2,
              `${label}/${peek}：缩小后仍在正确画布边缘探头`);
            if (!hasBoyTools(skin)) {
              assert(e.getBoyClockAnchor()===null,`${label}/${peek}：精简角色不增加组件`);continue;
            }
            const clock=e.getBoyClockAnchor(), expectedScale=scale*viewport.width/window.innerWidth;
            assert(near(clock.size,46*expectedScale),`${label}/${peek}：时钟同比缩放`);
            if (scale<=1) {
              assert(clock.x>=viewport.left&&clock.y>=viewport.top&&clock.x+clock.size<=viewport.right&&clock.y+clock.size<=viewport.bottom,
                `${label}/${peek}：时钟在固定框内`);
              for(const shown of [false,true]) {
                const cup=positionWaterReminder(viewport,clock,shown);
                assert(cup&&near(cup.width,52*expectedScale),`${label}/${peek}/${shown}：水杯可见且同比缩放`);
              }
            }
          }
        }
      }
    }
  } finally { e.stop();e.releaseCachedResources(); }
  return { checks,failures,passed:failures.length===0,
    text:`固定框预览：${checks} 项检查，${failures.length} 项失败${failures.length?'\n'+failures.slice(0,12).join('\n'):''}` };
}
