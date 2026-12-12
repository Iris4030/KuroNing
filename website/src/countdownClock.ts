import { CLOCK_SOUND_DATABASE, readClockSoundKey, saveClockSoundKey } from '../../src/clockSoundChoices';
import { positionClockReminder } from '../../src/clockReminderLayout';
import type { BoyClockAnchor } from '../../src/boyClockLayout';
import { CountdownTimer, isCountdownMode, type CountdownMode } from '../../src/countdownTimer';
import { CountdownSound } from '../../src/countdownSound';
import type { ClockSettingsAction, ClockSettingsState } from '../../src/boyToolsState';
import { syncClockSettingsView } from '../../src/boyToolsView';
import './countdownClock.css';

interface ClockOptions {
  isAvailable?(): boolean;
  getObstacles?(): ReadonlyArray<{left:number;top:number;right:number;bottom:number}>;
  stage?: HTMLElement;
  onLayout?(): void;
  onSettingsChange?(state: ClockSettingsState): void;
  getAnchor(): BoyClockAnchor | null;
  onFinish(): void;
  onPointerAction(): void;
}

/** Local review component: its DOM never participates in canvas keyboard/mouse targeting. */
export class CountdownClock {
  private timer: CountdownTimer;
  private sound = new CountdownSound(CLOCK_SOUND_DATABASE,readClockSoundKey());
  private storage: Storage | null = null;
  private ticker: ReturnType<typeof setInterval> | null = null;
  private phase: ReturnType<CountdownTimer['snapshot']>['phase'];
  private signature = '';
  private layoutSignature = '';
  private widget = document.querySelector<HTMLElement>('#clock-widget')!;
  private face = document.querySelector<HTMLButtonElement>('#clock-face')!;
  private digits = document.querySelector<HTMLElement>('#clock-digits')!;
  private icon = document.querySelector<HTMLElement>('#clock-icon')!;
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
    this.face.onclick = (event) => {
      void this.applySettingsAction({ type: 'toggle' });
      // A mouse click returns typing focus to the stage. Tab/Enter activation
      // keeps button focus so keyboard-only timer controls remain accessible.
      if (event.detail > 0) this.options.onPointerAction();
    };
    document.querySelector<HTMLButtonElement>('#clock-reset')!.onclick = () => {
      void this.applySettingsAction({ type: 'reset' });
    };
    document.querySelector<HTMLButtonElement>('#clock-close')!.onclick = () => this.setMode('off');
    document.querySelectorAll<HTMLButtonElement>('[data-clock-mode]').forEach(button => button.onclick = () => {
      if (isCountdownMode(button.dataset.clockMode)) this.setMode(button.dataset.clockMode);
    });
    document.querySelector<HTMLButtonElement>('#clock-set-duration')!.onclick = () => {
      if (!this.minutes.reportValidity()) return;
      void this.applySettingsAction({ type: 'duration', minutes: Number(this.minutes.value) });
    };
    document.querySelector<HTMLButtonElement>('#clock-test')!.onclick = () => {
      void this.applySettingsAction({ type: 'test' });
    };
    this.volume.oninput = () => {
      void this.applySettingsAction({ type: 'volume', value: Number(this.volume.value) / 100 });
    };
    document.querySelector<HTMLButtonElement>('#clock-preview-sound')!.onclick = () => {
      void this.playSound();
    };
    document.querySelector<HTMLButtonElement>('#clock-stop-sound')!.onclick = () => { void this.applySettingsAction({ type: 'stop-sound' }); };
    const menuToggle = document.querySelector<HTMLButtonElement>('#boy-clock-toggle');
    const menuReset = document.querySelector<HTMLButtonElement>('#boy-clock-reset');
    if (menuToggle) menuToggle.onclick = () => { void this.applySettingsAction({ type: 'toggle' }); };
    if (menuReset) menuReset.onclick = () => { void this.applySettingsAction({ type: 'reset' }); };
    const fileInput = document.querySelector<HTMLInputElement>('#clock-audio')!;
    document.querySelector<HTMLButtonElement>('#boy-choose-sound')?.addEventListener('click', () => fileInput.click());
    fileInput.onchange = async () => {
      const file = fileInput.files?.[0];if (!file) return;
      try {
        const saved = await this.sound.choose(file);
        this.audioName.textContent = this.sound.name;
        this.status.textContent = saved ? '提示音已保存在本机，可点击试听' : '本次可用；浏览器未能保存音频，下次需重新选择';
      } catch (error) { this.status.textContent = error instanceof Error ? error.message : '音频选择失败，请重试'; }
      fileInput.value = '';
      this.notifySettings();
    };
    document.querySelector<HTMLButtonElement>('#clock-default-sound')!.onclick = async () => {
      const saved = await this.sound.restoreDefault();this.audioName.textContent = this.sound.name;
      this.status.textContent = saved ? '已恢复默认轻铃声' : '本次已恢复默认；浏览器未能保存设置';
      this.notifySettings();
    };
    void this.sound.restore().then(() => { this.audioName.textContent = this.sound.name;this.notifySettings(); });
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

