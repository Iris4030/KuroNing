import { hasBoyTools } from './boySkins';
import { invoke } from '@tauri-apps/api/core';
import type { KuroCatEngine } from './catEngine';
import { dailyTypingDisplay } from './dailyTypingCounter';
import { CountdownClock } from '../website/src/countdownClock';
import { BOY_TOOLS_CONTROLS_HTML } from './boyToolsMenuControls';
import { createBoyToolsBridge } from './boyToolsBridge';
import type { BoyToolsAction, ClockSettingsState } from './boyToolsState';
import { syncCountPositionView } from './boyToolsView';
import { WaterReminderWidget } from './waterReminderWidget';
import { SunflowerWidget } from './sunflowerWidget';
import { prepareBoyAccessoryAnchor } from './boyAccessoryLayout';
import type { BoyClockAnchor } from './boyClockLayout';
import { logDiagnostic } from './diagnosticsLogger';
import './desktopBoyTools.css';

const SUNFLOWER_ENABLED_KEY = 'kuroning-sunflower-enabled';

/** The canvas window owns the timer; the original right-click menu edits it. */
export class DesktopBoyTools {
  private backdrop = document.createElement('div');
  private root = document.createElement('div');
  private clock: CountdownClock;
  private water: WaterReminderWidget;
  private sunflower: SunflowerWidget;
  private anchor: BoyClockAnchor | null = null;
  private ready = false;
  private active = false;
  private sunflowerEnabled = true;
  private boundsSignature = '';
  private stateSignature = '';
  private previewTimerMinutes: number | null = null;
  private previewWaterMinutes: number | null = null;
  private bridge = createBoyToolsBridge();
  private card: HTMLElement;

  constructor(private engine: KuroCatEngine, openMenu: (x: number, y: number) => void) {
    this.card = document.querySelector<HTMLElement>('#boy-tools-card')!;
    this.card.innerHTML = BOY_TOOLS_CONTROLS_HTML;
    this.backdrop.id = 'desktop-boy-backdrop';this.backdrop.hidden = true;
    document.body.prepend(this.backdrop);
    this.root.id = 'desktop-boy-tools';this.root.hidden = true;
    this.root.innerHTML = `<div id="clock-widget" hidden>
      <button id="clock-face" aria-label="闹钟 45:00，点击开始"><span id="clock-digits" role="timer">45:00</span><span id="clock-icon" aria-hidden="true">▶</span></button>
      <button id="clock-reset" class="clock-action" aria-label="重置闹钟" title="重置">↺</button><button id="clock-close" class="clock-action" aria-label="关闭闹钟" title="关闭并停止计时">×</button>
      <div id="clock-reminder" role="status" hidden></div>
    </div>`;
    document.body.append(this.root);
    this.readAnchor();
    try { this.sunflowerEnabled = localStorage.getItem(SUNFLOWER_ENABLED_KEY) !== 'false'; } catch { /* Enabled by default. */ }
    this.sunflower = new SunflowerWidget(this.backdrop, () => this.anchor);
    this.sunflower.setEnabled(this.sunflowerEnabled);
    try { dailyTypingDisplay.position = localStorage.getItem('kuroning-boy-count-position') === 'bubble' ? 'bubble' : 'below'; } catch { /* Optional. */ }
    syncCountPositionView(this.card, dailyTypingDisplay.position);
    this.card.querySelectorAll<HTMLButtonElement>('[data-count-position]').forEach(button => button.onclick = () => {
      void this.apply({ type: 'count-position', value: button.dataset.countPosition === 'bubble' ? 'bubble' : 'below' });
    });
    this.clock = new CountdownClock({
      stage: this.root,
      getAnchor: () => this.anchor,
      isAvailable: () => engine.catBreed !== 'outline-boy',
      getObstacles: () => this.water?.interactiveBounds() ?? [],
      onFinish: () => { if (this.active) engine.triggerHappyDemo(2400); },
      onSettingsChange: state => this.publish(state),
      onPointerAction: () => {}, onLayout: () => { this.sunflower.reposition();this.syncBounds(); },
    });
    this.water = new WaterReminderWidget({stage:this.backdrop,actionsStage:this.root,getAnchor:()=>this.anchor,
      getSunflowerAnchor:()=>this.sunflower.waterAnchor,
      isClockVisible:()=>this.clock.getSettingsState().visible,
      onStateChange:()=>{this.publish(this.clock.getSettingsState());if(this.water?.getState().phase==='due')this.engine.wakeForReminder();},onLayout:()=>this.syncBounds()});
    this.ready = true;
    const stopFollowing = engine.addRenderListener(() => { if (this.active) this.reposition(); });
    window.addEventListener('pagehide', stopFollowing, { once: true });
    this.root.addEventListener('contextmenu', event => {
      event.preventDefault();event.stopPropagation();
      const pointer = event as MouseEvent;openMenu(pointer.clientX, pointer.clientY);
    });
    this.root.addEventListener('pointerdown', event => event.stopPropagation());
    window.addEventListener('resize', () => this.reposition());
    void this.bridge?.onAction(action => { void this.apply(action); }).then(unlisten => window.addEventListener('pagehide', unlisten, { once: true }))
      .catch(error => logDiagnostic('boy-tools-bridge', '无法订阅桌宠挂件设置事件', error, 'warning'));
  }

