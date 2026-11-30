import clockUrl from '../../src/assets/clean-boy-b/countdown-clock.png';
import { CountdownTimer } from '../../src/countdownTimer';
import { CountdownSound } from '../../src/countdownSound';
import './countdownClock.css';

interface ClockOptions {
  stage?: HTMLElement;
  minSize?: number;
  maxSize?: number;
  onLayout?(): void;
  getAnchor(): { right: number; bottom: number; scale: number } | null;
  onFinish(): void;
  onPointerAction(): void;
}

/** Local review component: its DOM never participates in canvas keyboard/mouse targeting. */
export class CountdownClock {
  private timer: CountdownTimer;
  private sound = new CountdownSound();
  private storage: Storage | null = null;
  private ticker: ReturnType<typeof setInterval> | null = null;
  private phase: ReturnType<CountdownTimer['snapshot']>['phase'];
  private signature = '';
  private widget = document.querySelector<HTMLElement>('#clock-widget')!;
  private face = document.querySelector<HTMLButtonElement>('#clock-face')!;
  private digits = document.querySelector<HTMLElement>('#clock-digits')!;
  private icon = document.querySelector<HTMLElement>('#clock-icon')!;
  private enabled = document.querySelector<HTMLInputElement>('#clock-enabled')!;
  private reminder = document.querySelector<HTMLElement>('#clock-reminder')!;
  private minutes = document.querySelector<HTMLInputElement>('#clock-minutes')!;
  private volume = document.querySelector<HTMLInputElement>('#clock-volume')!;
  private status = document.querySelector<HTMLElement>('#clock-status')!;
  private audioName = document.querySelector<HTMLElement>('#clock-audio-name')!;

