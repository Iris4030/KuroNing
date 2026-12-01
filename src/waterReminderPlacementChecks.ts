import { KuroCatEngine } from './catEngine';
import { positionWaterReminder } from './waterReminderLayout';

export async function runWaterReminderPlacementChecks(canvas: HTMLCanvasElement) {
  const e:any=new KuroCatEngine(canvas,{embedded:true});
  let checks=0;const failures:string[]=[];
  const assert=(ok:unknown,message:string)=>{checks++;if(!ok)failures.push(message);};
  const verify=(label:string)=>{
    const anchor=e.getBoyClockAnchor(),viewport=canvas.getBoundingClientRect();
    for(const clockVisible of [true,false]) {
      const p=positionWaterReminder(viewport,anchor,clockVisible);
      assert(p,`${label}：水杯与按钮有可用位置`);if(!p)continue;
      const rects=[{left:p.x,top:p.y,right:p.x+p.width,bottom:p.y+p.height},
        {left:p.x+p.actionsX,top:p.y+p.actionsY,right:p.x+p.actionsX+p.actionsWidth,bottom:p.y+p.actionsY+p.actionsHeight}];
      const obstacles=[...anchor.obstacles,...(clockVisible?[{left:anchor.x,top:anchor.y,right:anchor.x+anchor.size,bottom:anchor.y+anchor.size}]:[])];
      for(const b of rects){
        assert(b.left>=viewport.left&&b.top>=viewport.top&&b.right<=viewport.right&&b.bottom<=viewport.bottom,`${label}：水杯按钮不超出窗口`);
        assert(!obstacles.some(o=>b.left<o.right&&b.right>o.left&&b.top<o.bottom&&b.bottom>o.top),`${label}：不遮挡人物、小狗、键盘和时钟`);
      }
    }
  };
  for(const skin of ['dafeiyu','pink-boy'] as const){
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
  e.stop();e.dafeiyu.releaseSprites();
  return {checks,failures,passed:failures.length===0,text:`水杯位置：${checks} 项检查，${failures.length} 项失败${failures.length?'\n'+failures.slice(0,12).join('\n'):''}`};
}
