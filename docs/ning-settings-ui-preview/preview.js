import { checkLatestReleaseVersion } from '../../src/appRelease.ts';
import { CountdownSound } from '../../src/countdownSound.ts';
import { setPreviewLocale, translatePreview } from '../ning-widget-layout-preview/previewLocale.js?v=6';

const byId = (id) => document.getElementById(id);
const shortcutDefaults = { macos: 'Command＋H', windows: 'Ctrl＋H' };
const modeShortcutDefault = 'Command＋Option＋H';
const search = new URLSearchParams(location.search);
const embedded = search.has('embed') && window.parent !== window;
document.documentElement.classList.toggle('embedded', embedded);
const reminderSounds = { timer: new CountdownSound(), water: new CountdownSound() };
const localAudio = { timer: new Map(), water: new Map() };
const activeAudio = { timer: null, water: null };
let choosingSound = null;

function initialSettings(platform) {
  return {
    scale: 100, opacity: 100, volume: 35, waterVolume: 35,
    keyboard: platform === 'macos' ? 'macbook' : '65', orientation: 'ning', color: 'white',
    pointer: 'mouse', tablet: 'off', headphones: 'auto', clickthrough: false,
    typingSound: true, privacy: true, bubbles: true, reactionSound: true, count: true,
    timerMode: 'shown', sunflower: true, dog: true, waterMode: 'always',
    visible: true,
    accessibilityGranted: !['missing', 'accessibility-missing'].includes(search.get('permission')),
    shortcut: shortcutDefaults[platform],
    macMode: 'accessory', modeShortcut: modeShortcutDefault, top: true, startup: true, fps: '60', language: 'auto',
    timer: { minutes: 45, remaining: 45 * 60, endAt: null, phase: 'ready', testBackup: null, reminder: null },
    timerConfigOpen: false, soundMenuOpen: false, previewingSound: null,
    water: { minutes: 30, remaining: 30 * 60, endAt: null, phase: 'ready', pausedFrom: 'running', emptyUntil: null, testBackup: null, notified: false },
    waterConfigOpen: false, waterSoundMenuOpen: false, waterPreviewingSound: null,
    audio: '默认铃声', audioFiles: [],
    waterAudio: '默认提示音', waterAudioFiles: [],
  };
}

const profiles = { macos: initialSettings('macos'), windows: initialSettings('windows') };
let platform = search.get('platform') === 'windows' ? 'windows' : 'macos';
let state = profiles[platform];
let recordingShortcut = null;
const tabs = Array.from(document.querySelectorAll('[role=tab]'));
let previousSnapshot = '';

function send(type, data) {
  if (embedded) window.parent.postMessage({ type, ...data }, location.origin);
}

function publish() {
  const { keyboard, orientation, color, pointer, tablet, headphones, scale, opacity, visible,
    clickthrough, typingSound, reactionSound, bubbles, count, privacy, sunflower, dog,
    timerMode, waterMode, shortcut, modeShortcut, macMode, fps, language } = state;
  const snapshot = {
    keyboard, orientation, color, pointer, tablet, headphones, scale, opacity, visible,
    clickthrough, typingSound, reactionSound, bubbles, count, privacy, sunflower, dog,
    timerMode, timerMinutes: state.timer.minutes, timerPhase: state.timer.phase,
    timerReminder: state.timer.reminder, time: formatTime(state.timer.remaining),
    waterMode, waterMinutes: state.water.minutes, waterPhase: state.water.phase,
    waterTime: formatTime(state.water.remaining), shortcut, modeShortcut, macMode, fps, language,
  };
  const signature = JSON.stringify(snapshot);
  if (signature === previousSnapshot) return;
  previousSnapshot = signature;
  send('ning-preview-settings', { state: snapshot });
}

function stopSound(which) {
  reminderSounds[which].stop();
  activeAudio[which]?.pause();
  activeAudio[which] = null;
}

function playSound(which, selection) {
  stopSound(which);
  const isWater = which === 'water';
  const name = selection ?? (isWater ? state.waterAudio : state.audio);
  const volume = (isWater ? state.waterVolume : state.volume) / 100;
  if (name === '无提示音' || volume <= 0) return;
  const error = () => displayFeedback('提示音无法播放，请检查浏览器声音权限或换一个音频文件');
  const track = localAudio[which].get(name);
  if (track) {
    const audio = new Audio(track);
    activeAudio[which] = audio;
    audio.volume = volume;
    audio.addEventListener('ended', () => { if (activeAudio[which] === audio) activeAudio[which] = null; });
    void audio.play().catch(error);
  } else {
    reminderSounds[which].volume = volume;
    void reminderSounds[which].play().catch(error);
  }
}

function unlockSound(which) {
  reminderSounds[which].volume = (which === 'water' ? state.waterVolume : state.volume) / 100;
  if ((which === 'water' ? state.waterAudio : state.audio) !== '无提示音') reminderSounds[which].unlock();
}

function displayFeedback(message = '') {
  const feedback = byId('feedback');
  feedback.textContent = message;
  feedback.hidden = !message;
}