  constructor(private options: ClockOptions) {
    try { this.storage = window.localStorage; } catch { /* Memory-only preview is also usable. */ }
    this.timer = new CountdownTimer(this.storage);this.phase = this.timer.snapshot().phase;
    try {
      const value = Number(this.storage?.getItem('kuroning-countdown-volume') ?? '0.35');
      if (Number.isFinite(value) && value >= 0 && value <= 1) this.sound.volume = value;
    } catch { /* Use the default quiet volume. */ }
    this.volume.value = String(Math.round(this.sound.volume * 100));
    this.minutes.value = String(this.timer.snapshot().durationMs / 60_000);
    document.querySelector<HTMLImageElement>('#clock-shell')!.src = clockUrl;
    this.face.onclick = (event) => {
      this.sync();const phase = this.timer.snapshot().phase;
      if (phase === 'running') this.timer.pause();
      else if (phase === 'finished') { this.sound.stop();this.timer.reset(); }
      else { this.sound.unlock();this.timer.start(); }
      this.sync();
      // A mouse click returns typing focus to the stage. Tab/Enter activation
      // keeps button focus so keyboard-only timer controls remain accessible.
      if (event.detail > 0) this.options.onPointerAction();
    };
    document.querySelector<HTMLButtonElement>('#clock-reset')!.onclick = () => {
      this.sound.stop();this.timer.reset();this.sync();
    };
    document.querySelector<HTMLButtonElement>('#clock-close')!.onclick = () => this.setEnabled(false);
    this.enabled.onchange = () => this.setEnabled(this.enabled.checked);
    document.querySelector<HTMLButtonElement>('#clock-set-duration')!.onclick = () => {
      if (!this.minutes.reportValidity()) return;
      if (this.timer.setDuration(Number(this.minutes.value) * 60_000)) {
        this.sound.stop();this.sync();this.status.textContent = '时间已设定，点击钟面开始';
      }
    };
    document.querySelector<HTMLButtonElement>('#clock-test')!.onclick = () => {
      this.sound.stop();this.sound.unlock();this.timer.start(5000);this.sync();
      this.status.textContent = '5 秒体验已开始，正式时长仍保留为设定值';
    };
    this.volume.oninput = () => {
      this.sound.volume = Number(this.volume.value) / 100;
      if (this.sound.volume === 0) this.sound.stop();
      try { this.storage?.setItem('kuroning-countdown-volume', String(this.sound.volume)); } catch { /* Optional. */ }
    };
    document.querySelector<HTMLButtonElement>('#clock-preview-sound')!.onclick = () => {
      void this.playSound();
    };
    document.querySelector<HTMLButtonElement>('#clock-stop-sound')!.onclick = () => this.sound.stop();
    const fileInput = document.querySelector<HTMLInputElement>('#clock-audio')!;
    fileInput.onchange = async () => {
      const file = fileInput.files?.[0];if (!file) return;
      try {
        const saved = await this.sound.choose(file);
        this.audioName.textContent = this.sound.name;
        this.status.textContent = saved ? '提示音已保存在本机，可点击试听' : '本次可用；浏览器未能保存音频，下次需重新选择';
      } catch (error) { this.status.textContent = error instanceof Error ? error.message : '音频选择失败，请重试'; }
      fileInput.value = '';
    };
    document.querySelector<HTMLButtonElement>('#clock-default-sound')!.onclick = async () => {
      const saved = await this.sound.restoreDefault();this.audioName.textContent = this.sound.name;
      this.status.textContent = saved ? '已恢复默认轻铃声' : '本次已恢复默认；浏览器未能保存设置';
    };
    void this.sound.restore().then(() => { this.audioName.textContent = this.sound.name; });
    window.addEventListener('resize', () => this.reposition());
    window.addEventListener('focus', () => this.sync());
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.sync(); });
    new ResizeObserver(() => this.reposition()).observe(this.options.stage ?? document.querySelector('#stage')!);
    window.addEventListener('pagehide', () => {
      if (this.ticker !== null) clearInterval(this.ticker);this.ticker = null;this.sound.stop();
    });
    window.addEventListener('pageshow', () => this.sync());
    this.sync();
  }

  public reposition(): void {
    const anchor = this.options.getAnchor();
    this.widget.style.visibility = anchor ? 'visible' : 'hidden';
    if (!anchor || this.widget.hidden) { this.options.onLayout?.();return; }
    const stage = (this.options.stage ?? document.querySelector('#stage')!).getBoundingClientRect();
    const size = Math.max(this.options.minSize ?? 65, Math.min(this.options.maxSize ?? 96, anchor.scale * 76));
    const x = Math.max(0, Math.min(stage.width - size + 5, anchor.right - stage.left + 1));
    const y = Math.max(0, Math.min(stage.height - size, anchor.bottom - stage.top - size * 0.94 + 5));
    this.widget.style.setProperty('--clock-size', `${size}px`);
    this.widget.style.left = `${x}px`;this.widget.style.top = `${y}px`;
    this.options.onLayout?.();
  }

  private setEnabled(enabled: boolean): void {
    this.sound.stop();this.timer.setEnabled(enabled);this.sync();
  }

  private async playSound(): Promise<void> {
    try { await this.sound.play(); }
    catch { this.status.textContent = '声音未能播放，请点击试听或重新选择音频；文字提醒仍会显示'; }
  }

  private sync(): void {
    this.timer.tick();const state = this.timer.snapshot();
    const finished = state.phase === 'finished' && this.phase !== 'finished';
    const phaseChanged = state.phase !== this.phase;
    this.phase = state.phase;
    if (state.phase === 'running' && this.ticker === null) {
      this.ticker = setInterval(() => this.sync(), 250);
    } else if (state.phase !== 'running' && this.ticker !== null) {
      clearInterval(this.ticker);this.ticker = null;
    }
    const signature = `${state.enabled}/${state.phase}/${state.label}/${state.activeDurationMs}`;
    if (signature !== this.signature) {
      this.signature = signature;this.widget.hidden = !state.enabled;this.enabled.checked = state.enabled;
      this.widget.dataset.phase = state.phase;this.digits.textContent = state.label;
      const action = state.phase === 'running' ? '暂停' : state.phase === 'finished' ? '收起提醒' :
        state.phase === 'paused' ? '继续' : '开始';
      this.face.setAttribute('aria-label', `闹钟 ${state.label}，点击${action}`);
      this.face.title = `${state.label} · 点击${action}`;
      this.icon.textContent = state.phase === 'running' ? 'Ⅱ' : state.phase === 'finished' ? '✓' : '▶';
      this.reminder.hidden = state.phase !== 'finished';
      this.reminder.textContent = state.activeDurationMs === 5000 ? '时间到啦！\n点击闹钟收起提醒' : '时间到啦，休息一下吧！\n点击闹钟收起提醒';
      if (phaseChanged || this.status.textContent === '') {
        this.status.textContent = !state.enabled ? '闹钟已关闭，计时和提示均已停止' :
          state.phase === 'running' ? '计时中，点击钟面可暂停' :
          state.phase === 'paused' ? '已暂停，点击钟面继续' :
          state.phase === 'finished' ? '时间到啦，点击闹钟可收起提醒并停止声音' : '点击钟面开始倒计时';
      }
      this.reposition();
    }
    if (finished) { this.options.onFinish();void this.playSound(); }
  }
}
