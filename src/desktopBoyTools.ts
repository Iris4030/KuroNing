import { invoke } from '@tauri-apps/api/core';
import type { KuroCatEngine } from './catEngine';
import { dailyTypingDisplay } from './dailyTypingCounter';
import { CountdownClock } from '../website/src/countdownClock';
import { BOY_TOOLS_CONTROLS_HTML } from './boyToolsMenuControls';
import { createBoyToolsBridge } from './boyToolsBridge';
import type { BoyToolsAction, ClockSettingsState } from './boyToolsState';
import { syncCountPositionView } from './boyToolsView';
import './desktopBoyTools.css';

/** The canvas window owns the timer; the original right-click menu edits it. */
export class DesktopBoyTools {
  private root = document.createElement('div');
  private clock: CountdownClock;
  private active = false;
  private boundsSignature = '';
  private stateSignature = '';
  private bridge = createBoyToolsBridge();
  private card: HTMLElement;

  constructor(private engine: KuroCatEngine, openMenu: (x: number, y: number) => void) {
    this.card = document.querySelector<HTMLElement>('#boy-tools-card')!;
    this.card.innerHTML = BOY_TOOLS_CONTROLS_HTML;
    this.root.id = 'desktop-boy-tools';this.root.hidden = true;
    this.root.innerHTML = `<div id="clock-widget" hidden>
      <button id="clock-face" aria-label="闹钟 45:00，点击开始"><span id="clock-digits" role="timer">45:00</span><span id="clock-icon" aria-hidden="true">▶</span></button>
      <button id="clock-reset" class="clock-action" aria-label="重置闹钟" title="重置">↺</button><button id="clock-close" class="clock-action" aria-label="关闭闹钟" title="关闭并停止计时">×</button>
      <div id="clock-reminder" role="status" hidden></div>
    </div>`;
    document.body.append(this.root);
    try { dailyTypingDisplay.position = localStorage.getItem('kuroning-boy-count-position') === 'bubble' ? 'bubble' : 'below'; } catch { /* Optional. */ }
    syncCountPositionView(this.card, dailyTypingDisplay.position);
    this.card.querySelectorAll<HTMLButtonElement>('[data-count-position]').forEach(button => button.onclick = () => {
      void this.apply({ type: 'count-position', value: button.dataset.countPosition === 'bubble' ? 'bubble' : 'below' });
    });
    this.clock = new CountdownClock({
      stage: this.root,
      getAnchor: () => engine.getBoyClockAnchor(),
      onFinish: () => { if (this.active) engine.triggerHappyDemo(2400); },
      onSettingsChange: state => this.publish(state),
      onPointerAction: () => {}, onLayout: () => this.syncBounds(),
    });
    const stopFollowing = engine.addRenderListener(() => { if (this.active) this.clock.reposition(); });
    window.addEventListener('pagehide', stopFollowing, { once: true });
    this.root.querySelector('#clock-widget')!.addEventListener('contextmenu', event => {
      event.preventDefault();event.stopPropagation();
      const pointer = event as MouseEvent;openMenu(pointer.clientX, pointer.clientY);
    });
    this.root.addEventListener('pointerdown', event => event.stopPropagation());
    window.addEventListener('resize', () => this.syncBounds());
    void this.bridge?.onAction(action => { void this.apply(action); }).then(unlisten => window.addEventListener('pagehide', unlisten, { once: true })).catch(() => {});
  }

  public setActive(active: boolean): void {
    this.active = active;this.root.hidden = !active;this.card.classList.toggle('hidden', !active);
    this.clock.reposition();this.syncBounds();this.publish(this.clock.getSettingsState());
  }

  private async apply(action: BoyToolsAction): Promise<void> {
    if (action.type === 'get-state') { this.publish(this.clock.getSettingsState(), true);return; }
    if (!this.active) return;
    if (action.type === 'count-position') {
      if (action.value !== 'below' && action.value !== 'bubble') return;
      dailyTypingDisplay.position = action.value;
      syncCountPositionView(this.card, action.value);
      try { localStorage.setItem('kuroning-boy-count-position', action.value); } catch { /* Optional. */ }
      this.engine.resize();
    } else await this.clock.applySettingsAction(action);
    this.publish(this.clock.getSettingsState());
  }

  private publish(state: ClockSettingsState, force = false): void {
    const snapshot = { ...state, available: this.active, countPosition: dailyTypingDisplay.position };
    const signature = JSON.stringify(snapshot);
    if (!force && signature === this.stateSignature) return;
    this.stateSignature = signature;void this.bridge?.publish(snapshot).catch(() => {});
  }

  private syncBounds(): void {
    const widget = this.root.querySelector<HTMLElement>('#clock-widget')!;
    const r = widget.getBoundingClientRect();
    const bounds = this.active && !widget.hidden ? [[Math.max(0, r.left - 10) / innerWidth, Math.max(0, r.top - 10) / innerHeight,
      Math.min(innerWidth, r.right + 10) / innerWidth, Math.min(innerHeight, r.bottom + 10) / innerHeight]] : [];
    const signature = JSON.stringify(bounds);
    if (signature === this.boundsSignature) return;
    this.boundsSignature = signature;void invoke('set_boy_widget_bounds', { bounds }).catch(() => {});
  }
}