function savePreviewReport() {
  const fileName = `WithNing-diagnostics-${Math.floor(Date.now() / 1000)}.json`;
  const report = JSON.stringify({ generatedAt: new Date().toISOString(), previewOnly: true,
    note: '本地设置预览生成的示例报告；正式应用会保存实际诊断数据。', settings: state }, null, 2);
  const url = URL.createObjectURL(new Blob([report], { type: 'application/json' }));
  const link = document.createElement('a');link.href = url;link.download = fileName;link.click();
  URL.revokeObjectURL(url);
  byId('report-path').value = `浏览器下载目录/${fileName}`;
  byId('saved-report-path').hidden = false;
  displayFeedback('示例报告已下载；浏览器预览只能显示下载目录和文件名。');
}

function selectTab(tab) {
  for (const item of tabs) {
    const selected = item === tab;
    item.setAttribute('aria-selected', String(selected));
    item.tabIndex = selected ? 0 : -1;
    byId(item.getAttribute('aria-controls')).hidden = !selected;
  }
  byId('directory-body').scrollTop = 0;
  stopRecordingShortcut();
  displayFeedback();
}

function formatTime(seconds) {
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

function secondsUntil(endAt, now) {
  return Math.max(0, Math.ceil((endAt - now) / 1000));
}

function renderSoundMenu() {
  const list = byId('timer-custom-sounds');
  list.replaceChildren();
  for (const name of state.audioFiles) {
    const row = document.createElement('div');
    row.className = 'timer-sound-item';
    const choice = document.createElement('button');
    choice.type = 'button';
    choice.className = 'sound-choice';
    choice.dataset.sound = name;
    choice.textContent = name;
    const preview = document.createElement('button');
    preview.type = 'button';
    preview.className = 'sound-preview';
    preview.dataset.previewSound = name;
    preview.setAttribute('aria-label', `${state.previewingSound === name ? '停止试听' : '试听'}${name}`);
    preview.textContent = state.previewingSound === name ? '■' : '▶';
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'sound-remove';
    remove.dataset.removeSound = name;
    remove.setAttribute('aria-label', `删除${name}`);
    remove.textContent = '×';
    row.append(choice, preview, remove);
    list.append(row);
  }
  for (const button of document.querySelectorAll('#timer-sound-menu [data-sound]')) {
    button.setAttribute('aria-pressed', String(button.dataset.sound === state.audio));
  }
  const defaultPreview = document.querySelector('[data-preview-sound="默认铃声"]');
  defaultPreview.textContent = state.previewingSound === '默认铃声' ? '■' : '▶';
  defaultPreview.setAttribute('aria-label', `${state.previewingSound === '默认铃声' ? '停止试听' : '试听'}默认铃声`);
}

function renderWaterSoundMenu() {
  const list = byId('water-custom-sounds');
  list.replaceChildren();
  for (const name of state.waterAudioFiles) {
    const row = document.createElement('div');
    row.className = 'timer-sound-item';
    const choice = document.createElement('button');
    choice.type = 'button';
    choice.className = 'sound-choice';
    choice.dataset.waterSound = name;
    choice.textContent = name;
    const preview = document.createElement('button');
    preview.type = 'button';
    preview.className = 'sound-preview';
    preview.dataset.previewWaterSound = name;
    preview.setAttribute('aria-label', `${state.waterPreviewingSound === name ? '停止试听' : '试听'}${name}`);
    preview.textContent = state.waterPreviewingSound === name ? '■' : '▶';
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'sound-remove';
    remove.dataset.removeWaterSound = name;
    remove.setAttribute('aria-label', `删除${name}`);
    remove.textContent = '×';
    row.append(choice, preview, remove);
    list.append(row);
  }
  for (const button of document.querySelectorAll('#water-sound-menu [data-water-sound]')) {
    button.setAttribute('aria-pressed', String(button.dataset.waterSound === state.waterAudio));
  }
  const defaultPreview = document.querySelector('[data-preview-water-sound="默认提示音"]');
  defaultPreview.textContent = state.waterPreviewingSound === '默认提示音' ? '■' : '▶';
  defaultPreview.setAttribute('aria-label', `${state.waterPreviewingSound === '默认提示音' ? '停止试听' : '试听'}默认提示音`);
}

function renderClocks() {
  const now = Date.now();
  const timer = state.timer;
  if (timer.endAt !== null) {
    timer.remaining = secondsUntil(timer.endAt, now);
    if (timer.remaining === 0) {
      timer.endAt = null;
      playSound('timer');
      timer.reminder = timer.phase === 'test' ? 'test' : 'normal';
      if (timer.phase === 'test' && timer.testBackup) {
        const backup = timer.testBackup;
        timer.testBackup = null;
        timer.minutes = backup.minutes;
        timer.remaining = backup.remaining;
        timer.phase = backup.phase;
        timer.endAt = backup.phase === 'running' ? Date.now() + backup.remaining * 1000 : null;
        byId('timer-minutes').value = timer.minutes;
      } else timer.phase = 'done';
    }
  }
  const timerPhase = { ready: '未开始', running: `计时中 · 共 ${timer.minutes} 分钟`, paused: `已暂停 · 共 ${timer.minutes} 分钟`, done: '时间到', test: '5 秒体验中' };
  const timerOff = state.timerMode === 'off';
  byId('timer-time').value = formatTime(timer.remaining);
  byId('timer-status').textContent = timerOff ? '已关闭' : timer.reminder ? '时间到 · 请休息一下' : timerPhase[timer.phase];
  byId('timer-start').textContent = timer.reminder ? '收起提醒' : { ready: '开始', running: '暂停', paused: '继续', done: '开始', test: '体验中' }[timer.phase];
  byId('timer-start').disabled = timerOff || timer.phase === 'test';
  byId('timer-reset').disabled = timerOff || timer.phase === 'test';
  byId('timer-settings-toggle').disabled = timerOff;
  byId('timer-settings-toggle').setAttribute('aria-expanded', String(state.timerConfigOpen));
  byId('timer-config').hidden = !state.timerConfigOpen;
  byId('timer-sound-menu').hidden = !state.timerConfigOpen || !state.soundMenuOpen;
  byId('timer-sound-toggle').setAttribute('aria-expanded', String(state.soundMenuOpen && state.timerConfigOpen));
  byId('timer-minutes').disabled = timerOff || ['running', 'paused', 'test'].includes(timer.phase);
  byId('timer-test').disabled = timerOff;
  byId('timer-test').hidden = ['running', 'paused', 'test'].includes(timer.phase);
  const progress = byId('timer-progress');
  progress.hidden = !['running', 'paused', 'test'].includes(timer.phase);
  progress.value = Math.max(0, Math.min(100, (1 - timer.remaining / (timer.phase === 'test' ? 5 : timer.minutes * 60)) * 100));

  const water = state.water;
  if (water.phase === 'drank' && water.emptyUntil !== null && now >= water.emptyUntil) {
    water.emptyUntil = null;
    if (water.testBackup) restoreWaterTest();
    else water.phase = 'running';
  }
  if (water.endAt !== null) {
    water.remaining = secondsUntil(water.endAt, now);
    if (water.remaining === 0) {
      water.endAt = null;
      water.phase = 'due';
      water.notified = false;
    }
  }
  if (water.phase === 'due' && !water.notified && state.visible) {
    water.notified = true;
    playSound('water');
  }
  const waterOff = state.waterMode === 'off';
  const cupRest = state.waterMode === 'always' ? '空杯常驻' : '到点显示';
  const waterPhase = {
    ready: `未开始 · ${cupRest}`, running: `下次提醒 · ${cupRest}`,
    paused: `已暂停 · ${cupRest}`, snoozed: `稍后提醒 · ${cupRest}`,
    test: `5 秒体验中 · ${cupRest}`, due: '时间到 · 满杯提醒', drank: '已喝 · 空杯',
  };
  byId('water-time').value = formatTime(water.remaining);
  byId('water-status').textContent = waterOff ? '已关闭' : waterPhase[water.phase];
  byId('water-start').textContent = { ready: '开始', running: '暂停', paused: '继续', snoozed: '暂停', test: '体验中', due: '开始', drank: '开始' }[water.phase];
  byId('water-start').hidden = ['due', 'drank'].includes(water.phase);
  byId('water-start').disabled = waterOff || water.phase === 'test';
  byId('water-drank').hidden = water.phase !== 'due';
  byId('water-later').hidden = water.phase !== 'due';
  byId('water-reset').hidden = water.phase === 'due';
  byId('water-reset').disabled = waterOff || water.phase === 'test';
  byId('water-test').hidden = !['ready'].includes(water.phase);
  byId('water-test').disabled = waterOff;
  byId('water-settings-toggle').disabled = waterOff;
  byId('water-settings-toggle').setAttribute('aria-expanded', String(state.waterConfigOpen));
  byId('water-config').hidden = !state.waterConfigOpen;
  byId('water-sound-menu').hidden = !state.waterConfigOpen || !state.waterSoundMenuOpen;
  byId('water-sound-toggle').setAttribute('aria-expanded', String(state.waterConfigOpen && state.waterSoundMenuOpen));
  byId('water-minutes').disabled = waterOff || !['ready'].includes(water.phase);
  const waterProgress = byId('water-progress');
  waterProgress.hidden = !['running', 'paused', 'snoozed', 'test'].includes(water.phase);
  waterProgress.value = Math.max(0, Math.min(100, (1 - water.remaining / (water.phase === 'test' ? 5 : water.phase === 'snoozed' ? 300 : water.minutes * 60)) * 100));
  publish();
}

function restoreWaterTest() {
  const water = state.water;
  const backup = water.testBackup;
  if (!backup) return;
  water.testBackup = null;
  water.minutes = backup.minutes;
  water.remaining = backup.remaining;
  water.phase = backup.phase;
  water.pausedFrom = backup.pausedFrom;
  water.emptyUntil = null;
  water.endAt = ['running', 'snoozed'].includes(backup.phase) ? Date.now() + backup.remaining * 1000 : null;
  byId('water-minutes').value = water.minutes;
}

function renderSettings() {
  setPreviewLocale(state.language);
  for (const button of document.querySelectorAll('[data-platform]')) {
    button.setAttribute('aria-pressed', String(button.dataset.platform === platform));
  }
  for (const button of document.querySelectorAll('[data-setting] [data-value]')) {
    const setting = button.closest('[data-setting]').dataset.setting;
    button.setAttribute('aria-pressed', String(state[setting] === button.dataset.value));
  }
  for (const button of document.querySelectorAll('[data-toggle]')) {
    button.setAttribute('aria-checked', String(state[button.dataset.toggle]));
  }
  for (const select of document.querySelectorAll('[data-select]')) {
    select.value = state[select.dataset.select];
  }
  byId('keyboard-color').classList.toggle('is-unavailable', state.keyboard !== 'macbook');
  byId('mac-mode').hidden = platform !== 'macos';
  byId('accessibility-permission').hidden = platform !== 'macos';
  byId('permission-preview').hidden = platform !== 'macos';
  byId('permission-preview-inline').hidden = platform !== 'macos';
  byId('permission-preview').textContent = state.accessibilityGranted ? '预览未授权' : '预览已授权';
  byId('permission-preview-inline').textContent = state.accessibilityGranted ? '模拟未授权状态' : '恢复已授权状态';
  byId('permission-action').textContent = state.accessibilityGranted ? '✓ 已授权' : '去开启';
  byId('permission-action').classList.toggle('is-missing', !state.accessibilityGranted);
  byId('permission-action').disabled = state.accessibilityGranted;
  byId('accessibility-permission').classList.toggle('is-missing', !state.accessibilityGranted);
  byId('accessibility-permission').querySelector('p').textContent = state.accessibilityGranted
    ? '用于辅助功能键鼠监听和互动。' : '未授权；部分键鼠互动可能无法正常工作。';
  byId('permission-modal-state').textContent = state.accessibilityGranted ? '已授权' : '未授权';
  for (const button of document.querySelectorAll('[data-mac-input-diagnostics]')) {
    button.hidden = platform !== 'macos';
  }
  byId('audio-name').textContent = state.audio;
  renderSoundMenu();
  byId('water-audio-name').textContent = state.waterAudio;
  renderWaterSoundMenu();
  byId('visibility-note').textContent = state.visible
    ? '隐藏后，已开启的打字音效和计时器继续运行'
    : '宁已隐藏；已开启的打字音效和计时器继续运行';
  if (recordingShortcut !== 'shortcut') byId('shortcut').textContent = state.shortcut;
  if (recordingShortcut !== 'mode-shortcut') byId('mode-shortcut').textContent = state.modeShortcut;
  renderClocks();
  translatePreview();
  publish();
}

function renderRange(name) {
  const input = byId(name === 'waterVolume' ? 'water-volume' : name);
  input.value = state[name];
  const min = Number(input.min || 0), max = Number(input.max || 100);
  const fill = ((state[name] - min) / Math.max(1, max - min)) * 100;
  input.style.setProperty('--pct', `${Math.max(0, Math.min(100, fill)).toFixed(1)}%`);
  const label = `${state[name]}%`;
  if (name === 'volume' || name === 'waterVolume') byId(`${name === 'volume' ? 'volume' : 'water-volume'}-value`).value = label;
  else document.querySelector(`[data-reset="${name}"]`).textContent = label;
}

function showPlatform(nextPlatform) {
  stopSound('timer');
  stopSound('water');
  stopRecordingShortcut();
  platform = nextPlatform;
  state = profiles[platform];
  for (const name of ['scale', 'opacity', 'volume', 'waterVolume']) renderRange(name);
  byId('timer-minutes').value = state.timer.minutes;
  byId('water-minutes').value = state.water.minutes;
  displayFeedback();
  renderSettings();
}

function stopRecordingShortcut() {
  recordingShortcut = null;
  byId('shortcut').textContent = state.shortcut;
  byId('mode-shortcut').textContent = state.modeShortcut;
  byId('shortcut-status').hidden = true;
  byId('mode-shortcut-status').hidden = true;
  document.querySelectorAll('[data-shortcut-manual]').forEach(row => { row.hidden = true; });
}

function resetTimer(seconds = state.timer.minutes * 60) {
  stopSound('timer');
  state.timer.remaining = seconds;
  state.timer.endAt = null;
  state.timer.phase = 'ready';
  state.timer.testBackup = null;
  state.timer.reminder = null;
}

function startTimer() {
  state.timer.endAt = Date.now() + 1000 * state.timer.remaining;
  state.timer.phase = 'running';
}

function resetWater() {
  stopSound('water');
  const water = state.water;
  water.remaining = water.minutes * 60;
  water.endAt = null;
  water.emptyUntil = null;
  water.testBackup = null;
  water.phase = 'ready';
  water.notified = false;
  water.pausedFrom = 'running';
}

function startWater(seconds = state.water.remaining, phase = 'running') {
  state.water.remaining = seconds;
  state.water.endAt = Date.now() + seconds * 1000;
  state.water.phase = phase;
  state.water.pausedFrom = phase;
}

document.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  const { platform: nextPlatform, value, toggle, reset, demo, sound, previewSound, removeSound, waterSound, previewWaterSound, removeWaterSound } = button.dataset;
  if (nextPlatform) showPlatform(nextPlatform);
  if (button.matches('[role=tab]')) selectTab(button);
  if (value !== undefined) {
    const setting = button.closest('[data-setting]').dataset.setting;
    state[setting] = value;
    if (setting === 'timerMode' && value === 'off') {
      resetTimer();
      state.timerConfigOpen = false;
      state.soundMenuOpen = false;
    }
    if (setting === 'waterMode' && value === 'off') {
      resetWater();
      state.waterConfigOpen = false;
      state.waterSoundMenuOpen = false;
    }
    renderSettings();
  }
  if (toggle) {
    state[toggle] = !state[toggle];
    renderSettings();
    if (toggle === 'visible') displayFeedback(state.visible ? '预览：桌宠显示' : '预览：桌宠隐藏，监听仍继续');
  }
  if (reset) {
    state[reset] = 100;
    renderRange(reset);
    publish();
  }
  if (sound) {
    state.audio = sound;
    state.soundMenuOpen = false;
    state.previewingSound = null;
    renderSettings();
  }
  if (previewSound) {
    state.previewingSound = state.previewingSound === previewSound ? null : previewSound;
    renderSoundMenu();
    if (state.previewingSound) playSound('timer', previewSound);
    else stopSound('timer');
  }
  if (removeSound) {
    URL.revokeObjectURL(localAudio.timer.get(removeSound));
    localAudio.timer.delete(removeSound);
    state.audioFiles = state.audioFiles.filter((name) => name !== removeSound);
    if (state.audio === removeSound) state.audio = '默认铃声';
    if (state.previewingSound === removeSound) state.previewingSound = null;
    renderSettings();
  }
  if (waterSound) {
    state.waterAudio = waterSound;
    state.waterSoundMenuOpen = false;
    state.waterPreviewingSound = null;
    renderSettings();
  }
  if (previewWaterSound) {
    state.waterPreviewingSound = state.waterPreviewingSound === previewWaterSound ? null : previewWaterSound;
    renderWaterSoundMenu();
    if (state.waterPreviewingSound) playSound('water', previewWaterSound);
    else stopSound('water');
  }
  if (removeWaterSound) {
    URL.revokeObjectURL(localAudio.water.get(removeWaterSound));
    localAudio.water.delete(removeWaterSound);
    state.waterAudioFiles = state.waterAudioFiles.filter((name) => name !== removeWaterSound);
    if (state.waterAudio === removeWaterSound) state.waterAudio = '默认提示音';
    if (state.waterPreviewingSound === removeWaterSound) state.waterPreviewingSound = null;
    renderSettings();
  }
  if (button.id === 'permission-preview' || button.id === 'permission-preview-inline') {
    state.accessibilityGranted = !state.accessibilityGranted;
    byId('permission-modal').hidden = true;
    renderSettings();
  }
  if (button.id === 'permission-action' && !state.accessibilityGranted) {
    byId('permission-modal').hidden = false;
    byId('permission-modal-close').focus();
  }
  if (button.id === 'permission-modal-close') byId('permission-modal').hidden = true;
  if (button.id === 'permission-modal-grant') {
    state.accessibilityGranted = true;
    byId('permission-modal').hidden = true;
    renderSettings();
  }
  if (demo === '保存报告') savePreviewReport();
  else if (demo === '检查更新') {
    button.disabled = true;displayFeedback('正在检查新版本…');
    checkLatestReleaseVersion().then(info => displayFeedback(info.hasUpdate
      ? `发现新版本 v${info.latestVersion}` : `已是最新版本 v${info.currentVersion}`))
      .catch(() => displayFeedback('检查失败，请稍后重试'))
      .finally(() => { button.disabled = false; });
  }
  else if (demo) displayFeedback(`已试点「${demo}」`);
  if (demo === '重置位置') send('ning-preview-reset', {});
});

