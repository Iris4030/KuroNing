// Interactive B skin playground. Development also runs the rendering/input checks.
import { KuroCatEngine } from '../../src/catEngine';
import { getKeyboardLayout, resolveKeyByVk } from '../../src/keyboardLayout';
import { keyboardEventToVk } from './webKeyMap';

const canvas = document.querySelector<HTMLCanvasElement>('#preview')!;
const scratch = document.querySelector<HTMLCanvasElement>('#scratch')!;
const layout = document.querySelector<HTMLSelectElement>('#layout')!;
const orient = document.querySelector<HTMLSelectElement>('#orient')!;
const status = document.querySelector('#status')!;
const activity = document.querySelector('#activity')!;
const pressed = new Set<number>();
let keyCountLive = 0;
let engine: any;
let state = 'idle';
let live = false;
let checks = 0;
const failures: string[] = [];
const assert = (v: boolean, message: string) => { checks++; if (!v) failures.push(message); };
const close = (a: number, b: number) => Math.abs(a - b) < 0.001;

function create(target: HTMLCanvasElement, size = layout.value, direction = orient.value): any {
  const e: any = new KuroCatEngine(target, { embedded: true });
  e.showKeyBubbles = false;
  e.setCatAppearance('dafeiyu');
  e.setKeyboardConfig(size, direction);
  e.lastMouseMoveAt = -10000;
  return e;
}
function settle(e: any, count = 40) {
  for (let i = 0; i < count; i++) { e.update(1 / 60, performance.now()); e.render(); }
}
async function show(next: string) {
  state = next; live = false;
  engine?.stop();
  pressed.clear();
  document.querySelector('#live')?.classList.remove('active');
  engine = create(canvas);
  engine.render();
  await Promise.all(Object.values(engine.dafeiyu.sprites).map((img: any) => img.image.decode()));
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
  engine?.onMouseUp('left');engine?.onMouseUp('right');
}
function enableLive() {
  releaseInput();live=true;
  engine.showKeyBubbles=true;
  document.querySelector('#live')?.classList.add('active');
  document.querySelectorAll('[data-state]').forEach(b=>b.classList.remove('active'));
  activity.textContent='实际操作已开启：敲键盘，或在画布内移动和点击鼠标';
  engine.start();canvas.focus();
}
layout.onchange=orient.onchange=()=>{
  if(live){releaseInput();engine.setKeyboardConfig(layout.value,orient.value);engine.resize();canvas.focus();}
  else void show(state);
};
document.querySelector<HTMLButtonElement>('#live')!.onclick=enableLive;
window.addEventListener('keydown', e=>{
  if(!live||e.metaKey)return;
  const target=e.target as HTMLElement|null;
  if(target?.closest('input,select,textarea')||target?.isContentEditable)return;
  const vk=keyboardEventToVk(e);
  if(vk!==null){e.preventDefault();
    if(engine.privacyMode){engine.onPrivacyTyping();activity.textContent='隐私模式：已隐藏按键内容';return;}
    pressed.add(vk);engine.onKeyDown(vk,e.repeat);
    if(!e.repeat)keyCountLive++;
    activity.textContent=`键盘已响应：${e.code} · 共 ${keyCountLive} 次按键`;}
});
window.addEventListener('keyup',e=>{const vk=keyboardEventToVk(e);if(vk!==null){pressed.delete(vk);engine?.onKeyUp(vk);}});
window.addEventListener('blur',releaseInput);
canvas.addEventListener('pointermove',e=>{
  if(!live)return;const r=canvas.getBoundingClientRect();
  engine.onGlobalMouseMove((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height);
});
canvas.addEventListener('pointerdown',e=>{
  if(!live)return;canvas.focus();
  const button=e.button===2?'right':e.button===1?'middle':'left';
  engine.onMouseDown(button);activity.textContent=button==='right'?'鼠标右键已响应':button==='middle'?'鼠标中键已响应':'鼠标左键已响应';
});
window.addEventListener('pointerup',e=>engine?.onMouseUp(e.button===2?'right':e.button===1?'middle':'left'));
canvas.addEventListener('contextmenu',e=>e.preventDefault());

async function runChecks() {
  const e = create(scratch);
  e.render();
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
    ctx.drawImage=(img:any,...args:any[])=>{bodyMatrix=ctx.getTransform();rectangle=args.slice(4);return original(img,...args);};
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
  // Other skins retain their configured tail interaction.
  e.setCatAppearance('black');e.setTailKeyConfig('custom',['enter']);e.onKeyDown(0x0d,false);
  assert(e.catTail.heldVks.has(0x0d),'小黑猫尾巴功能保留');e.onKeyUp(0x0d);
  status.textContent=`${failures.length?'未通过':'全部通过'}：${checks} 项检查，${keyCount} 次按键组合。\n新版素材加载；65% / 108 × 两种视角 × 四种尾巴设置；多键按住与松开；鼠标并行；隐私模式；圆手落点与固定尺寸；其他角色回归。\n${failures.join('\n')}`;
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
