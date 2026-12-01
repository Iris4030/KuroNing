// Interactive B skin playground. Development also runs the rendering/input checks.
import { KuroCatEngine } from '../../src/catEngine';
import { boyReactionSound } from '../../src/boyReactionSound';
window.addEventListener('pointerdown', () => boyReactionSound.unlock(), { capture: true });
window.addEventListener('keydown', () => boyReactionSound.unlock(), { capture: true });
import { getKeyboardLayout, resolveKeyByVk } from '../../src/keyboardLayout';
import { keyboardEventToVk } from './webKeyMap';
import { DailyTypingCounter, dailyTypingCounter, dailyTypingDisplay } from '../../src/dailyTypingCounter';
import { CountdownTimer } from '../../src/countdownTimer';
import { CountdownClock } from './countdownClock';
import { setupHeadphonePreview } from './headphonePreview';
import { usesHeadphoneOutput } from '../../src/headphoneOutput';

const canvas = document.querySelector<HTMLCanvasElement>('#preview')!;
const scratch = document.querySelector<HTMLCanvasElement>('#scratch')!;
const layout = document.querySelector<HTMLSelectElement>('#layout')!;
const orient = document.querySelector<HTMLSelectElement>('#orient')!;
const status = document.querySelector('#status')!;
const activity = document.querySelector('#activity')!;
const pressed = new Set<number>();
let engine: any;
let state = 'idle';
let live = false;
let poseRequest = 0;
let countdownClock: CountdownClock | null = null;
let headphonesRequested = false;
let checks = 0;
const failures: string[] = [];
const assert = (v: boolean, message: string) => { checks++; if (!v) failures.push(message); };
const close = (a: number, b: number) => Math.abs(a - b) < 0.001;