document.addEventListener('input', (event) => {
  const name = event.target.dataset.range;
  if (!name) return;
  state[name] = event.target.valueAsNumber;
  renderRange(name);
  publish();
});

document.addEventListener('change', (event) => {
  const name = event.target.dataset.select;
  if (name) {
    state[name] = event.target.value;
    if (name === 'language') { setPreviewLocale(state.language); publish(); }
  }
});

byId('timer-start').onclick = () => {
  unlockSound('timer');
  renderClocks();
  const timer = state.timer;
  if (timer.reminder) {
    timer.reminder = null;
    stopSound('timer');
    renderClocks();
    return;
  }
  if (timer.phase === 'ready' || timer.phase === 'done') {
    timer.remaining = timer.minutes * 60;
    startTimer();
    state.timerConfigOpen = false;
    state.soundMenuOpen = false;
  } else if (timer.phase === 'running') {
    timer.endAt = null;
    timer.phase = 'paused';
  } else if (timer.phase === 'paused') {
    startTimer();
  }
  byId('timer-minutes').value = timer.minutes;
  renderClocks();
};
byId('timer-reset').onclick = () => { resetTimer(); state.timerConfigOpen = false; state.soundMenuOpen = false; renderClocks(); };
byId('timer-test').onclick = () => {
  unlockSound('timer');
  const timer = state.timer;
  timer.testBackup = { minutes: timer.minutes, remaining: timer.remaining, phase: timer.phase };
  timer.remaining = 5;
  timer.phase = 'test';
  timer.endAt = Date.now() + 5000;
  state.timerConfigOpen = false;
  state.soundMenuOpen = false;
  renderClocks();
};
byId('timer-settings-toggle').onclick = () => {
  state.timerConfigOpen = !state.timerConfigOpen;
  if (!state.timerConfigOpen) state.soundMenuOpen = false;
  renderClocks();
};
byId('timer-minutes').addEventListener('change', () => {
  const minutes = byId('timer-minutes').valueAsNumber;
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 240) {
    byId('timer-minutes').value = state.timer.minutes;
    return;
  }
  state.timer.minutes = minutes;
  if (['ready', 'done'].includes(state.timer.phase)) state.timer.remaining = minutes * 60;
  renderClocks();
});
byId('timer-sound-toggle').onclick = () => {
  state.soundMenuOpen = !state.soundMenuOpen;
  renderClocks();
};
byId('water-start').onclick = () => {
  unlockSound('water');
  renderClocks();
  const water = state.water;
  if (water.phase === 'ready') {
    startWater(water.minutes * 60);
    state.waterConfigOpen = false;
    state.waterSoundMenuOpen = false;
  } else if (['running', 'snoozed'].includes(water.phase)) {
    water.pausedFrom = water.phase;
    water.endAt = null;
    water.phase = 'paused';
  } else if (water.phase === 'paused') startWater(water.remaining, water.pausedFrom);
  renderClocks();
};
byId('water-reset').onclick = () => { resetWater(); state.waterConfigOpen = false; state.waterSoundMenuOpen = false; renderClocks(); };
byId('water-test').onclick = () => {
  unlockSound('water');
  const water = state.water;
  water.testBackup = { minutes: water.minutes, remaining: water.remaining, phase: water.phase, pausedFrom: water.pausedFrom };
  startWater(5, 'test');
  state.waterConfigOpen = false;
  state.waterSoundMenuOpen = false;
  renderClocks();
};
byId('water-drank').onclick = () => {
  stopSound('water');
  const water = state.water;
  water.phase = 'drank';
  water.emptyUntil = Date.now() + 2000;
  if (!water.testBackup) {
    water.remaining = water.minutes * 60;
    water.endAt = Date.now() + water.remaining * 1000;
  }
  renderClocks();
};
byId('water-later').onclick = () => {
  stopSound('water');
  const water = state.water;
  if (water.testBackup) restoreWaterTest();
  else startWater(300, 'snoozed');
  renderClocks();
};
byId('water-settings-toggle').onclick = () => {
  state.waterConfigOpen = !state.waterConfigOpen;
  if (!state.waterConfigOpen) state.waterSoundMenuOpen = false;
  renderClocks();
};
byId('water-minutes').addEventListener('change', () => {
  const minutes = byId('water-minutes').valueAsNumber;
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 240) {
    byId('water-minutes').value = state.water.minutes;
    return;
  }
  state.water.minutes = minutes;
  if (state.water.phase === 'ready') state.water.remaining = minutes * 60;
  renderClocks();
});
byId('water-sound-toggle').onclick = () => {
  state.waterSoundMenuOpen = !state.waterSoundMenuOpen;
  renderClocks();
};

