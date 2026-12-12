import type { BoyClockAnchor } from './boyClockLayout';
import { logDiagnosticThrottled } from './diagnosticsLogger';
import type { WaterSettingsAction, WaterSettingsState } from './boyToolsState';
import { syncWaterSettingsView } from './boyToolsView';
import { WaterReminder } from './waterReminder';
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
  private active = false;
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
    this.widget.id = 'water-widget';this.widget.hidden = true;
    this.widget.innerHTML = `<div id="water-cup" tabindex="0" role="img">${WATER_CUP_ARTWORK}</div>
      <div id="water-actions" role="group" aria-label="喝水提醒" hidden><button id="water-drank" type="button">喝了</button><button id="water-snooze" type="button" title="5 分钟后再提醒">稍后</button></div>`;
    options.stage.append(this.widget);
    this.cup = this.widget.querySelector('#water-cup')!;this.actions = this.widget.querySelector('#water-actions')!;
    options.actionsStage?.append(this.actions);
    this.widget.querySelector<HTMLButtonElement>('#water-drank')!.onclick = () => this.apply({type:'drank'});
    this.widget.querySelector<HTMLButtonElement>('#water-snooze')!.onclick = () => this.apply({type:'snooze'});
    document.querySelectorAll<HTMLButtonElement>('[data-water-enabled]').forEach(button => button.onclick = () =>
      this.apply({type:'enabled',value:button.dataset.waterEnabled==='true'}));
    document.querySelector<HTMLButtonElement>('#water-set-interval')!.onclick = () => {
      const input = document.querySelector<HTMLInputElement>('#water-minutes')!;
      if(input.reportValidity()) this.apply({type:'interval',minutes:Number(input.value)});
    };
    document.querySelector<HTMLButtonElement>('#water-test')!.onclick = () => this.apply({type:'test'});
    window.addEventListener('focus',()=>this.sync());
    window.addEventListener('storage', event => { if (event.key === 'kuroning-water-display-mode') this.reposition(); });
    window.addEventListener('pageshow',()=>this.sync());
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)this.sync();});
    window.addEventListener('pagehide',()=>{
      if(this.ticker!==null)clearInterval(this.ticker);
      this.ticker=null;
      if(this.emptyCupHold!==null)clearTimeout(this.emptyCupHold);
    });
    this.sync();
  }

  public refreshAfterWake(): void { this.sync(); }

  public getState(): WaterSettingsState { return this.timer.snapshot(); }
  public setActive(active: boolean): void { this.active=active;this.sync(); }

  public apply(action: WaterSettingsAction): void {
    switch(action.type) {
      case 'enabled': if(typeof action.value==='boolean') this.timer.setEnabled(action.value);break;
      case 'interval': this.timer.setMinutes(action.minutes);break;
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
      case 'test': this.timer.test();break;
    }
    this.sync();
  }

  public reposition(): void {
    const anchor = this.options.getAnchor(),state=this.timer.snapshot();
    let onlyWhenDue = false;
    try { onlyWhenDue = localStorage.getItem('kuroning-water-display-mode') === 'reminder'; } catch { /* Keep the cup visible. */ }
    if (!this.active || !state.enabled || !anchor ||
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
    this.timer.tick();const state=this.timer.snapshot();
    const ticking=this.active&&state.enabled&&state.phase!=='due';
    if(ticking&&this.ticker===null)this.ticker=setInterval(()=>this.sync(),1000);
    else if(!ticking&&this.ticker!==null){clearInterval(this.ticker);this.ticker=null;}
    const signature=JSON.stringify(state);
    if(signature!==this.signature){
      this.signature=signature;this.widget.dataset.cup=state.cup;this.widget.dataset.phase=state.phase;
      this.actions.hidden=!state.showActions;
      this.cup.title=!state.enabled?'喝水提醒已关闭':state.phase==='due'?'满杯 · 该喝水了':
        state.phase==='snoozed'?`满杯 · 稍后 ${state.label} 再提醒`:`空杯 · ${state.label} 后提醒`;
      this.cup.setAttribute('aria-label',`向日葵水杯，${this.cup.title}`);
    }
    syncWaterSettingsView(document,state);this.reposition();this.options.onStateChange();
  }
}