function create(target: HTMLCanvasElement, size = layout.value, direction = orient.value): any {
  const e: any = new KuroCatEngine(target, { embedded: true });
  e.showKeyBubbles = false;
  e.setCatAppearance('dafeiyu');
  if(target===canvas) {
    e.addRenderListener(()=>countdownClock?.reposition());
    e.setHeadphones(headphonesRequested);
    e.onBoyReaction = (reaction: 'angry' | 'cross-eye') => boyReactionSound.play(reaction);
  }
  e.setKeyboardConfig(size, direction);
  e.lastMouseMoveAt = -10000;
  return e;
}
function settle(e: any, count = 40) {
  for (let i = 0; i < count; i++) { e.update(1 / 60, performance.now()); e.render(); }
}
async function show(next: string) {
  const request = ++poseRequest;
  state = next; live = false;
  engine?.stop();
  pressed.clear();
  document.querySelector('#live')?.classList.remove('active');
  engine = create(canvas);
  engine.render();
  const pendingEngine=engine;
  await pendingEngine.dafeiyu.preloadSprites();
  if(request!==poseRequest)return;
  if (next === 'left' || next === 'right' || next === 'both') {
    const keys = getKeyboardLayout(layout.value as any).keys;
    const sideKey = (side: string) => keys.filter(k => side === 'left' ? engine.getKeyWorldCenter(k).x < engine.kbCenterX : engine.getKeyWorldCenter(k).x >= engine.kbCenterX).sort((a,b) => Math.abs(engine.getKeyWorldCenter(b).x-engine.kbCenterX)-Math.abs(engine.getKeyWorldCenter(a).x-engine.kbCenterX))[0];
    if (next !== 'right') engine.onKeyDown(sideKey('left').vkCodes[0], false);
    if (next !== 'left') engine.onKeyDown(sideKey('right').vkCodes[0], false);
  }
  if (next === 'mouse' || next === 'leftclick' || next === 'rightclick' || next === 'combo') {
    engine.onGlobalMouseMove(0.15, 0.7);
    if (next === 'leftclick' || next === 'combo') engine.onMouseDown('left');
    if (next === 'rightclick') engine.onMouseDown('right');
    if (next === 'combo') engine.onKeyDown(0x0d, false);
  }
  if (next === 'space') engine.onKeyDown(0x20, false);
  if (next === 'enter') engine.onKeyDown(0x0d, false);
  if (next === 'privacy') engine.setPrivacyMode(true);
  settle(engine);
  if (next === 'blink') engine.dafeiyu.blinkUntil = performance.now() + 100000;
  if (next === 'shy') { engine.dafeiyu.moodTier = 1; engine.dafeiyu.moodChangedAt = performance.now(); }
  if (next === 'happy') engine.petEnergy = 0.8;
  settle(engine, 2);
  countdownClock?.reposition();
  activity.textContent = next === 'privacy' ? '隐私模式：键帽和输入内容已隐藏' : '固定姿势预览；点击「实际操作」即可测试键鼠';
  document.querySelectorAll<HTMLButtonElement>('[data-state]').forEach(b => b.classList.toggle('active', b.dataset.state === next));
}
const states = { idle:'待机', blink:'眨眼', shy:'害羞', happy:'开心', left:'左手远端键', right:'右手远端键', both:'双手按住', space:'空格', enter:'回车', mouse:'鼠标移动', leftclick:'鼠标左键', rightclick:'鼠标右键', combo:'鼠标＋回车', privacy:'隐私捂眼' };
for (const [key, label] of Object.entries(states)) {
  const btn = document.createElement('button'); btn.textContent = label; btn.dataset.state = key;
  btn.onclick = () => { void show(key); }; document.querySelector('#states')!.append(btn);
}
function releaseInput() {
  for(const vk of pressed) engine?.onKeyUp(vk);
  pressed.clear();
  engine?.onMouseUp('left');engine?.onMouseUp('right');engine?.onMouseUp('middle');
}
function enableLive() {
  if(!engine)return;
  poseRequest++;
  releaseInput();live=true;
  engine.setPrivacyMode(false);
  engine.showKeyBubbles=true;
  document.querySelector('#live')?.classList.add('active');
  document.querySelectorAll('[data-state]').forEach(b=>b.classList.remove('active'));
  activity.textContent='实际操作已开启：敲键盘、移动和点击鼠标，或在人物头发上来回轻划抚摸';
  engine.start();canvas.focus();
}
layout.onchange=orient.onchange=()=>{
  if(live){releaseInput();engine.setKeyboardConfig(layout.value,orient.value);engine.resize();canvas.focus();}
  else void show(state);
  countdownClock?.reposition();
};
document.querySelector<HTMLButtonElement>('#live')!.onclick=enableLive;
document.querySelector<HTMLSelectElement>('#count-position')!.onchange=e=>{
  dailyTypingDisplay.position=(e.target as HTMLSelectElement).value==='bubble'?'bubble':'below';
  engine.render();
};
document.querySelector<HTMLButtonElement>('#pet-demo')!.onclick=()=>{
  if(!engine)return;
  enableLive();engine.triggerHappyDemo(3500);
  activity.textContent='抚摸示范：人物与小狗同步闭眼笑，飘出黄色爱心和音符；可同时测试键鼠';
};
window.addEventListener('keydown', e=>{
  if(!live||e.metaKey)return;
  const target=e.target as HTMLElement|null;
  if(target?.closest('input,select,textarea,summary')||target?.isContentEditable)return;
  if(target?.closest('button')&&(e.code==='Space'||e.code==='Enter'))return;
  const vk=keyboardEventToVk(e);
  if(vk!==null){e.preventDefault();
    if(engine.privacyMode){engine.onPrivacyTyping();activity.textContent='隐私模式：已隐藏按键内容';return;}
    pressed.add(vk);engine.onKeyDown(vk,e.repeat);
    dailyTypingCounter.record(e.repeat);
    activity.textContent=`键盘已响应：${e.code} · 今日 ${dailyTypingCounter.getToday().toLocaleString()} 次`;}
});
window.addEventListener('keyup',e=>{const vk=keyboardEventToVk(e);if(vk!==null){pressed.delete(vk);engine?.onKeyUp(vk);}});
window.addEventListener('blur',releaseInput);
canvas.addEventListener('pointermove',e=>{
  if(!live)return;const r=canvas.getBoundingClientRect();
  const pt=engine.clientToLogical(e.clientX,e.clientY);
  const size=engine.getLogicalSize();
  const overHead=!!pt&&!engine.privacyMode&&engine.dafeiyu.hitTestHead(pt.x,pt.y,performance.now(),engine.buildDaFeiYuLayout());
  if(pt)engine.onWindowCursor(pt.x/size.w,pt.y/size.h,overHead);
  canvas.classList.toggle('petting',overHead);
  if(overHead)activity.textContent='在头发上来回轻划：人物和小狗会一起闭眼笑，出现黄色爱心和音符';
  else engine.onGlobalMouseMove((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height);
});
canvas.addEventListener('pointerleave',()=>{
  canvas.classList.remove('petting');engine?.onWindowCursor(-1,-1,false);
});
canvas.addEventListener('pointerdown',e=>{
  if(!live)return;canvas.focus();
  const button=e.button===2?'right':e.button===1?'middle':'left';
  engine.onMouseDown(button);activity.textContent=button==='right'?'鼠标右键已响应':button==='middle'?'鼠标中键已响应':'鼠标左键已响应';
});
window.addEventListener('pointerup',e=>engine?.onMouseUp(e.button===2?'right':e.button===1?'middle':'left'));
canvas.addEventListener('contextmenu',e=>e.preventDefault());

countdownClock=new CountdownClock({
  getAnchor:()=>engine?.getBoyClockAnchor() ?? null,
  onFinish:()=>{engine?.triggerHappyDemo(2400);engine?.render();},
  onPointerAction:()=>canvas.focus(),
});
setupHeadphonePreview(active=>{
  const changed=headphonesRequested!==active;
  headphonesRequested=active;engine?.setHeadphones(active);
  if(changed&&engine&&!live){
    for(let i=0;i<30;i++)engine.headsetSpring.step(active?1:0,1/60);
    engine.render();
  }
});
document.querySelector('#headphone-mode')!.addEventListener('change',()=>canvas.focus());
window.addEventListener('resize',()=>{
  if(engine&&!live){engine.resize();engine.render();}
  countdownClock?.reposition();
});

async function runChecks() {
  const e = create(scratch);
  e.render();
  await e.dafeiyu.preloadSprites();
  const sprites = Object.values(e.dafeiyu.sprites) as any[];
  await Promise.all(sprites.map(img => img.image.decode()));
  assert(sprites.length === 5 && sprites.every(i=>i.image.naturalWidth>0), '角色表情素材加载');
  let keyCount=0;
  for(const size of ['65','108']) for(const direction of ['cat','viewer']) {
    e.setKeyboardConfig(size,direction);
    const bodyLayout=e.buildDaFeiYuLayout(),bodyGeom=e.dafeiyu.computeGeom(performance.now(),bodyLayout);
    const chin=bodyGeom.spritePointToWorld(0.5,0.54);
    assert(bodyLayout.kbCenterY-bodyLayout.kbHeight*0.36-chin.y>90,'B 身形的胸腹保留足够可见高度');
    for(const mode of ['off','custom','edge','smart']) {
      e.setTailKeyConfig(mode,['enter','space','np_ent']);
      for(const key of getKeyboardLayout(size as any).keys) for(const vk of key.vkCodes) {
        e.dafeiyu.resetHands(); e.lastMouseMoveAt=-10000;
        e.onKeyDown(vk,false);
        const hand=[e.dafeiyu.leftHand,e.dafeiyu.rightHand].find(h=>h.heldVks.has(vk));
        const pt=e.getKeyWorldCenter(resolveKeyByVk(vk,size as any));
        assert(!!hand && close(hand.tx,pt.x) && close(hand.ty,pt.y), `${size}/${direction}/${mode}/${key.id}: 按键分配`);
        assert(e.catTail.heldVks.size===0, '少年不分配尾巴按键');
        e.onKeyUp(vk); assert(!e.dafeiyu.leftHand.heldVks.size&&!e.dafeiyu.rightHand.heldVks.size,'松键清理'); keyCount++;
      }
    }
    e.dafeiyu.resetHands(); e.onKeyDown(0x41,false);e.onKeyDown(0x53,false);
    const hand=[e.dafeiyu.leftHand,e.dafeiyu.rightHand].find(h=>h.heldVks.has(0x53));
    e.onKeyUp(0x53); const pt=e.getKeyWorldCenter(resolveKeyByVk(0x41,size as any));
    assert(hand.heldVks.has(0x41)&&close(hand.tx,pt.x),'松开后回到仍按住的键');e.onKeyUp(0x41);
    e.onKeyDown(0x41,false); e.onMouseDown('left');
    assert(e.dafeiyu.rightHand.heldVks.has(0x41)&&!e.dafeiyu.leftHand.heldVks.size,'鼠标＋按住键');e.onKeyUp(0x41);e.onMouseUp('left');
    e.setPrivacyMode(true);e.onKeyDown(0x41,false);
    assert(!e.dafeiyu.leftHand.heldVks.size&&!e.dafeiyu.rightHand.heldVks.size,'隐私按键阻断');
    const ctx=e.ctx;let bodyCount=0,armCount=0;const original=ctx.drawImage.bind(ctx);
    const armOriginal=e.dafeiyu.drawSleeveArm;
    e.dafeiyu.drawSleeveArm=function(...args:any[]){armCount++;return armOriginal.apply(this,args);};
    ctx.drawImage=(img:any,...args:any[])=>{const f=e.dafeiyu.sprites.privacy;
      if(args[0]===f.x&&args[1]===f.y)bodyCount++;
      return original(img,...args);};
    e.render();assert(bodyCount===1&&armCount===0,'隐私只绘制专用贴图');ctx.drawImage=original;e.dafeiyu.drawSleeveArm=armOriginal;e.setPrivacyMode(false);
    e.onKeyDown(0x41,false); e.setKeyboardConfig(size,direction==='cat'?'viewer':'cat');
    assert(!e.dafeiyu.leftHand.heldVks.size&&!e.dafeiyu.rightHand.heldVks.size,'切视角清理旧坐标');
  }
  // Continuous sleeves draw no detached limb images. Small round hands keep
  // their size at close/far targets and land on the actual keyboard/mouse point.
  e.setCatAppearance('dafeiyu');e.setKeyboardConfig('65','cat');e.lastMouseMoveAt=-10000;
  for(const target of [{x:101,y:101},{x:60,y:340},{x:490,y:380}]) for(const side of ['left','right']) {
    const ctx=e.ctx;const originalImage=ctx.drawImage.bind(ctx);const originalEllipse=ctx.ellipse.bind(ctx);
    let imageCount=0,roundHands=0;
    ctx.drawImage=(...args:any[])=>{imageCount++;return originalImage(...args);};
    ctx.ellipse=(...args:any[])=>{
      const point=ctx.getTransform().transformPoint({x:args[0],y:args[1]});
      assert(close(point.x,target.x)&&close(point.y,target.y),'圆手到达实际目标');
      assert(args[2]>=9&&args[2]<=13&&args[3]>=9&&args[3]<=13,'圆手尺寸不随手臂长度变化');
      roundHands++;return originalEllipse(...args);
    };
    e.dafeiyu.drawSleeveArm(ctx,100,100,target.x,target.y,side,0,true);
    assert(imageCount===0&&roundHands===1,'连续袖子没有大小臂拼接贴图');
    ctx.drawImage=originalImage;ctx.ellipse=originalEllipse;
  }
  // Check the body's drawn shoulder against the actual sleeve anchor in every expression.
  e.dafeiyu.bodyBob=0.9;e.dafeiyu.bodyTilt=0.045;
  for(const expression of ['idle','blink','shy','happy']) {
    e.dafeiyu.moodTier=expression==='shy'?1:expression==='happy'?2:0;
    e.dafeiyu.blinkUntil=expression==='blink'?performance.now()+1000:0;
    const ctx=e.ctx;const original=ctx.drawImage.bind(ctx);let bodyMatrix=new DOMMatrix();let rectangle:number[]=[];
    const shoulders:any={};const originalArm=e.dafeiyu.drawSleeveArm;
    e.dafeiyu.drawSleeveArm=function(...args:any[]){shoulders[args[5]]={x:args[1],y:args[2]};return originalArm.apply(this,args);};
    ctx.drawImage=(img:any,...args:any[])=>{
      if(img===e.dafeiyu.sprites.idle.image){bodyMatrix=ctx.getTransform();rectangle=args.slice(4);}
      return original(img,...args);};
    e.dafeiyu.renderBody(ctx,performance.now(),e.buildDaFeiYuLayout());
    for(const side of ['left','right']){
      const point=bodyMatrix.transformPoint({x:rectangle[0]+rectangle[2]*(side==='left'?0.33:0.67),y:rectangle[1]+rectangle[3]*0.65});
      assert(close(point.x,shoulders[side].x)&&close(point.y,shoulders[side].y),expression+' 表情与身体压缩保持肩膀连接');
    }
    ctx.drawImage=original;e.dafeiyu.drawSleeveArm=originalArm;
  }
  // The old anchor was in translucent padding. Check the actual image pixels,
  // not only that the body and sleeve use the same mathematical coordinate.
  const mask=document.createElement('canvas');const frame=e.dafeiyu.sprites.idle;
  mask.width=frame.w;mask.height=frame.h;
  const maskCtx=mask.getContext('2d',{willReadFrequently:true})!;
  maskCtx.drawImage(frame.image,frame.x,frame.y,frame.w,frame.h,0,0,frame.w,frame.h);
  const pixels=maskCtx.getImageData(0,0,frame.w,frame.h).data;
  for(const x of [0.33,0.67]) {
    let covered=0,total=0;
    for(let dy=-26;dy<=26;dy++)for(let dx=-26;dx<=26;dx++){
      if(dx*dx+dy*dy>26*26)continue;
      const px=Math.round(x*frame.w)+dx,py=Math.round(0.65*frame.h)+dy;
      total++;if(pixels[(py*frame.w+px)*4+3]>220)covered++;
    }
    assert(covered/total>0.99,'整片袖根藏在不透明衬衫内');
  }
  // Foreground sleeves must not paint a new cap over the original shirt pixels.
  for(const tilt of [-0.10,0,0.045]) {
    e.dafeiyu.bodyTilt=tilt;
    const now=performance.now(),config=e.buildDaFeiYuLayout(),ctx=e.ctx;
    e.dafeiyu.renderBody(ctx,now,config);
    const geom=e.dafeiyu.computeGeom(now,config);
    const roots=[0.33,0.67].map(x=>geom.spritePointToWorld(x,0.65));
    const before=roots.map(p=>ctx.getImageData(Math.round(p.x)-5,Math.round(p.y)-5,11,11).data);
    e.dafeiyu.renderForeground(ctx,0,now,config);
    roots.forEach((p,i)=>{
      const after=ctx.getImageData(Math.round(p.x)-5,Math.round(p.y)-5,11,11).data;
      assert(before[i].every((value:number,k:number)=>value===after[k]),'侧倾时袖根仍由原衬衫完整遮挡');
    });
  }
  // The shoulder decoration shares the body matrix; facial states never move
  // its paws, and its drawing does not participate in keyboard/mouse targeting.
  const dogFrames={idle:15,blink:606,happy:1197,shy:15,privacy:606};
  e.dafeiyu.resetHands();e.petEnergy=0;
  for(const tilt of [-0.10,0,0.045])for(const [expression,frameX] of Object.entries(dogFrames)){
    e.dafeiyu.bodyTilt=tilt;e.dafeiyu.moodTier=expression==='shy'?1:expression==='happy'?2:0;
    e.dafeiyu.blinkUntil=expression==='blink'?performance.now()+1000:0;
    const now=performance.now(),config={...e.buildDaFeiYuLayout(),privacyMode:expression==='privacy',petEnergy:0};
    const ctx=e.ctx,original=ctx.drawImage.bind(ctx);let dogCount=0;
    ctx.drawImage=(img:any,...args:any[])=>{
      if(img===e.dafeiyu.dogImage){
        dogCount++;assert(args[0]===frameX,'小狗与人物共用表情状态：'+expression);
        const paw=ctx.getTransform().transformPoint({x:args[4]+args[6]*0.32,y:args[5]+args[7]*0.91});
        const expected=e.dafeiyu.computeGeom(now,config).spritePointToWorld(0.75,0.69);
        assert(close(paw.x,expected.x)&&close(paw.y,expected.y),'小狗爪子随身体倾斜和压缩保持趴肩');
      }
      return original(img,...args);
    };
    e.dafeiyu.renderBody(ctx,now,config);ctx.drawImage=original;
    assert(dogCount===1,'各表情只绘制一只小狗');
    const head=e.dafeiyu.computeGeom(now,config).spritePointToWorld(0.5,0.3);
    assert(e.dafeiyu.hitTestHead(head.x,head.y,now,config),'抚摸区域随人物移动');
    assert(!e.dafeiyu.hitTestHead(config.mouseBtnX,config.mouseBtnY,now,config),'鼠标区域不会被识别为抚摸');
  }
  e.dafeiyu.moodTier=0;e.dafeiyu.blinkUntil=0;
  e.petEnergy=0;e.onWindowCursor(-1,-1,false);
  const petNow=performance.now(),petArea=e.buildDaFeiYuLayout(),petHead=e.dafeiyu.computeGeom(petNow,petArea).spritePointToWorld(0.5,0.25);
  const logical=e.getLogicalSize();
  for(const dx of [-18,18,-18,18,-18])e.onWindowCursor((petHead.x+dx)/logical.w,petHead.y/logical.h,true);
  assert(e.petEnergy>0.25,'头部来回抚摸可以触发同步开心');
  e.onWindowCursor(-1,-1,false);e.petEnergy=0;
  for(const size of ['65','108'])for(const direction of ['cat','viewer']){
    e.setKeyboardConfig(size,direction);e.dafeiyu.resetHands();
    const now=performance.now(),config={...e.buildDaFeiYuLayout(),petEnergy:0.8,mouseActiveAt:-10000};
    config.cursor=e.dafeiyu.computeGeom(now,config).spritePointToWorld(0.5,0.3);
    const point=e.getKeyWorldCenter(resolveKeyByVk(0x0d,size as any));
    e.dafeiyu.onKeyDown(0x0d,point,config,false);
    for(let i=0;i<50;i++)e.dafeiyu.updateHands(1/60,now,config);
    const hand=[e.dafeiyu.leftHand,e.dafeiyu.rightHand].find(h=>h.heldVks.has(0x0d));
    assert(close(hand.x,point.x)&&close(hand.y,point.y+config.keyboardOffsetY),'抚摸后的开心表情不抢占按键动作');
    config.mouseLeft=true;
    for(let i=0;i<50;i++)e.dafeiyu.updateHands(1/60,now,config);
    assert(close(e.dafeiyu.leftHand.x,config.mouseBtnX)&&close(e.dafeiyu.leftHand.y,config.mouseBtnY+2.5),'抚摸后的开心表情不抢占鼠标点击');
  }
  e.dafeiyu.resetHands();
  const now=performance.now(),petConfig={...e.buildDaFeiYuLayout(),privacyMode:false,petEnergy:0.8};
  e.dafeiyu.particles=[];e.dafeiyu.nextParticleAt=0;e.dafeiyu.nextParticleKind='heart';
  e.dafeiyu.update(1/60,now,petConfig);e.dafeiyu.update(1/60,now+250,petConfig);
  assert(e.dafeiyu.particles.some((p:{kind:string})=>p.kind==='heart')&&e.dafeiyu.particles.some((p:{kind:string})=>p.kind==='note'),'抚摸同时产生爱心和音符');
  const text=e.ctx.fillText.bind(e.ctx);const symbols:string[]=[];
  e.ctx.fillText=(value:string,...args:any[])=>{
    if(value==='♥\uFE0E'||value==='♫')assert(e.ctx.fillStyle==='#ffd35a','抚摸粒子为黄色');
    symbols.push(value);return text(value,...args);
  };
  e.dafeiyu.renderForeground(e.ctx,1/60,now,petConfig);e.ctx.fillText=text;
  assert(symbols.includes('♥\uFE0E')&&symbols.includes('♫'),'使用可着色的爱心和音符，不绘制蓝色表情');
  // Isolated storage/clock: preview examples and regression keys never add to
  // the user's real daily count. Verify reload, repeat filtering and midnight.
  const records=new Map<string,string>();let clock=new Date(2026,10,29,23,59,59).getTime();
  const storage={getItem:(key:string)=>records.get(key)??null,setItem:(key:string,value:string)=>{records.set(key,value);}};
  const counter=new DailyTypingCounter(storage,()=>clock);
  counter.record(false);counter.record(true);counter.record(false);counter.flush();
  assert(counter.getToday()===2,'今日计数不包含长按重复');
  const restored=new DailyTypingCounter(storage,()=>clock);
  assert(restored.getToday()===2,'今日计数刷新后保留');
  clock+=2000;assert(restored.getToday()===0,'本地午夜切换到新一天');
  restored.record(false);restored.flush();
  assert(restored.getToday()===1&&records.size===1,'只保留当天总数，不累计历史明细');
  const timerRecords=new Map<string,string>();let timerNow=100000;
  const timerStore={getItem:(key:string)=>timerRecords.get(key)??null,setItem:(key:string,value:string)=>{timerRecords.set(key,value);}};
  const timer=new CountdownTimer(timerStore,()=>timerNow);
  assert(timer.snapshot().label==='45:00','闹钟默认45分钟');
  timer.start(5000);timerNow+=1250;
  assert(timer.snapshot().label==='00:04','倒计时按实际截止时间计算');
  timer.pause();const paused=timer.snapshot().remainingMs;timerNow+=60000;
  assert(timer.snapshot().remainingMs===paused&&timer.snapshot().phase==='paused','暂停不消耗剩余时间');
  const resumed=new CountdownTimer(timerStore,()=>timerNow);
  assert(resumed.snapshot().phase==='paused'&&resumed.snapshot().remainingMs===paused,'刷新保留暂停状态');
  resumed.start();timerNow+=paused;
  assert(resumed.tick()&&resumed.snapshot().phase==='finished'&&resumed.snapshot().label==='00:00','时间到触发提醒');
  assert(!resumed.tick(),'到点只触发一次');
  resumed.reset();resumed.start(5000);timerNow+=4500;resumed.pause();
  const nearEnd=new CountdownTimer(timerStore,()=>timerNow);
  assert(nearEnd.snapshot().phase==='paused'&&nearEnd.snapshot().remainingMs===500,'刷新保留不足1秒的暂停时间');
  resumed.setEnabled(false);timerNow+=3600000;
  assert(!resumed.tick()&&!resumed.snapshot().enabled&&resumed.snapshot().phase==='idle','关闭后停止计时且不产生迟到提醒');
  resumed.setEnabled(true);resumed.start();
  const running=new CountdownTimer(timerStore,()=>timerNow);timerNow+=45*60000+2000;
  assert(running.tick()&&running.snapshot().label==='00:00','后台延迟和刷新不会导致倒计时漂移');
  assert(!running.setDuration(NaN)&&!running.setDuration(0)&&!running.setDuration(Infinity),'拒绝无效时长');
  assert(running.setDuration(25*60000)&&running.snapshot().label==='25:00','可以重新设定倒计时时长');
  for(const [deviceName,dataSource,transport,expected] of [
    ['AirPods Pro',null,'blue',true],['Headphones',null,'bltn',true],
    ['MacBook Pro Speakers','Headphones','bltn',true],['USB Headset',null,'usb ',true],
    ['Sony WH-1000XM5',null,'blue',true],['Beats Pill',null,'blue',false],
    ['Bluetooth Speaker',null,'blue',false],['MacBook Pro扬声器',null,'bltn',false],
    ['Extended Audio Recording Plug-in',null,'usb ',null],['ZoomAudioDevice',null,'virt',null],
    ['USB Audio DAC',null,'usb ',null],['Unknown Bluetooth Device',null,'blue',null],
  ] as const){
    assert(usesHeadphoneOutput({available:true,deviceName,dataSource,transport})===expected,'仅明确的耳机输出触发：'+deviceName);
  }
  assert(usesHeadphoneOutput({available:false,deviceName:'AirPods',dataSource:null,transport:'blue'})===null,'无法读取设备时不猜测耳机');
  // Headset follows the same body matrix as the face, in every expression.
  e.setCatAppearance('dafeiyu');await e.dafeiyu.preloadSprites();
  for(const tilt of [-0.1,0,0.045])for(const privacyMode of [false,true]){
    e.dafeiyu.bodyTilt=tilt;
    const now=performance.now(),config={...e.buildDaFeiYuLayout(),headphoneAmount:1,privacyMode};
    const expected=[108,292].map(x=>e.dafeiyu.computeGeom(now,config).spritePointToWorld(x/400,228/512));
    const ctx=e.ctx,ellipse=ctx.ellipse.bind(ctx);let earbuds=0;
    ctx.ellipse=(...args:any[])=>{
      if(args[2]===4.4&&args[3]===5.4){
        const center=ctx.getTransform().transformPoint({x:args[0],y:args[1]});
        assert(close(center.x,expected[earbuds].x)&&close(center.y,expected[earbuds].y),'入耳式耳塞随头部倾斜与压缩对齐');earbuds++;
      }
      return ellipse(...args);
    };
    e.dafeiyu.renderBody(ctx,now,config);ctx.ellipse=ellipse;
    assert(earbuds===2,'普通和隐私状态都只有两个小耳塞');
  }
  // Mouse rear-shell rest, button taps and return are independent of keyboard orientation.
  for(const size of ['65','108'])for(const direction of ['cat','viewer']){
    e.setCatAppearance('dafeiyu');e.setKeyboardConfig(size,direction);e.dafeiyu.resetHands();e.petEnergy=0;
    e.mouseLeftPress=e.mouseRightPress=e.mouseMiddlePress=0;
    e.onGlobalMouseMove(0.15,0.7);
    const now=performance.now(),rest=e.buildDaFeiYuLayout();
    for(let i=0;i<50;i++)e.dafeiyu.updateHands(1/60,now,rest);
    assert(close(e.dafeiyu.leftHand.x,rest.mouseRestX)&&close(e.dafeiyu.leftHand.y,rest.mouseRestY),'鼠标移动未点击时手落在后沿');
    assert(rest.mouseRestY<rest.mouseBtnY-20,'后沿与左右键落点明确分开');
    e.onKeyDown(0x0d,false);
    for(const button of ['left','right','middle']){
      e.mouseLeftPress=e.mouseRightPress=e.mouseMiddlePress=0;e.onMouseDown(button);
      const click=e.buildDaFeiYuLayout();
      for(let i=0;i<50;i++)e.dafeiyu.updateHands(1/60,performance.now(),click);
      assert(close(e.dafeiyu.leftHand.x,click.mouseBtnX)&&close(e.dafeiyu.leftHand.y,click.mouseBtnY+2.5),'按下鼠标时手到达对应键：'+button);
      const dx=click.mouseBtnX-(e.mouseBaseX+e.mouseOffsetX),dy=click.mouseBtnY-(e.mouseBaseY+e.mouseOffsetY+e.deskHopY*1.35);
      const localX=dx*Math.cos(-0.06)+dy*Math.sin(-0.06);
      assert(close(localX,button==='left'?6.5:button==='right'?-6.5:0),'鼠标按钮不随键盘视角重复镜像：'+button);
      e.lastMouseMoveAt=performance.now()-5000;e.onMouseUp(button);
      let released=e.buildDaFeiYuLayout();
      assert(performance.now()-released.mouseActiveAt<50,'长按松开后仍保留短暂鼠标停留');
      for(let i=0;i<50;i++)e.dafeiyu.updateHands(1/60,performance.now(),released);
      assert(close(e.dafeiyu.leftHand.x,released.mouseBtnX),'快速点击有短暂按压反馈');
      for(let i=0;i<12;i++)e.update(1/60,performance.now());released=e.buildDaFeiYuLayout();
      for(let i=0;i<50;i++)e.dafeiyu.updateHands(1/60,performance.now(),released);
      assert(close(e.dafeiyu.leftHand.x,released.mouseRestX)&&close(e.dafeiyu.leftHand.y,released.mouseRestY),'松开后平滑回到鼠标后沿');
      assert(e.dafeiyu.rightHand.heldVks.has(0x0d),'鼠标动作不抢占另一只手仍按住的键');
    }
    e.onKeyUp(0x0d);
  }
  const curve=e.ctx.bezierCurveTo.bind(e.ctx);let lowestCord=0;
  e.ctx.bezierCurveTo=(...args:any[])=>{lowestCord=Math.max(lowestCord,args[1],args[3],args[5]);return curve(...args);};
  e.dafeiyu.drawWiredEarphones(e.ctx,false);e.ctx.bezierCurveTo=curve;
  assert(lowestCord<=310,'B版细线收进衣领，不再形成胸前大Y形');
  // Human gaze follows projected keys with bounded, gradual motion, then rests.
  for(const size of ['65','108'])for(const direction of ['cat','viewer']){
    e.setKeyboardConfig(size,direction);e.lastMouseMoveAt=-10000;e.petEnergy=0;
    e.dafeiyu.bodyShiftX=e.dafeiyu.bodyTilt=e.dafeiyu.bodyBob=0;
    const keys=getKeyboardLayout(size as any).keys;
    const sorted=[...keys].sort((a,b)=>e.getKeyWorldCenter(a).x-e.getKeyWorldCenter(b).x);
    for(const [key,sign] of [[sorted[0],-1],[sorted[sorted.length-1],1]] as const){
      e.dafeiyu.resetHands();e.onKeyDown(key.vkCodes[0],false);
      const now=performance.now(),config=e.buildDaFeiYuLayout();
      e.dafeiyu.updateGaze(1/60,now,config);
      assert(Math.abs(e.dafeiyu.gazeX)<0.6,'单帧视线变化平缓');
      for(let i=0;i<90;i++)e.dafeiyu.updateGaze(1/60,now,config);
      assert(e.dafeiyu.gazeX*sign>0.2,'两种视角的视线看向屏幕上实际按键：'+size+'/'+direction+'/'+sign);
      assert(Math.abs(e.dafeiyu.gazeX)<=4&&e.dafeiyu.gazeY<=2.01,'人物眼珠移动保持小幅');
      e.onKeyUp(key.vkCodes[0]);
      for(let i=0;i<90;i++)e.dafeiyu.updateGaze(1/60,now+1500,config);
      assert(Math.hypot(e.dafeiyu.gazeX,e.dafeiyu.gazeY)<0.01,'停止打字后视线回正');
    }
    e.dafeiyu.resetHands();e.lastMouseNX=0.5;e.lastMouseNY=0.5;e.onGlobalMouseMove(0.15,0.7);
    const config=e.buildDaFeiYuLayout(),now=performance.now();
    for(let i=0;i<90;i++)e.dafeiyu.updateGaze(1/60,now,config);
    assert(e.dafeiyu.gazeX<0&&e.dafeiyu.gazeY>1,'使用鼠标时视线轻微看向鼠标');
    e.setPrivacyMode(true);
    assert(e.dafeiyu.gazeX===0&&e.dafeiyu.gazeY===0,'进入隐私模式清理视线');e.setPrivacyMode(false);
  }
  e.setKeyboardConfig('65','cat');e.petEnergy=0;e.dafeiyu.gazeX=4;e.dafeiyu.gazeY=2;
  const gazeDraw=e.dafeiyu.drawGaze;let gazeDraws=0;
  e.dafeiyu.drawGaze=function(...args:any[]){gazeDraws++;return gazeDraw.apply(this,args);};
  for(const expression of ['idle','shy','blink','happy','privacy']){
    e.setPrivacyMode(expression==='privacy');e.petEnergy=expression==='happy'?0.8:0;
    e.dafeiyu.moodTier=expression==='shy'?1:0;
    e.dafeiyu.blinkUntil=expression==='blink'?performance.now()+1000:0;
    gazeDraws=0;e.render();
    assert(gazeDraws===(expression==='idle'||expression==='shy'?1:0),'眨眼、闭眼笑和隐私素材不被眼珠覆盖：'+expression);
  }
  e.dafeiyu.drawGaze=gazeDraw;e.setPrivacyMode(false);e.petEnergy=0;e.dafeiyu.moodTier=0;
  // Raster boundary check: eye movement cannot change the surrounding face/hair.
  const eyeCanvas=document.createElement('canvas');eyeCanvas.width=400;eyeCanvas.height=512;
  const eyeCtx=eyeCanvas.getContext('2d',{willReadFrequently:true})!;
  for(const expression of ['idle','shy']){
    const frame=e.dafeiyu.sprites[expression];
    eyeCtx.clearRect(0,0,400,512);eyeCtx.drawImage(frame.image,frame.x,frame.y,400,512,0,0,400,512);
    const before=eyeCtx.getImageData(0,0,400,512).data;
    e.dafeiyu.gazeX=-4;e.dafeiyu.gazeY=2;
    eyeCtx.save();eyeCtx.translate(200,512);
    e.dafeiyu.drawGaze(eyeCtx,{drawW:400,drawH:512,pivotOff:0},frame);eyeCtx.restore();
    const after=eyeCtx.getImageData(0,0,400,512).data;let changed=0,outside=0;
    for(let i=0;i<before.length;i+=4){
      if(before[i]===after[i]&&before[i+1]===after[i+1]&&before[i+2]===after[i+2]&&before[i+3]===after[i+3])continue;
      changed++;const x=(i/4)%400,y=Math.floor(i/4/400);
      if(y<190||y>227||!((x>=129&&x<=178)||(x>=223&&x<=272)))outside++;
    }
    assert(changed>100&&outside===0,'视线只改变眼睛内部像素，不移动脸部和头发：'+expression);
  }
  // Other skins retain their configured tail interaction.
  e.setCatAppearance('black');e.setTailKeyConfig('custom',['enter']);e.onKeyDown(0x0d,false);
  assert(e.catTail.heldVks.has(0x0d),'小黑猫尾巴功能保留');e.onKeyUp(0x0d);
  status.textContent=`${failures.length?'未通过':'全部通过'}：${checks} 项检查，${keyCount} 次按键组合。\n少年与小狗素材；两种键盘和视角；多键按住与松开；鼠标后沿停留与点击并行；轻微视线跟随与回正；隐私模式；肩上小狗同步表情；黄色爱心和音符；抚摸与键鼠动作优先级；其他角色回归。\n${failures.join('\n')}`;
  document.body.dataset.tests=failures.length?'failed':'passed';
}
async function startPlayground() {
  try {
    if (import.meta.env.DEV) {
      document.querySelector<HTMLDetailsElement>('#checks')!.hidden=false;
      await runChecks();
    }
    await show('idle');
    enableLive();
  } catch(error) {
    activity.textContent='角色素材加载失败，请刷新后重试';
    status.textContent=String(error);
    document.body.dataset.tests='failed';
    console.error(error);
  }
}
void startPlayground();