const audioInput = byId('local-sound-file');
function chooseFile(which) {
  choosingSound = which;
  audioInput.click();
}
byId('choose-sound').onclick = () => chooseFile('timer');
byId('choose-water-sound').onclick = () => chooseFile('water');
audioInput.onchange = () => {
  const file = audioInput.files[0];
  const which = choosingSound;
  audioInput.value = '';
  choosingSound = null;
  if (!file || !which) return;
  if (file.size === 0 || file.size > 10 * 1024 * 1024 ||
      (!file.type.startsWith('audio/') && !/\.(mp3|wav|m4a|aac|ogg|flac)$/i.test(file.name))) {
    displayFeedback('请选择 10 MB 以内的非空音频文件');
    return;
  }
  const key = which === 'timer' ? 'audio' : 'waterAudio';
  const map = localAudio[which];
  if (map.has(file.name)) URL.revokeObjectURL(map.get(file.name));
  else state[`${key}Files`].push(file.name);
  map.set(file.name, URL.createObjectURL(file));
  state[key] = file.name;
  renderSettings();
};
byId('clear-log').onclick = () => {
  displayFeedback('预览：日志已清空');
};
byId('copy-report-path').onclick = async () => {
  const path = byId('report-path').value;
  try { await navigator.clipboard.writeText(path);displayFeedback('保存位置已复制'); }
  catch {
    byId('report-path').focus();byId('report-path').select();
    displayFeedback(document.execCommand('copy') ? '保存位置已复制' : '复制失败，请选中路径后手动复制');
  }
};

