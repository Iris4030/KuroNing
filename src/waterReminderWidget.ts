import type { BoyClockAnchor } from './boyClockLayout';
import { logDiagnosticThrottled } from './diagnosticsLogger';
import { CountdownSound } from './countdownSound';
import type { WaterSettingsAction, WaterSettingsState } from './boyToolsState';
import { syncWaterSettingsView } from './boyToolsView';
import { WaterReminder } from './waterReminder';
import { makeWaterSoundKey, migrateLegacyWaterSound, readSelectedWaterSoundKey, readWaterSoundChoices,
  saveSelectedWaterSoundKey, saveWaterSoundChoices, WATER_SOUND_DATABASE } from './waterReminderSounds';
import { WATER_CUP_ARTWORK } from './waterCupArtwork';
import { positionWaterReminder, type WaterBounds } from './waterReminderLayout';
import './waterReminderWidget.css';

interface WaterWidgetOptions {
  stage: HTMLElement;
  actionsStage?: HTMLElement;
  getAnchor(): BoyClockAnchor | null;
  isClockVisible(): boolean;
  getSunflowerAnchor?(): Pick<WaterBounds, 'right' | 'bottom'> | null;
  onStateChange(): void;
  onLayout(): void;
}

export class WaterReminderWidget {
  private timer: WaterReminder;
  private sound: CountdownSound;
  private defaultPreview: CountdownSound;
  private previewSounds = new Map<string, CountdownSound>();
  private soundMuted = false;
  private active = false;
  private sleeping = false;
  private dueSoundPending = false;
  private ticker: ReturnType<typeof setInterval> | null = null;
  private widget = document.createElement('div');
  private cup: HTMLElement;
  private actions: HTMLElement;
  private signature = '';
  private layoutSignature = '';
  private emptyCupHold: ReturnType<typeof setTimeout> | null = null;