  public refreshAvailability(): void { this.signature = '';this.sync(); }

  public getSettingsState(): ClockSettingsState {
    const state = this.timer.snapshot();
    return { mode: state.mode, visible: state.visible, enabled: state.enabled, phase: state.phase, label: state.label, minutes: state.durationMs / 60_000,
      activeSeconds: state.activeDurationMs / 1000, volume: this.sound.volume, audioName: readClockSoundKey()==='silent'?'无提示音':this.sound.name, status: this.status.textContent ?? '' };
  }

  public async applySettingsAction(action: ClockSettingsAction): Promise<void> {
    let message = '';
    switch (action.type) {
      case 'toggle': {
        if (!this.timer.snapshot().enabled) return;
        this.sync();const phase = this.timer.snapshot().phase;
        if (phase === 'running') this.timer.pause();
        else if (phase === 'finished') { this.sound.stop();this.timer.reset(); }
        else { this.sound.unlock();this.timer.start(); }
        break;
      }
      case 'reset': this.sound.stop();this.timer.reset();break;
      case 'enabled': this.setMode(action.value ? 'shown' : 'off');return;
      case 'mode': if (isCountdownMode(action.value)) this.setMode(action.value);return;
      case 'duration':
        if (!Number.isFinite(action.minutes) || action.minutes < 1 || action.minutes > 240) return;
        if (!this.timer.setDuration(action.minutes * 60_000)) return;
        this.minutes.value = String(action.minutes);this.sound.stop();message = this.timer.snapshot().enabled
          ? '时间已设定，可在此开始倒计时' : '时长已保存，开启时钟后可开始计时';break;
      case 'test':
        if (!this.timer.snapshot().enabled) return;
        this.sound.stop();this.sound.unlock();this.timer.start(5000);
        message = '5 秒体验已开始，正式时长仍保留为设定值';break;
      case 'volume':
        if (!Number.isFinite(action.value) || action.value < 0 || action.value > 1) return;
        this.sound.volume = action.value;this.volume.value = String(Math.round(action.value * 100));
        if (action.value === 0) this.sound.stop();
        try { this.storage?.setItem('kuroning-countdown-volume', String(action.value)); } catch { /* Optional. */ }
        break;
      case 'stop-sound': this.sound.stop();message = '提示音已停止';break;
      case 'reload-sound':
        if(action.storageKey){saveClockSoundKey(action.storageKey);await this.sound.selectStorageKey(action.storageKey);}
        else await this.sound.reload();this.audioName.textContent = this.sound.name;
        message = this.sound.name === action.expectedName ? '提示音已保存在本机，可点击试听' : '提示音未能同步，请重新选择文件';
        break;
    }
    this.sync();if (message) this.status.textContent = message;this.notifySettings();
  }

  private notifySettings(): void {
    const state = this.getSettingsState();
    syncClockSettingsView(document, state);
    this.options.onSettingsChange?.(state);
  }

