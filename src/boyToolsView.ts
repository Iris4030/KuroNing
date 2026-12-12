import type { ClockSettingsState, WaterSettingsState } from './boyToolsState';

/** The desktop owner and original menu use exactly the same selected states. */
export function syncClockSettingsView(root: ParentNode, state: ClockSettingsState): void {
  root.querySelectorAll<HTMLButtonElement>('[data-clock-mode]').forEach(button => {
    const active = button.dataset.clockMode === state.mode;
    button.classList.toggle('active', active);button.setAttribute('aria-pressed', String(active));
  });
  const text = (selector: string, value: string) => { const el = root.querySelector(selector);if (el) el.textContent = value; };
  text('#boy-clock-remaining', state.label);
  text('#boy-clock-phase', !state.enabled ? '已关闭' : state.phase === 'running' ? '计时中' :
    state.phase === 'paused' ? '已暂停' : state.phase === 'finished' ? '时间到' : '未开始');
  text('#boy-clock-toggle', state.phase === 'running' ? '暂停' : state.phase === 'paused' ? '继续' : state.phase === 'finished' ? '收起提醒' : '开始');
  text('#clock-volume-value', `${Math.round(state.volume * 100)}%`);
  root.querySelector<HTMLElement>('#clock-volume')?.style.setProperty('--clock-volume', `${Math.round(state.volume * 100)}%`);
  const test = root.querySelector<HTMLButtonElement>('#clock-test');
  if (test) test.hidden = state.phase === 'running' || state.phase === 'paused';
  for (const selector of ['#boy-clock-toggle', '#boy-clock-reset', '#clock-test', '#clock-preview-sound']) {
    const button = root.querySelector<HTMLButtonElement>(selector);if (button) button.disabled = !state.enabled;
  }
}

export function syncCountPositionView(root: ParentNode, position: 'below' | 'bubble'): void {
  root.querySelectorAll<HTMLButtonElement>('[data-count-position]').forEach(button => {
    const active = button.dataset.countPosition === position;
    button.classList.toggle('active', active);button.setAttribute('aria-pressed', String(active));
  });
}

export function syncSunflowerSettingsView(root: ParentNode, enabled: boolean): void {
  root.querySelectorAll<HTMLButtonElement>('[data-sunflower-enabled]').forEach(button => {
    const active = (button.dataset.sunflowerEnabled === 'true') === enabled;
    button.classList.toggle('active', active);button.setAttribute('aria-pressed', String(active));
  });
}

export function syncWaterSettingsView(root: ParentNode, state: WaterSettingsState): void {
  root.querySelectorAll<HTMLButtonElement>('[data-water-enabled]').forEach(button => {
    const active = (button.dataset.waterEnabled === 'true') === state.enabled;
    button.classList.toggle('active', active);button.setAttribute('aria-pressed', String(active));
  });
  const input = root.querySelector<HTMLInputElement>('#water-minutes');
  if (input && input.ownerDocument.activeElement !== input) input.value = String(state.minutes);
  const status = root.querySelector('#water-settings-status');
  if (status) status.textContent = !state.enabled ? '已关闭' : state.phase === 'due' ? '满杯 · 到点了，请在杯子旁选择' :
    state.phase === 'snoozed' ? `满杯 · ${state.label} 后再提醒` : `空杯 · ${state.label} 后提醒`;
  const test = root.querySelector<HTMLButtonElement>('#water-test');if (test) test.disabled = !state.enabled;
}