  constructor(private options: WaterWidgetOptions) {
    let storage: Storage | null = null;
    try { storage = localStorage; } catch { /* Memory-only is supported. */ }
    this.timer = new WaterReminder(storage);
    this.sound = new CountdownSound(WATER_SOUND_DATABASE, readSelectedWaterSoundKey());
    this.defaultPreview = new CountdownSound(WATER_SOUND_DATABASE, 'water-default-preview');
    this.dueSoundPending = this.timer.snapshot().phase === 'due';
    try { this.sound.volume = Number(localStorage.getItem('kuroning-water-sound-volume') ?? 35) / 100; }
    catch { this.sound.volume = 0.35; }
    try { this.soundMuted = localStorage.getItem('kuroning-water-sound-muted') === 'true'; } catch { /* Optional. */ }
    this.widget.id = 'water-widget';this.widget.hidden = true;
    this.widget.innerHTML = `<div id="water-cup" tabindex="0" role="img">${WATER_CUP_ARTWORK}</div>
      <div id="water-actions" role="group" aria-label="喝水提醒" hidden><button id="water-drank" type="button">喝了</button><button id="water-snooze" type="button" title="5 分钟后再提醒">稍后</button></div>`;
    options.stage.append(this.widget);
    this.cup = this.widget.querySelector('#water-cup')!;this.actions = this.widget.querySelector('#water-actions')!;
    options.actionsStage?.append(this.actions);
    this.actions.querySelector<HTMLButtonElement>('#water-drank')!.onclick = () => this.apply({type:'drank'});
    this.actions.querySelector<HTMLButtonElement>('#water-snooze')!.onclick = () => this.apply({type:'snooze'});
    document.querySelector<HTMLButtonElement>('#water-drank')?.addEventListener('click',()=>this.apply({type:'drank'}));
    document.querySelector<HTMLButtonElement>('#water-snooze')?.addEventListener('click',()=>this.apply({type:'snooze'}));
    document.querySelectorAll<HTMLButtonElement>('[data-water-mode]').forEach(button => button.onclick = () => {
      const mode=button.dataset.waterMode;if(mode!=='always'&&mode!=='reminder'&&mode!=='off')return;
      try{localStorage.setItem('kuroning-water-display-mode',mode);}catch{/* Optional. */}
      document.querySelectorAll<HTMLButtonElement>('[data-water-mode]').forEach(option=>{
        const selected=option.dataset.waterMode===mode;option.classList.toggle('active',selected);option.setAttribute('aria-pressed',String(selected));
      });
      if(mode==='off'){
        const config=document.querySelector<HTMLElement>('#water-config'),settings=document.querySelector<HTMLButtonElement>('#water-settings-toggle');
        const menu=document.querySelector<HTMLElement>('#water-sound-menu'),soundToggle=document.querySelector<HTMLButtonElement>('#water-sound-toggle');
        if(config)config.hidden=true;if(settings)settings.setAttribute('aria-expanded','false');
        if(menu)menu.hidden=true;if(soundToggle)soundToggle.setAttribute('aria-expanded','false');
      }
      this.apply({type:'enabled',value:mode!=='off'});this.reposition();
    });
    document.querySelector<HTMLInputElement>('#water-minutes')?.addEventListener('change',event=>{
      const input=event.currentTarget as HTMLInputElement;if(input.reportValidity())this.apply({type:'interval',minutes:Number(input.value)});
    });
    document.querySelector<HTMLButtonElement>('#water-test')?.addEventListener('click',()=>this.apply({type:'test'}));
    document.querySelector<HTMLButtonElement>('#water-toggle')?.addEventListener('click',()=>this.apply({type:'toggle'}));
    document.querySelector<HTMLButtonElement>('#water-reset')?.addEventListener('click',()=>this.apply({type:'reset'}));
    document.querySelector<HTMLInputElement>('#water-volume')?.addEventListener('input',event=>{
      this.apply({type:'volume',value:Number((event.currentTarget as HTMLInputElement).value)/100});
    });
    document.querySelector<HTMLButtonElement>('#water-sound-toggle')?.addEventListener('click',event=>{
      const button=event.currentTarget as HTMLButtonElement,menu=document.querySelector<HTMLElement>('#water-sound-menu');
      if(!menu)return;const open=button.getAttribute('aria-expanded')!=='true';button.setAttribute('aria-expanded',String(open));menu.hidden=!open;
    });
    document.querySelector<HTMLButtonElement>('#water-preview-sound')?.addEventListener('click',()=>{
      this.defaultPreview.volume=this.sound.volume;this.defaultPreview.unlock();void this.defaultPreview.play().catch(()=>{});
    });
    document.querySelector<HTMLButtonElement>('#water-stop-sound')?.addEventListener('click',()=>{
      this.sound.stop();this.defaultPreview.stop();for(const player of this.previewSounds.values())player.stop();
    });
    document.querySelector<HTMLButtonElement>('#water-no-sound')?.addEventListener('click',()=>this.apply({type:'sound-muted',value:true}));
    document.querySelector<HTMLElement>('#water-sound-menu')?.addEventListener('click',event=>{
      const button=(event.target as HTMLElement).closest<HTMLButtonElement>('[data-water-sound-action]');
      if(!button)return;
      const key=button.dataset.key;if(!key)return;
      if(button.dataset.waterSoundAction==='select'){
        const choices=readWaterSoundChoices(),choice=choices.find(item=>item.key===key);
        if(key==='default')this.apply({type:'sound-choice',key,name:'默认轻铃声',choices});
        else if(choice)this.apply({type:'sound-choice',key,name:choice.name,choices});
      }else if(button.dataset.waterSoundAction==='preview'){
        if(key==='default'){this.defaultPreview.volume=this.sound.volume;this.defaultPreview.unlock();void this.defaultPreview.play().catch(()=>{});}
        else{
          let player=this.previewSounds.get(key);
          if(!player){player=new CountdownSound(WATER_SOUND_DATABASE,key);this.previewSounds.set(key,player);void player.restore().then(()=>{
            player!.volume=this.sound.volume;player!.unlock();void player!.play().catch(()=>{});
          });}
          else{player.volume=this.sound.volume;player.unlock();void player.play().catch(()=>{});}
        }
      }
      else if(button.dataset.waterSoundAction==='remove'){
        const choices=readWaterSoundChoices().filter(item=>item.key!==key);
        void this.sound.removeStored(key).then(ok=>{
          if(!ok)return;
          if(readSelectedWaterSoundKey()===key)this.apply({type:'sound-choice',key:'default',name:'默认轻铃声',choices});
          else{this.apply({type:'sound-library',key:readSelectedWaterSoundKey(),choices});this.sync();}
          this.previewSounds.get(key)?.dispose();this.previewSounds.delete(key);
        });
      }
    });
    const audioInput=document.querySelector<HTMLInputElement>('#water-audio');
    document.querySelector<HTMLButtonElement>('#water-choose-sound')?.addEventListener('click',()=>audioInput?.click());
    if(audioInput)audioInput.onchange=async()=>{
      const file=audioInput.files?.[0];if(!file)return;
      try{
        const key=makeWaterSoundKey(),writer=new CountdownSound(WATER_SOUND_DATABASE,key);
        const saved=await writer.choose(file);writer.dispose();
        if(saved){const choices=[...readWaterSoundChoices(),{key,name:file.name}];
          this.apply({type:'sound-choice',key,name:file.name,choices});}
      }
      catch(error){const status=document.querySelector<HTMLElement>('#water-control-status');if(status)status.textContent=error instanceof Error?error.message:'音频选择失败';}
      finally{audioInput.value='';}
    };
    void this.sound.restore().then(() => {
      if(this.sound.name==='默认轻铃声'&&readSelectedWaterSoundKey()==='reminder')saveSelectedWaterSoundKey('default');
      this.options.onStateChange();
    }).catch(() => {});
    window.addEventListener('focus',()=>this.sync());
    window.addEventListener('storage', event => { if (event.key === 'kuroning-water-display-mode') this.reposition(); });
    window.addEventListener('pageshow',()=>this.sync());
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)this.sync();});
    window.addEventListener('pagehide',()=>{
      if(this.ticker!==null)clearInterval(this.ticker);
      this.ticker=null;
      if(this.emptyCupHold!==null)clearTimeout(this.emptyCupHold);
      this.sound.dispose();this.defaultPreview.dispose();
      for(const player of this.previewSounds.values())player.dispose();this.previewSounds.clear();
    });
    this.sync();
  }

  public refreshAfterWake(): void { this.sync(); }

  public getState(): WaterSettingsState { return { ...this.timer.snapshot(), volume:this.sound.volume,
    audioName:this.sound.name, soundMuted:this.soundMuted, audioChoices:migrateLegacyWaterSound(this.sound.name,readSelectedWaterSoundKey()) }; }
  public setActive(active: boolean): void { this.active=active;this.sync(); }
  public setDisplaySleeping(sleeping: boolean): void {
    this.sleeping=sleeping;
    if (sleeping) {
      if(this.ticker!==null){clearInterval(this.ticker);this.ticker=null;}
      if(this.timer.snapshot().phase==='due')this.dueSoundPending=true;
      this.sound.stop();
    }
    if (sleeping) this.reposition();else this.sync();
  }

  public apply(action: WaterSettingsAction): void {
    switch(action.type) {
      case 'enabled': if(typeof action.value==='boolean') this.timer.setEnabled(action.value);break;
      case 'interval': this.timer.setMinutes(action.minutes);break;
      case 'toggle': this.sound.unlock();this.timer.toggle();break;
      case 'reset': this.sound.stop();this.timer.reset();break;
      case 'drank':
        if (this.timer.snapshot().showActions) {
          if (this.emptyCupHold !== null) clearTimeout(this.emptyCupHold);
          this.emptyCupHold = setTimeout(() => {
            this.emptyCupHold = null;
            this.reposition();
          }, 2000);
        }
        this.timer.drank();
        break;
      case 'snooze': this.timer.snooze();break;
      case 'test': this.sound.unlock();this.timer.test();break;
      case 'volume':
        this.sound.volume=Math.max(0,Math.min(1,action.value));
        this.defaultPreview.volume=this.sound.volume;
        try { localStorage.setItem('kuroning-water-sound-volume',String(Math.round(this.sound.volume*100))); } catch { /* Optional persistence. */ }
        if(this.sound.volume===0)this.sound.stop();
        break;
      case 'sound-muted':
        this.soundMuted=action.value;
        try { localStorage.setItem('kuroning-water-sound-muted',String(this.soundMuted)); } catch { /* Optional. */ }
        if(this.soundMuted)this.sound.stop();
        break;
      case 'sound-choice':
        saveWaterSoundChoices(action.choices);saveSelectedWaterSoundKey(action.key);this.soundMuted=false;
        try { localStorage.setItem('kuroning-water-sound-muted','false'); } catch { /* Optional. */ }
        void this.sound.selectStorageKey(action.key).then(()=>this.sync());
        break;
      case 'sound-library':
        saveWaterSoundChoices(action.choices);
        if(action.key!==readSelectedWaterSoundKey()){
          saveSelectedWaterSoundKey(action.key);void this.sound.selectStorageKey(action.key).then(()=>this.sync());
        }
        break;
      case 'stop-sound': this.sound.stop();break;
      case 'reload-sound':
        void (action.storageKey ? this.sound.selectStorageKey(action.storageKey) : this.sound.reload()).then(() => {
          if (this.sound.name !== action.expectedName) logDiagnosticThrottled('water-sound-name-mismatch','countdown-audio',
            '喝水提示音恢复后的名称与设置不一致',{expected:action.expectedName,actual:this.sound.name},5_000,'warning');
          this.signature='';this.sync();
        }).catch(() => {});
        break;
    }
    this.sync();
  }

  public reposition(): void {
    const anchor = this.options.getAnchor(),state=this.timer.snapshot();
    let onlyWhenDue = false;
    try { onlyWhenDue = localStorage.getItem('kuroning-water-display-mode') === 'reminder'; } catch { /* Default to a persistent empty cup. */ }
    if (!this.active || this.sleeping || !state.enabled || !anchor ||
        (onlyWhenDue && !state.showActions && this.emptyCupHold === null) ||
        (anchor.peek !== 'none' && !state.showActions && this.emptyCupHold === null)) {
      this.widget.hidden = true;
      this.actions.hidden = true;
      this.options.onLayout();
      return;
    }
    const stage = this.options.stage.getBoundingClientRect();
    const sunflower = this.options.getSunflowerAnchor?.() ?? undefined;
    const clockVisible = this.options.isClockVisible();
    const p=positionWaterReminder(stage,anchor,clockVisible,sunflower);
    this.widget.hidden=!p;if(!p){
      this.actions.hidden=true;
      logDiagnosticThrottled('water-no-placement', 'widget-layout', '水杯没有找到可用摆放位置', {
        stage: { left:stage.left, top:stage.top, right:stage.right, bottom:stage.bottom,
          width:stage.width, height:stage.height },
        anchor: { x:anchor.x, y:anchor.y, size:anchor.size, scale:anchor.scale, peek:anchor.peek,
          obstacles:anchor.obstacles }, clockVisible, sunflower, waterState:state,
        viewport: { width:innerWidth, height:innerHeight, dpr:devicePixelRatio },
      }, 5000, 'warning');
      this.options.onLayout();return;
    }
    const cupBounds = { left:p.x, top:p.y, right:p.x+p.width, bottom:p.y+p.height };
    const overlapping = (anchor.obstacles ?? []).findIndex(b => cupBounds.left < b.right && cupBounds.right > b.left &&
      cupBounds.top < b.bottom && cupBounds.bottom > b.top);
    if (overlapping >= 0) logDiagnosticThrottled('water-character-overlap', 'layout', '水杯与角色或交互区域重叠', {
      cup: cupBounds, obstacleIndex: overlapping, obstacle: anchor.obstacles?.[overlapping],
      scale: anchor.scale, peekEdge: anchor.peek,
    }, 15_000);
    if (cupBounds.left < stage.left || cupBounds.top < stage.top || cupBounds.right > stage.right || cupBounds.bottom > stage.bottom) {
      logDiagnosticThrottled('water-outside-stage', 'layout', '水杯绘制区域超出主窗口画布', {
        cup: cupBounds, stage: { left:stage.left, top:stage.top, right:stage.right, bottom:stage.bottom },
        scale: anchor.scale, peekEdge: anchor.peek,
      }, 15_000);
    }
    const signature=JSON.stringify([p,stage.left,stage.top]);
    if(signature!==this.layoutSignature) {
      this.layoutSignature=signature;this.widget.style.left=`${p.x-stage.left}px`;this.widget.style.top=`${p.y-stage.top}px`;
      this.widget.style.width=`${p.width}px`;this.widget.style.height=`${p.height}px`;
      this.widget.style.setProperty('--water-scale', String(anchor.scale));
      this.actions.style.setProperty('--water-scale', String(anchor.scale));
      const detached=this.actions.parentElement!==this.widget;
      this.actions.style.left=`${p.actionsX+(detached?p.x-stage.left:0)}px`;
      this.actions.style.top=`${p.actionsY+(detached?p.y-stage.top:0)}px`;
      this.actions.style.width=`${p.actionsWidth}px`;this.actions.style.height=`${p.actionsHeight}px`;
      logDiagnosticThrottled('water-placement', 'widget-layout', '水杯布局位置已计算', {
        placement: p, stage: { left:stage.left, top:stage.top, right:stage.right, bottom:stage.bottom,
          width:stage.width, height:stage.height },
        anchor: { x:anchor.x, y:anchor.y, size:anchor.size, scale:anchor.scale, peek:anchor.peek,
          obstacles:anchor.obstacles }, clockVisible, sunflower,
        cup: { left:cupBounds.left, top:cupBounds.top, right:cupBounds.right, bottom:cupBounds.bottom },
        waterState:state,
      }, 3000, 'info');
    }
    this.actions.hidden=!state.showActions;
    this.options.onLayout();
  }

  public interactiveBounds(): DOMRect[] {
    if(this.widget.hidden)return [];
    return [this.cup.getBoundingClientRect(),...(!this.actions.hidden?[this.actions.getBoundingClientRect()]:[])];
  }

  private sync(): void {
    const becameDue=this.timer.tick();const state=this.timer.snapshot();
    if(becameDue)this.dueSoundPending=true;
    if(state.phase!=='due')this.dueSoundPending=false;
    if(this.active&&!this.sleeping&&this.dueSoundPending){this.dueSoundPending=false;if(!this.soundMuted)void this.sound.play().catch(error=>logDiagnosticThrottled('water-reminder-sound-failed',
      'countdown-audio','喝水提醒到点，但提示音未能播放',{error:error instanceof Error?error.message:String(error)},5_000,'warning'));
    }
    const ticking=this.active&&!this.sleeping&&state.enabled&&['waiting','snoozed','test','drank'].includes(state.phase);
    if(ticking&&this.ticker===null)this.ticker=setInterval(()=>this.sync(),1000);
    else if(!ticking&&this.ticker!==null){clearInterval(this.ticker);this.ticker=null;}
    const signature=JSON.stringify(state);
    if(signature!==this.signature){
      this.signature=signature;this.widget.dataset.cup=state.cup;this.widget.dataset.phase=state.phase;
      this.actions.hidden=!state.showActions;
      this.cup.title=!state.enabled?'喝水提醒已关闭':state.phase==='due'?'满杯 · 该喝水了':
        state.phase==='snoozed'?`满杯 · 稍后 ${state.label} 再提醒`:state.phase==='ready'?'空杯 · 尚未开始':
        state.phase==='paused'?'空杯 · 已暂停':state.phase==='drank'?'空杯 · 已喝':`空杯 · ${state.label} 后提醒`;
      this.cup.setAttribute('aria-label',`向日葵水杯，${this.cup.title}`);
    }
    syncWaterSettingsView(document,this.getState());this.reposition();this.options.onStateChange();
  }
}