  public reposition(): void {
    const anchor = this.options.getAnchor();
    this.widget.style.visibility = anchor ? 'visible' : 'hidden';
    if (!anchor || this.widget.hidden) { this.options.onLayout?.();return; }
    const stage = (this.options.stage ?? document.querySelector('#stage')!).getBoundingClientRect();
    const size = anchor.size;
    const x = Math.round(Math.max(0, Math.min(stage.width - size, anchor.x - stage.left)) * 2) / 2;
    const y = Math.round(Math.max(0, Math.min(stage.height - size, anchor.y - stage.top)) * 2) / 2;
    const signature = `${x}/${y}/${size}/${anchor.peek}`;
    if (signature !== this.layoutSignature) {
      this.layoutSignature = signature;
      this.widget.style.setProperty('--clock-size', `${size}px`);
      this.widget.style.setProperty('--clock-zoom', String(size / 46));
      this.widget.style.left = `${x}px`;this.widget.style.top = `${y}px`;
      this.widget.dataset.peek = anchor.peek;
    }
    if (!this.reminder.hidden) {
      this.reminder.style.width = `${Math.max(1, Math.min(180, stage.width - 16))}px`;
      this.reminder.style.maxHeight = `${Math.max(1, stage.height - 16)}px`;
      const measured = this.reminder.getBoundingClientRect();
      const p=positionClockReminder(stage,this.widget.getBoundingClientRect(),measured.width,measured.height,
        anchor.peek,[...(anchor.obstacles??[]),...(this.options.getObstacles?.()??[])]);
      this.reminder.style.left=`${p.x-stage.left-x}px`;this.reminder.style.top=`${p.y-stage.top-y}px`;
      this.reminder.style.right='auto';this.reminder.style.bottom='auto';
    }
    this.options.onLayout?.();
  }

  private setMode(mode: CountdownMode): void {
    if (mode === 'off') this.sound.stop();
    this.timer.setMode(mode);this.status.textContent = '';this.sync();
  }

  private async playSound(): Promise<void> {
    if (!this.timer.snapshot().enabled || this.options.isAvailable?.() === false || readClockSoundKey()==='silent') return;
    try { await this.sound.play(); }
    catch { this.status.textContent = '声音未能播放，请点击试听或重新选择音频；文字提醒仍会显示';this.notifySettings(); }
  }

  private sync(): void {
    if (this.options.isAvailable?.() === false) {
      if (this.ticker !== null) clearInterval(this.ticker);this.ticker = null;
      this.sound.stop();this.widget.hidden = true;this.options.onLayout?.();return;
    }
    this.timer.tick();const state = this.timer.snapshot();
    const finished = state.phase === 'finished' && this.phase !== 'finished';
    const phaseChanged = state.phase !== this.phase;
    this.phase = state.phase;
    if (state.phase === 'running' && this.ticker === null) {
      this.ticker = setInterval(() => this.sync(), 250);
    } else if (state.phase !== 'running' && this.ticker !== null) {
      clearInterval(this.ticker);this.ticker = null;
    }
    const signature = `${state.mode}/${state.phase}/${state.label}/${state.activeDurationMs}`;
    if (signature !== this.signature) {
      this.signature = signature;this.widget.hidden = !state.visible;
      this.widget.dataset.mode = state.mode;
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
          state.phase === 'finished' ? '时间到啦，点击时钟或「收起提醒」停止提示' :
          state.mode === 'hidden' ? state.phase === 'running' ? '时钟已隐藏，倒计时继续；到点仍会提醒' :
            state.phase === 'paused' ? '时钟已隐藏，计时已暂停' : '时钟已隐藏，可在此开始计时；到点仍会提醒' :
          state.phase === 'running' ? '计时中，点击时钟可暂停' :
          state.phase === 'paused' ? '已暂停，点击「继续」恢复计时' : '点击时钟或「开始」启动倒计时';
      }
      this.reposition();
    }
    if (finished) { this.options.onFinish();void this.playSound(); }
    this.notifySettings();
  }
}