for (const [id, key, getDefault] of [
  ['shortcut', 'shortcut', () => shortcutDefaults[platform]],
  ['mode-shortcut', 'modeShortcut', () => modeShortcutDefault],
]) {
  const button = byId(id);
  const status = byId(`${id}-status`);
  button.onclick = () => {
    recordingShortcut = id;
    button.textContent = '请按键';
    status.textContent = '按任意主键或组合键；若被浏览器拦截，可在下方填写。';
    status.hidden = false;
    document.querySelectorAll('[data-shortcut-manual]').forEach(row => {
      row.hidden = row.dataset.shortcutManual !== id;
    });
    byId(`${id}-manual`).value = '';
    button.focus();
  };
  byId(`reset-${id}`).onclick = () => {
    const defaultValue = getDefault();
    if (platform === 'macos' && defaultValue === state[key === 'shortcut' ? 'modeShortcut' : 'shortcut']) {
      displayFeedback('默认快捷键已被占用，请先修改另一个快捷键');
      return;
    }
    state[key] = defaultValue;
    stopRecordingShortcut();
    publish();
  };
}

function saveRecordedShortcut(value) {
  if (!recordingShortcut) return;
  const key = recordingShortcut === 'shortcut' ? 'shortcut' : 'modeShortcut';
  const status = byId(`${recordingShortcut}-status`);
  if (platform === 'macos' && value === state[key === 'shortcut' ? 'modeShortcut' : 'shortcut']) {
    status.textContent = '快捷键已被占用，请换一个组合';
    return;
  }
  state[key] = value;
  stopRecordingShortcut();
  publish();
  const bareTypingKey = /^[A-Z0-9]$/.test(value);
  displayFeedback(bareTypingKey ? `已保存 ${value}；单键会在正常打字时触发` : `已保存 ${value}`);
}

