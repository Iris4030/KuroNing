import type { BoyClockAnchor } from './boyClockLayout';
import { SUNFLOWER_PHASES, sunflowerAt, nextSunflowerUpdate, positionSunflower, type SunflowerPhaseId, type SunflowerPlacement } from './sunflowerClock';
import { logDiagnostic, logDiagnosticThrottled } from './diagnosticsLogger';
import './sunflowerWidget.css';

/** A passive clock decoration. It creates no audio, hit region or render loop. */
export class SunflowerWidget {
  private element = document.createElement('div');
  private image = document.createElement('img');
  private phase = sunflowerAt(new Date());
  private override: SunflowerPhaseId | null = null;
  private active = false;
  private enabled = true;
  private sleeping = false;
  private timeout: ReturnType<typeof setTimeout> | null = null;
  private layoutSignature = '';
  private placementSlot: string | undefined;
  public waterAnchor: SunflowerPlacement | null = null;

  constructor(private root: HTMLElement, private getAnchor: () => BoyClockAnchor | null) {
    this.element.id = 'sunflower-widget';
    this.element.setAttribute('role', 'img');
    this.image.alt = '';this.image.draggable = false;
    this.element.append(this.image);root.prepend(this.element);
    const refresh = () => this.refresh();
    window.addEventListener('focus', refresh);
    window.addEventListener('pageshow', refresh);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('pagehide', () => this.cancelTimer(), { once: true });
    this.refresh();
  }

  public setActive(active: boolean): void { this.active = active;this.refresh(); }
  public setEnabled(enabled: boolean): void { this.enabled = enabled;this.refresh(); }
  public setSleeping(sleeping: boolean): void { this.sleeping = sleeping;this.refresh(); }

  public previewPhase(id: unknown): void {
    if (!import.meta.env.DEV) return;
    this.override = SUNFLOWER_PHASES.find(phase => phase.id === id)?.id ?? null;
    this.refresh();
  }

  public refresh(): void {
    this.cancelTimer();
    const date = new Date();
    const phase = SUNFLOWER_PHASES.find(item => item.id === this.override) ?? sunflowerAt(date);
    if (this.element.dataset.phase !== phase.id) {
      const previous = this.element.dataset.phase ?? null;
      this.phase = phase;this.image.src = phase.src;
      this.element.dataset.phase = phase.id;
      this.layoutSignature = '';
      logDiagnostic('sunflower-state', '向日葵时段图片发生变化', {
        previous, next: phase.id, label: phase.label, previewOverride: this.override,
        localTime: date.toISOString(), active: this.active, sleeping: this.sleeping,
      }, 'info');
    }
    this.element.setAttribute('aria-label', `向日葵 · ${phase.label}${this.override ? '（时段预览）' : '（系统时间）'}`);
    this.element.hidden = !this.active || !this.enabled;
    this.reposition();
    if (this.active && this.enabled && !this.sleeping && !document.hidden && !this.override) {
      this.timeout = setTimeout(() => this.refresh(), nextSunflowerUpdate(date));
    }
  }

  public reposition(): void {
    const anchor = this.getAnchor();
    if (!this.active || !anchor || anchor.peek !== 'none') {
      this.element.hidden = true;
      this.waterAnchor = null;
      return;
    }
    this.element.hidden = !this.enabled;
    const [left, top, right, bottom] = this.phase.bounds;
    const clock = {left:anchor.x,top:anchor.y,right:anchor.x+anchor.size,bottom:anchor.y+anchor.size};
    const box = positionSunflower(clock, {left:0,top:0,right:innerWidth,bottom:innerHeight}, anchor,
      (right-left)/(bottom-top), this.placementSlot);
    // The cup still uses the same layout slot when the flower is toggled off.
    this.waterAnchor = box;
    if (!this.enabled) return;
    const factor = box.height / (bottom-top);
    const rootBounds = this.root.getBoundingClientRect();
    const localX=box.x-rootBounds.left,localY=box.y-rootBounds.top;
    const signature = [Math.round(localX*2)/2,Math.round(localY*2)/2,box.width,box.height,factor,this.phase.id,box.slot].join(':');
    if (signature === this.layoutSignature) return;
    this.layoutSignature = signature;this.placementSlot=box.slot;
    Object.assign(this.element.style, {left:`${localX}px`,top:`${localY}px`,width:`${box.width}px`,height:`${box.height}px`});
    Object.assign(this.image.style, {left:`${-left*factor}px`,top:`${-top*factor}px`,width:`${1080*factor}px`,height:`${1080*factor}px`});
    logDiagnosticThrottled('sunflower-layout', 'sunflower-layout', '向日葵位置或尺寸更新', {
      phase: this.phase.id, placement: box, clock,
      keyboard: anchor.keyboardBounds ? { left:anchor.keyboardBounds.left, top:anchor.keyboardBounds.top,
        right:anchor.keyboardBounds.right, bottom:anchor.keyboardBounds.bottom } : null,
      anchor: { x:anchor.x, y:anchor.y, size:anchor.size, scale:anchor.scale, peek:anchor.peek },
      viewport: { width:innerWidth, height:innerHeight, dpr:devicePixelRatio },
    }, 5000, 'info');
  }

  private cancelTimer(): void { if (this.timeout !== null) clearTimeout(this.timeout);this.timeout = null; }
}