  public setDesktopHidden(hidden:boolean):void {
    this.setDisplaySleeping(hidden);
    if(!hidden)this.refreshAfterWake();
  }

  public refreshAfterWake(): void {
    this.readAnchor();
    this.sunflower.setSleeping(false);
    this.clock.refreshAvailability();this.water.refreshAfterWake();
    this.engine.wakeForReminder();this.syncBounds();this.publish(this.clock.getSettingsState(),true);
  }

  public setActive(active: boolean): void {
    active = active && hasBoyTools(this.engine.catBreed);
    this.readAnchor();
    this.clock.refreshAvailability();
    this.active = active;this.root.hidden = !active;this.backdrop.hidden = !active;
    this.card.classList.toggle('hidden', !active);
    this.sunflower.setActive(active);
    this.clock.reposition();this.water.setActive(active);this.syncBounds();this.publish(this.clock.getSettingsState());
  }

  public setDisplaySleeping(sleeping: boolean): void { this.sunflower.setSleeping(sleeping);this.water.setDisplaySleeping(sleeping); }

  public setOpacity(opacity: number): void {
    const value = opacity.toFixed(3);
    this.root.style.opacity = value;
    this.backdrop.style.opacity = value;
  }

  /** Keep the standalone review page in sync with the exact settings mock. */
  public previewSetSunflowerEnabled(enabled: boolean): void {
    this.sunflowerEnabled = enabled;this.sunflower.setEnabled(enabled);
  }

  public previewSetComponentModes(timerMode: unknown, waterMode: unknown,
    timerMinutes?: unknown, waterMinutes?: unknown): void {
    if (timerMode === 'shown' || timerMode === 'hidden' || timerMode === 'off')
      void this.clock.applySettingsAction({ type:'mode', value:timerMode });
    if (typeof timerMinutes === 'number' && Number.isInteger(timerMinutes) && timerMinutes >= 1 && timerMinutes <= 240 &&
        this.previewTimerMinutes !== timerMinutes) {
      this.previewTimerMinutes = timerMinutes;
      void this.clock.applySettingsAction({ type:'duration', minutes:timerMinutes });
    }
    if (typeof waterMinutes === 'number' && Number.isInteger(waterMinutes) && waterMinutes >= 1 && waterMinutes <= 240 &&
        this.previewWaterMinutes !== waterMinutes) {
      this.previewWaterMinutes = waterMinutes;this.water.apply({ type:'interval', minutes:waterMinutes });
    }
    if (waterMode === 'always' || waterMode === 'reminder' || waterMode === 'off') {
      try { localStorage.setItem('kuroning-water-display-mode', waterMode); } catch { /* Preview-only state can remain in memory. */ }
      this.water.apply({ type:'enabled', value:waterMode !== 'off' });
      this.reposition();
    }
  }