const shortcutKeyNames = {
  ' ': 'Space', space: 'Space', spacebar: 'Space', esc: 'Escape', escape: 'Escape',
  enter: 'Enter', return: 'Enter', tab: 'Tab', backspace: 'Backspace', delete: 'Delete',
  insert: 'Insert', home: 'Home', end: 'End', pageup: 'PageUp', pagedown: 'PageDown',
  arrowleft: 'ArrowLeft', left: 'ArrowLeft', arrowright: 'ArrowRight', right: 'ArrowRight',
  arrowup: 'ArrowUp', up: 'ArrowUp', arrowdown: 'ArrowDown', down: 'ArrowDown',
  comma: 'Comma', period: 'Period', slash: 'Slash', backslash: 'Backslash',
  semicolon: 'Semicolon', quote: 'Quote', backquote: 'Backquote', minus: 'Minus',
  equal: 'Equal', bracketleft: 'BracketLeft', bracketright: 'BracketRight', plus: 'Plus',
  capslock: 'CapsLock', printscreen: 'PrintScreen', scrolllock: 'ScrollLock', pause: 'Pause',
  numlock: 'NumLock', contextmenu: 'ContextMenu', numpadadd: 'NumpadAdd',
  numpadsubtract: 'NumpadSubtract', numpadmultiply: 'NumpadMultiply',
  numpaddivide: 'NumpadDivide', numpaddecimal: 'NumpadDecimal', numpadenter: 'NumpadEnter',
};

