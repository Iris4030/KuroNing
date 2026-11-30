import { invoke } from '@tauri-apps/api/core';
import type { KuroCatEngine } from './catEngine';
import { dailyTypingDisplay } from './dailyTypingCounter';
import { CountdownClock } from '../website/src/countdownClock';
import './desktopBoyTools.css';

/** The tested clock, mounted independently of the desktop pet's canvas. */
export class DesktopBoyTools {
  private root = document.createElement('div');
  private dialog: HTMLElement;
  private clock: CountdownClock;
  private active = false;
  private boundsSignature = '';

  constructor(private engine: KuroCatEngine) {
    this.root.id = 'desktop-boy-tools';this.root.hidden = true;
    this.root.innerHTML = `
      <div id="clock-widget" hidden>
        <button id="clock-face" aria-label="闹钟 45:00，点击开始"><img id="clock-shell" alt="" draggable="false"><span id="clock-digits" role="timer">45:00</span><span id="clock-icon" aria-hidden="true">▶</span></button>
        <button id="clock-reset" class="clock-action" aria-label="重置闹钟" title="重置">↺</button><button id="clock-close" class="clock-action" aria-label="关闭闹钟" title="关闭并停止计时">×</button>
        <div id="clock-reminder" role="status" hidden></div>
      </div>
      <section id="boy-tools-dialog" role="dialog" aria-label="清爽少年小工具" hidden>
        <header>清爽少年小工具 <button id="boy-tools-close" aria-label="关闭小工具设置">×</button></header>
        <label>今日次数位置 <select id="boy-count-position"><option value="below">键盘下方</option><option value="bubble">人物旁气泡</option></select></label>
        <div id="clock-settings">
          <div class="clock-settings-row"><label><input id="clock-enabled" type="checkbox" checked>显示闹钟</label><label>时长 <input id="clock-minutes" type="number" min="1" max="240" value="45" aria-label="倒计时分钟">分钟</label><button id="clock-set-duration">设定时间</button><button id="clock-test">5 秒体验</button></div>
          <p class="clock-hint">点击钟面开始、暂停或继续。关闭闹钟会停止计时和提示；右键闹钟可打开设置。</p>
          <div class="clock-settings-row"><label>音量 <input id="clock-volume" type="range" min="0" max="100" value="35" aria-label="提示音量"></label><button id="clock-preview-sound">试听</button><button id="clock-stop-sound">停止声音</button></div>
          <div class="clock-settings-row"><label>提示音 <input id="clock-audio" type="file" accept="audio/*" aria-label="选择本地提示音"></label><button id="clock-default-sound">恢复默认铃声</button></div>
          <p class="clock-hint">当前：<span id="clock-audio-name">默认轻铃声</span>。音频保存在本机，不上传；最大 10 MB。</p><p id="clock-status" role="status"></p>
        </div>
      </section>`;
    document.body.append(this.root);
    this.dialog = this.root.querySelector('#boy-tools-dialog')!;
    const position = this.root.querySelector<HTMLSelectElement>('#boy-count-position')!;
    try { dailyTypingDisplay.position = localStorage.getItem('kuroning-boy-count-position') === 'bubble' ? 'bubble' : 'below'; } catch { /* Optional. */ }
    position.value = dailyTypingDisplay.position;
    position.onchange = () => {
      dailyTypingDisplay.position = position.value === 'bubble' ? 'bubble' : 'below';
      try { localStorage.setItem('kuroning-boy-count-position', dailyTypingDisplay.position); } catch { /* Optional. */ }
      this.engine.resize();
    };
    this.clock = new CountdownClock({
      stage: this.root, minSize: 36, maxSize: 58,
      getAnchor: () => {
        const bounds = engine.getKeyboardClientBounds(), logical = engine.getLogicalSize();
        const scale = Math.min(innerWidth / logical.w, innerHeight / logical.h), size = Math.max(36, Math.min(58, scale * 76));
        // Use the empty space above the keyboard's right edge, never a key cap.
        return { right: window.innerWidth - size - 9, bottom: bounds.top - 4, scale };
      },
      onFinish: () => { if (this.active) engine.triggerHappyDemo(2400); },
      onPointerAction: () => {}, onLayout: () => this.syncBounds(),
    });
    this.root.querySelector<HTMLButtonElement>('#boy-tools-close')!.onclick = () => this.showSettings(false);
    this.root.querySelector('#clock-widget')!.addEventListener('contextmenu', event => {
      event.preventDefault();event.stopPropagation();this.showSettings(true);
    });
    this.root.addEventListener('keydown', event => { if (event.key === 'Escape') this.showSettings(false); });
    this.root.addEventListener('pointerdown', event => event.stopPropagation());
    window.addEventListener('resize', () => this.syncBounds());
  }

  public setActive(active: boolean): void {
    this.active = active;this.root.hidden = !active;
    if (!active) this.dialog.hidden = true;
    this.clock.reposition();this.syncBounds();
  }

  public showSettings(open = true): void {
    if (!this.active) return;
    this.dialog.hidden = !open;this.syncBounds();
    if (open) this.root.querySelector<HTMLButtonElement>('#boy-tools-close')!.focus();
  }

  private syncBounds(): void {
    const bounds = this.active ? ['#clock-widget', '#boy-tools-dialog'].flatMap(selector => {
      const element = this.root.querySelector<HTMLElement>(selector)!;
      if (element.hidden) return [];
      const r = element.getBoundingClientRect();
      return [[Math.max(0, r.left - 4) / innerWidth, Math.max(0, r.top - 4) / innerHeight,
        Math.min(innerWidth, r.right + 4) / innerWidth, Math.min(innerHeight, r.bottom + 4) / innerHeight]];
    }) : [];
    const signature = JSON.stringify(bounds);
    if (signature === this.boundsSignature) return;
    this.boundsSignature = signature;
    void invoke('set_boy_widget_bounds', { bounds }).catch(() => {});
  }
}