  public previewSunflowerPhase(id: unknown): void { this.sunflower.previewPhase(id); }

  /** Run the real scene widgets from the settings comparison page. */
  public previewTestTimer(): void {
    if (this.active) void this.clock.applySettingsAction({ type:'test' });
  }

  public previewTestWater(): void {
    if (this.active) this.water.apply({ type:'test' });
  }

  private readAnchor(): void {
    this.anchor=prepareBoyAccessoryAnchor(this.engine.getBoyClockAnchor(),{left:0,top:0,right:innerWidth,bottom:innerHeight});
  }

  private reposition(): void {
    this.readAnchor();this.clock.reposition();this.water.reposition();
  }

  private async apply(action: BoyToolsAction): Promise<void> {
    if (action.type === 'get-state') { this.publish(this.clock.getSettingsState(), true);return; }
    if (!this.active) return;
    logDiagnostic('boy-tools', '桌宠组件设置动作', { action: action.type,
      water: action.type === 'water' ? action.action.type : undefined,
      clock: action.type === 'water' ? undefined : action.type,
      character: this.engine.catBreed, scale: this.anchor?.scale, peekEdge: this.engine.getPeekEdge() }, 'info');
    if (action.type === 'count-position') {
      if (action.value !== 'below' && action.value !== 'bubble') return;
      dailyTypingDisplay.position = action.value;
      syncCountPositionView(this.card, action.value);
      try { localStorage.setItem('kuroning-boy-count-position', action.value); } catch { /* Optional. */ }
      this.engine.resize();
    } else if(action.type==='water') this.water.apply(action.action);
    else if(action.type==='sunflower-enabled') {
      this.sunflowerEnabled = action.value;
      this.sunflower.setEnabled(action.value);
      try { localStorage.setItem(SUNFLOWER_ENABLED_KEY, String(action.value)); } catch { /* Optional. */ }
    }
    else await this.clock.applySettingsAction(action);
    this.reposition();
    this.publish(this.clock.getSettingsState());
  }

  private publish(state: ClockSettingsState, force = false): void {
    if(!this.ready)return;
    const snapshot = { ...state, available: this.active, sunflowerEnabled:this.sunflowerEnabled,
      countPosition: dailyTypingDisplay.position,water:this.water.getState() };
    const signature = JSON.stringify(snapshot);
    if (!force && signature === this.stateSignature) return;
    this.stateSignature = signature;void this.bridge?.publish(snapshot).catch(() => {});
  }

  private syncBounds(): void {
    const widget = this.root.querySelector<HTMLElement>('#clock-widget')!;
    const reminder = this.root.querySelector<HTMLElement>('#clock-reminder')!;
    const regions = [...(!widget.hidden && !reminder.hidden?[{rect:reminder.getBoundingClientRect(),pad:4}]:[]),...(!widget.hidden?[{rect:widget.getBoundingClientRect(),pad:10*widget.getBoundingClientRect().width/46}]:[]),
      ...(this.water?.interactiveBounds()??[]).map(rect=>({rect,pad:4*rect.width/52}))];
    const bounds = this.active ? regions.map(({rect:r,pad})=>[Math.max(0, r.left - pad) / innerWidth, Math.max(0, r.top - pad) / innerHeight,
      Math.min(innerWidth, r.right + pad) / innerWidth, Math.min(innerHeight, r.bottom + pad) / innerHeight]) : [];
    const signature = JSON.stringify(bounds);
    if (signature === this.boundsSignature) return;
    this.boundsSignature = signature;void invoke('set_boy_widget_bounds', { bounds }).catch(error =>
      logDiagnostic('boy-tools-bounds', '无法同步水杯/时钟交互区域到系统窗口', { bounds, error: String(error) }, 'warning'));
  }
}
