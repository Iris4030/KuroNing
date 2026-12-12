import type { ClockSettingsState, WaterSettingsState } from './boyToolsState';
import { readSelectedWaterSoundKey } from './waterReminderSounds';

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
  const minutes = root.querySelector<HTMLInputElement>('#clock-minutes');
  if(minutes)minutes.disabled=!state.enabled||state.phase==='running'||state.phase==='paused';
  const progress=root.querySelector<HTMLProgressElement>('#clock-progress');
  if(progress){progress.hidden=state.phase!=='running'&&state.phase!=='paused';const parts=state.label.split(':').map(Number);progress.value=Math.max(0,Math.min(100,(1-(parts[0]*60+parts[1])/(state.activeSeconds??state.minutes*60))*100));}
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
    const active = button.dataset.sunflowerEnabled === 'toggle' ? enabled : (button.dataset.sunflowerEnabled === 'true') === enabled;
    button.classList.toggle('active',active);button.classList.toggle('is-on',active);
    button.setAttribute(button.getAttribute('role')==='switch'?'aria-checked':'aria-pressed',String(active));
  });
}

export function syncWaterSettingsView(root: ParentNode, state: WaterSettingsState): void {
  let waterMode = 'always';
  try { waterMode = localStorage.getItem('kuroning-water-display-mode') ?? 'always'; } catch { /* Default to a persistent empty cup. */ }
  if (!state.enabled) waterMode = 'off';
  if (waterMode !== 'always' && waterMode !== 'off') waterMode = 'reminder';
  root.querySelectorAll<HTMLButtonElement>('[data-water-mode]').forEach(button => {
    const active = button.dataset.waterMode === waterMode;
    button.classList.toggle('active', active);button.setAttribute('aria-pressed', String(active));
  });
  const text = (selector: string, value: string) => { const el = root.querySelector(selector);if (el) el.textContent = value; };
  const input = root.querySelector<HTMLInputElement>('#water-minutes');
  if (input && input.ownerDocument.activeElement !== input) input.value = String(state.minutes);
  const mode = waterMode === 'always' ? '空杯常驻' : '到点显示';
  const phase = state.phase === 'waiting' ? 'running' : state.phase;
  const labels: Record<string,string> = { ready:`未开始 · ${mode}`, running:`下次提醒 · ${mode}`,
    paused:`已暂停 · ${mode}`, snoozed:`稍后提醒 · ${mode}`, test:`5 秒体验中 · ${mode}`,
    due:'时间到 · 满杯提醒', drank:'已喝 · 空杯' };
  text('#water-time', state.label);
  text('#water-phase', !state.enabled ? '已关闭' : labels[phase] ?? '未开始');
  text('#water-settings-status', !state.enabled ? '已关闭' : labels[phase] ?? '未开始');
  const toggle = root.querySelector<HTMLButtonElement>('#water-toggle');
  if (toggle) { toggle.textContent = ({ready:'开始',running:'暂停',paused:'继续',snoozed:'暂停',test:'体验中',due:'开始',drank:'开始'} as Record<string,string>)[phase] ?? '开始';
    toggle.hidden = phase === 'due' || phase === 'drank';toggle.disabled = !state.enabled || phase === 'test'; }
  const drank = root.querySelector<HTMLButtonElement>('#water-drank');if (drank) drank.hidden = phase !== 'due';
  const snooze = root.querySelector<HTMLButtonElement>('#water-snooze');if (snooze) snooze.hidden = phase !== 'due';
  const reset = root.querySelector<HTMLButtonElement>('#water-reset');if (reset) { reset.hidden = phase === 'due';reset.disabled = !state.enabled || phase === 'test'; }
  const test = root.querySelector<HTMLButtonElement>('#water-test');if (test) { test.disabled = !state.enabled;test.hidden = phase !== 'ready'; }
  const settings = root.querySelector<HTMLButtonElement>('#water-settings-toggle');if (settings) settings.disabled = !state.enabled;
  const config = root.querySelector<HTMLElement>('#water-config');
  if (input) input.disabled = !state.enabled || phase !== 'ready';
  const volume = root.querySelector<HTMLInputElement>('#water-volume');
  if (volume && volume.ownerDocument.activeElement !== volume) volume.value = String(Math.round(state.volume * 100));
  text('#water-volume-value', `${Math.round(state.volume * 100)}%`);
  const waterAudioName = state.soundMuted ? '无提示音' : state.audioName === '默认轻铃声' ? '默认提示音' : state.audioName;
  text('#water-audio-name', waterAudioName);
  const defaultSound = root.querySelector<HTMLButtonElement>('#water-default-sound');
  if (defaultSound) defaultSound.setAttribute('aria-pressed', String(!state.soundMuted && readSelectedWaterSoundKey() === 'default'));
  const noSoundButton = root.querySelector<HTMLButtonElement>('#water-no-sound');
  if (noSoundButton) noSoundButton.textContent = state.soundMuted ? '✓ 无提示音' : '♩ 无提示音';
  const customSounds = root.querySelector<HTMLElement>('#water-custom-sounds');
  if (customSounds) {
    const selectedKey = readSelectedWaterSoundKey();
    const signature = JSON.stringify([selectedKey,state.audioChoices]);
    if (customSounds.dataset.signature === signature) return;
    customSounds.dataset.signature = signature;
    const fragment = document.createDocumentFragment();
    for (const choice of state.audioChoices) {
      const row = document.createElement('div');row.className = 'boy-tools-sound-row';
      const select = document.createElement('button');select.type = 'button';select.className = 'water-sound-choice';
      select.dataset.waterSoundAction = 'select';select.dataset.key = choice.key;select.textContent = choice.name;
      select.setAttribute('aria-pressed',String(selectedKey === choice.key));
      const actions = document.createElement('div');actions.className = 'boy-tools-text-actions';
      const preview = document.createElement('button');preview.type = 'button';preview.dataset.waterSoundAction = 'preview';
      preview.dataset.key = choice.key;preview.textContent = '试听';
      const remove = document.createElement('button');remove.type = 'button';remove.dataset.waterSoundAction = 'remove';
      remove.dataset.key = choice.key;remove.textContent = '删除';
      actions.append(preview,remove);row.append(select,actions);fragment.append(row);
    }
    customSounds.replaceChildren(fragment);
  }
  const progress = root.querySelector<HTMLProgressElement>('#water-progress');
  if (progress) {
    const visible = ['running','paused','snoozed','test'].includes(phase);progress.hidden = !visible;
    const total = phase === 'test' ? 5 : phase === 'snoozed' ? 300 : state.minutes * 60;
    progress.value = visible ? Math.max(0,Math.min(100,(1-(Number(state.label.split(':')[0])*60+Number(state.label.split(':')[1]))/total)*100)) : 0;
  }
  const soundMenu = root.querySelector<HTMLElement>('#water-sound-menu');
  const soundToggle = root.querySelector<HTMLButtonElement>('#water-sound-toggle');
  if (config && soundMenu && config.hidden) soundMenu.hidden = true;
  if (soundToggle && soundMenu) soundToggle.setAttribute('aria-expanded', String(!soundMenu.hidden));
  const noSound = root.querySelector<HTMLButtonElement>('#water-no-sound');
  if (noSound) noSound.setAttribute('aria-pressed', String(state.soundMuted));
}