function shortcutMainKey(raw) {
  const key = raw.trim();
  if (!key) return null;
  if (key.length === 1) return /^[a-z]$/i.test(key) ? key.toUpperCase() : key;
  if (/^F([1-9]|1\d|2[0-4])$/i.test(key)) return key.toUpperCase();
  if (/^Numpad[0-9]$/i.test(key)) return `Numpad${key.at(-1)}`;
  return shortcutKeyNames[key.toLowerCase()] ?? null;
}

function parseShortcutText(raw) {
  const aliases = {
    command: 'Command', cmd: 'Command', meta: 'Command', super: 'Command', win: 'Win',
    control: platform === 'macos' ? 'Control' : 'Ctrl', ctrl: platform === 'macos' ? 'Control' : 'Ctrl',
    option: platform === 'macos' ? 'Option' : 'Alt', alt: platform === 'macos' ? 'Option' : 'Alt', shift: 'Shift',
  };
  const tokens = raw.replaceAll('＋', '+').split('+').map(token => token.trim()).filter(Boolean);
  if (!tokens.length) return null;
  const main = tokens.pop();
  const modifiers = tokens.map(token => aliases[token.toLowerCase()]);
  if (modifiers.includes(undefined) || new Set(modifiers).size !== modifiers.length) return null;
  const key = shortcutMainKey(main);
  if (!key) return null;
  const order = platform === 'macos' ? ['Command', 'Control', 'Option', 'Shift'] : ['Win', 'Ctrl', 'Alt', 'Shift'];
  if (modifiers.some(item => !order.includes(item))) return null;
  return [...order.filter(item => modifiers.includes(item)), key].join('＋');
}

