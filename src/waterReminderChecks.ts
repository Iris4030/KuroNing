import { WaterReminder, WATER_SNOOZE_MS } from './waterReminder';
import { positionWaterReminder } from './waterReminderLayout';
import type { BoyClockAnchor } from './boyClockLayout';

/** Isolated deadlines/storage; never fast-forward the user's actual reminder. */
export function runWaterReminderChecks() {
  let now=1_000_000,checks=0;
  const failures:string[]=[];
  const assert=(ok:unknown,message:string)=>{checks++;if(!ok)failures.push(message);};
  const records=new Map<string,string>();
  const storage={getItem:(key:string)=>records.get(key)??null,setItem:(key:string,value:string)=>{records.set(key,value);}};
  const restore=()=>new WaterReminder(storage,()=>now);
  let water=restore();
  assert(water.snapshot().phase==='ready'&&water.snapshot().cup==='empty'&&water.snapshot().label==='30:00','初始空杯，等待用户开始');
  water.toggle();assert(water.snapshot().phase==='waiting','开始后进入倒计时');
  now+=29*60_000;assert(!water.tick()&&!water.snapshot().showActions,'未到时间不能提前出现按钮');
  water=restore();assert(water.snapshot().label==='01:00','刷新后继续原截止时间');
  water.toggle();assert(water.snapshot().phase==='paused'&&water.snapshot().remainingMs===60_000,'暂停保留剩余时间');
  now+=60_000;assert(!water.tick(),'暂停期间不触发到点提醒');
  water.toggle();assert(water.snapshot().phase==='waiting','继续恢复倒计时');
  now+=60_000;assert(water.tick()&&water.snapshot().cup==='full'&&water.snapshot().showActions,'到点满杯，出现两个操作');
  assert(!water.tick(),'到点只转换一次');
  water=restore();assert(water.snapshot().phase==='due'&&water.snapshot().cup==='full','刷新保留待喝水满杯');
  water.snooze();
  assert(water.snapshot().phase==='snoozed'&&water.snapshot().cup==='full'&&!water.snapshot().showActions,'稍后保持满杯，暂时收起按钮');
  assert(water.snapshot().remainingMs===300_000&&WATER_SNOOZE_MS===300_000,'稍后严格延后 5 分钟');
  now+=60_000;water.snooze();water.drank();
  assert(water.snapshot().remainingMs===240_000,'重复或过期按钮事件不能延长稍后时间');
  water=restore();assert(water.snapshot().cup==='full'&&water.snapshot().label==='04:00','刷新后保持满杯并继续稍后计时');
  now+=239_999;assert(!water.tick(),'稍后不足 5 分钟不提醒');
  now++;assert(water.tick()&&water.snapshot().showActions,'稍后满 5 分钟再次出现按钮');
  water.drank();assert(water.snapshot().phase==='drank'&&water.snapshot().cup==='empty'&&water.snapshot().label==='30:00'&&!water.snapshot().showActions,'喝了后空杯并显示短暂喝水状态');
  now+=1999;assert(!water.tick()&&water.snapshot().phase==='drank','空杯至少停留两秒');
  now++;assert(!water.tick()&&water.snapshot().phase==='waiting'&&water.snapshot().label==='30:00','两秒后重新开始完整间隔');
  now+=10_000;water.drank();assert(water.snapshot().remainingMs===1_790_000,'重复喝了不会无限重启计时');
  assert(water.setMinutes(45)&&water.snapshot().phase==='ready'&&water.snapshot().label==='45:00','更改间隔后回到未开始状态');
  water.test();assert(water.snapshot().minutes===45&&water.snapshot().remainingMs===5000,'5 秒体验保留正式间隔');
  now+=5000;assert(water.tick()&&water.snapshot().phase==='due','5 秒体验到点触发满杯提醒');
  water.drank();now+=2000;water.tick();assert(water.snapshot().phase==='ready'&&water.snapshot().label==='45:00','体验中的喝水操作恢复原计时设置');
  water.test();water.setEnabled(false);now+=10_000;
  assert(!water.tick()&&!water.snapshot().showActions&&!water.snapshot().enabled,'关闭取消提醒');
  water=restore();assert(!water.snapshot().enabled&&water.snapshot().minutes===45,'关闭与间隔刷新后保留');
  water.test();assert(!water.snapshot().enabled&&water.snapshot().phase==='ready','关闭后体验操作不能重新开启');
  water.setMinutes(30);water.setEnabled(true);assert(water.snapshot().label==='30:00'&&water.snapshot().phase==='ready','重新开启等待用户开始');
  water.toggle();now+=1000;water.setEnabled(true);assert(water.snapshot().remainingMs===1_799_000,'重复开启不重启截止时间');
  assert(!water.setMinutes(0)&&!water.setMinutes(241)&&!water.setMinutes(NaN)&&!water.setMinutes(1.5),'拒绝无效间隔');
  water.reset();water.test();now+=9000;water=restore();assert(water.snapshot().showActions,'页面休眠或刷新后补上已到点提醒');
  const broken=new WaterReminder({getItem:()=>'{broken',setItem:()=>{throw Error('Blocked');}},()=>now);
  assert(broken.snapshot().cup==='empty','损坏或受限存储仍可正常使用');

  const viewport={left:0,top:0,right:420,bottom:440};
  for(const peek of ['none','left','right'] as const)for(const clockVisible of [false,true]) {
    const obstacles=[{left:140,top:70,right:320,bottom:258},{left:295,top:210,right:337,bottom:270},
      ...(peek==='none'?[{left:137,top:312,right:345,bottom:392}]:[])];
    const anchor:BoyClockAnchor={x:peek==='left'?5:369,y:330,size:46,scale:1,peek,obstacles};
    const p=positionWaterReminder(viewport,anchor,clockVisible);
    assert(p,`${peek}/${clockVisible}：有可用水杯位置`);
    if(!p)continue;
    const boxes=[{left:p.x,top:p.y,right:p.x+p.width,bottom:p.y+p.height},
      {left:p.x+p.actionsX,top:p.y+p.actionsY,right:p.x+p.actionsX+p.actionsWidth,bottom:p.y+p.actionsY+p.actionsHeight}];
    for(const b of boxes){
      assert(b.left>=5&&b.top>=5&&b.right<=415&&b.bottom<=435,'水杯和按钮保持在窗口内');
      assert(!anchor.obstacles!.some(o=>b.left<o.right&&b.right>o.left&&b.top<o.bottom&&b.bottom>o.top),'水杯和按钮不挡人物、小狗和键盘');
    }
    const repeated=positionWaterReminder(viewport,anchor,clockVisible);
    assert(JSON.stringify(p)===JSON.stringify(repeated),'空杯与到点复用同一个布局');
  }
  return {checks,failures,passed:failures.length===0,
    text:`喝水提醒：${checks} 项检查，${failures.length} 项失败${failures.length?'\n'+failures.join('\n'):''}`};
}
