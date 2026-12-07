import { KuroCatEngine } from './catEngine';
import { positionWaterReminder } from './waterReminderLayout';
import { positionBoyClock } from './boyClockLayout';

export async function runWaterReminderPlacementChecks(canvas: HTMLCanvasElement) {
  const e:any=new KuroCatEngine(canvas,{embedded:true});
  let checks=0;const failures:string[]=[];
  const assert=(ok:unknown,message:string)=>{checks++;if(!ok)failures.push(message);};
  const verify=(label:string)=>{
    const anchor=e.getBoyClockAnchor(),viewport=canvas.getBoundingClientRect();
    for(const clockVisible of [true,false]) {
      const p=positionWaterReminder(viewport,anchor,clockVisible);
      assert(p,`${label}：水杯与按钮有可用位置`);if(!p)continue;
      assert(Math.abs(p.width - 52 * anchor.scale) < 1e-7, `${label}：水杯严格随人物缩放，不设最小尺寸`);
      assert(Math.abs(p.actionsWidth - 52 * anchor.scale) < 1e-7 && Math.abs(p.actionsHeight - 50 * anchor.scale) < 1e-7,
        `${label}：提醒按钮与水杯使用同一比例`);
      const rects=[{left:p.x,top:p.y,right:p.x+p.width,bottom:p.y+p.height},
        {left:p.x+p.actionsX,top:p.y+p.actionsY,right:p.x+p.actionsX+p.actionsWidth,bottom:p.y+p.actionsY+p.actionsHeight}];
      const obstacles=[...anchor.obstacles,...(clockVisible?[{left:anchor.x,top:anchor.y,right:anchor.x+anchor.size,bottom:anchor.y+anchor.size}]:[])];
      for(const b of rects){
        assert(b.left>=viewport.left&&b.top>=viewport.top&&b.right<=viewport.right&&b.bottom<=viewport.bottom,`${label}：水杯按钮不超出窗口`);
        assert(!obstacles.some(o=>b.left<o.right&&b.right>o.left&&b.top<o.bottom&&b.bottom>o.top),`${label}：不遮挡人物、小狗、键盘和时钟`);
      }
    }
  };
  for(const skin of ['test-boy'] as const){
    e.setCatAppearance(skin);await e.dafeiyu.preloadSprites();
    for(const keyboard of ['65','108'])for(const view of ['cat','viewer'])for(const scale of [.2,.35,.5,.65,1]){
      const label=`${skin}/${keyboard}/${view}/${scale}`;
      e.setKeyboardConfig(keyboard,view);e.setRenderScale(scale);e.setPeekEdge('none');e.setPeekPreview('none');
      e.nextIdleActAt=Infinity;
      for(let i=0;i<100;i++)e.update(1/60,performance.now());verify(label);
      for(const edge of ['left','right'] as const){
        e.setPeekEdge(edge);
        for(let i=0;i<90;i++){e.update(1/60,performance.now());if(i%15===0)verify(`${label}/${edge}/${i}`);}
        e.setPeekEdge('none');for(let i=0;i<90;i++)e.update(1/60,performance.now());
      }
    }
  }
  // Native windows shrink along with the pet. Test the real 20%-150% viewport
  // sizes as well as the large embedded preview used above.
  for (const scale of [.2,.25,.35,.5,.65,1,1.5]) for (const peek of ['none','left','right'] as const) {
    const bounds = (left:number,top:number,right:number,bottom:number) => ({left:left*scale,top:top*scale,right:right*scale,bottom:bottom*scale});
    const viewport=bounds(0,0,420,440), keyboard=bounds(137,312,345,392);
    const head=peek==='none'?bounds(140,70,320,258):peek==='left'?bounds(-20,50,190,260):bounds(230,50,440,260);
    const dog=peek==='none'?bounds(295,210,337,270):peek==='left'?bounds(15,260,65,310):bounds(355,260,405,310);
    const clock=positionBoyClock(viewport,keyboard,head,scale,peek==='none'?0:1,peek==='left'?'left':'right',dog);
    const anchor={...clock,obstacles:[head,dog,...(peek==='none'?[keyboard]:[])]};
    assert(Math.abs(anchor.size - 46 * scale)<1e-7, `${scale}/${peek}：实际小窗口时钟无缩放下限`);
    for(const clockVisible of [true,false]) {
      const p=positionWaterReminder(viewport,anchor,clockVisible);
      assert(p,`${scale}/${peek}：实际缩小窗口仍显示水杯和按钮`);if(!p)continue;
      assert(Math.abs(p.width - 52*scale)<1e-7,`${scale}/${peek}：实际小窗口水杯无缩放下限`);
    }
  }
  e.stop();e.dafeiyu.releaseSprites();
  return {checks,failures,passed:failures.length===0,text:`水杯位置：${checks} 项检查，${failures.length} 项失败${failures.length?'\n'+failures.slice(0,12).join('\n'):''}`};
}