document.querySelectorAll('[data-shortcut-save]').forEach(button => {
  const id = button.dataset.shortcutSave;
  const input = byId(`${id}-manual`);
  const save = () => {
    if (recordingShortcut !== id) return;
    const value = parseShortcutText(input.value);
    if (!value) {
      byId(`${id}-status`).textContent = '请输入一个主键，或如 Shift＋J、Option＋J 的组合。';
      return;
    }
    saveRecordedShortcut(value);
  };
  button.onclick = save;
  input.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); save(); } });
});
document.querySelectorAll('[data-shortcut-cancel]').forEach(button => {
  button.onclick = () => stopRecordingShortcut();
});

function matchShortcut(event) {
  const modifiers = [];
  if (event.metaKey) modifiers.push(platform === 'macos' ? 'Command' : 'Win');
  if (event.ctrlKey) modifiers.push(platform === 'macos' ? 'Control' : 'Ctrl');
  if (event.altKey) modifiers.push(platform === 'macos' ? 'Option' : 'Alt');
  if (event.shiftKey) modifiers.push('Shift');
  const codeKey = event.code.match(/^(?:Key|Digit)(\w)$/)?.[1];
  const key = codeKey || shortcutMainKey(event.code) || shortcutMainKey(event.key);
  return key ? [...modifiers, key].join('＋') : null;
}

function applyShortcut(value) {
  if (value === state.shortcut) state.visible = !state.visible;
  else if (platform === 'macos' && value === state.modeShortcut) state.macMode = state.macMode === 'regular' ? 'accessory' : 'regular';
  else return false;
  renderSettings();
  return true;
}

document.addEventListener('keydown', (event) => {
  if (!recordingShortcut && !byId('permission-modal').hidden && event.key === 'Escape') {
    byId('permission-modal').hidden = true;
    event.preventDefault();
    return;
  }
  if (recordingShortcut) {
    if (event.target.closest?.('.shortcut-manual')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (['Meta', 'Control', 'Alt', 'Shift', 'Fn', 'OS'].includes(event.key)) {
      byId(`${recordingShortcut}-status`).textContent = '已识别修饰键，请继续按主键。';
      return;
    }
    const value = matchShortcut(event);
    if (value) saveRecordedShortcut(value);
    else byId(`${recordingShortcut}-status`).textContent = '浏览器没有提供这个按键；请在下方直接填写。';
    return;
  }
  if (event.target.matches?.('input, textarea, select, [contenteditable]')) return;
  if (!event.repeat && applyShortcut(matchShortcut(event))) {
    event.preventDefault();
    return;
  }
  const index = tabs.indexOf(event.target);
  if (index < 0) return;
  const positions = { ArrowRight: (index + 1) % tabs.length, ArrowLeft: (index + tabs.length - 1) % tabs.length, Home: 0, End: tabs.length - 1 };
  if (!(event.key in positions)) return;
  event.preventDefault();
  const next = tabs[positions[event.key]];
  selectTab(next);
  next.focus();
}, { capture: true });

byId('permission-modal').addEventListener('click', event => {
  if (event.target === byId('permission-modal')) byId('permission-modal').hidden = true;
});

window.addEventListener('message', (event) => {
  if (!embedded || event.source !== window.parent || event.origin !== location.origin) return;
  const { type, action, value } = event.data ?? {};
  if (type !== 'ning-preview-action') return;
  switch (action) {
    case 'sync': previousSnapshot = ''; publish(); break;
    case 'timer-toggle': byId('timer-start').click(); break;
    case 'water-drank': byId('water-drank').click(); break;
    case 'water-later': byId('water-later').click(); break;
    case 'shortcut': applyShortcut(value); break;
    case 'show': state.visible = true; renderSettings(); break;
  }
});

showPlatform(platform);
if (search.get('tab') === 'widgets') selectTab(byId('tab-widgets'));
if (['missing', 'accessibility-missing'].includes(search.get('permission'))) selectTab(byId('tab-system'));
if (search.get('permissionDialog') === '1' && platform === 'macos') byId('permission-modal').hidden = false;
window.addEventListener('languagechange', () => {
  if (state.language === 'auto') { setPreviewLocale('auto'); publish(); }
});
let translationPending = false;
new MutationObserver(() => {
  if (translationPending) return;
  translationPending = true;
  queueMicrotask(() => { translationPending = false; translatePreview(); });
}).observe(document.body, { childList: true, characterData: true, subtree: true });
setInterval(() => {
  if (state.timer.endAt !== null || state.water.endAt !== null || state.water.emptyUntil !== null) renderClocks();
}, 200);
