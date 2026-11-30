import { usesHeadphoneOutput, type AudioOutputInfo } from '../../src/headphoneOutput';

export function setupHeadphonePreview(apply: (active: boolean) => void): void {
  const select = document.querySelector<HTMLSelectElement>('#headphone-mode')!;
  const status = document.querySelector<HTMLElement>('#headphone-status')!;
  let interval: ReturnType<typeof setInterval> | null = null;
  let generation = 0;
  let reading = false;
  try {
    const saved = localStorage.getItem('kuroning-boy-headphones-preview');
    if (saved === 'on' || saved === 'off') select.value = saved;
  } catch { /* The toggle also works without storage. */ }

  const read = async () => {
    if (reading || select.value !== 'auto' || document.hidden) return;
    if (!import.meta.env.DEV) {
      apply(false);status.textContent = '自动检测在 Mac 本地预览中可用；网页可手动戴上预览';return;
    }
    const current = generation;reading = true;
    const abort = new AbortController(), timeout = setTimeout(() => abort.abort(), 8000);
    try {
      const response = await fetch('/__kuroning/audio-output', { signal: abort.signal, cache: 'no-store' });
      if (!response.ok) throw new Error('Unavailable');
      const output: AudioOutputInfo = await response.json();
      if (current !== generation || select.value !== 'auto') return;
      const active = usesHeadphoneOutput(output);apply(active === true);
      status.textContent = active === null ?
        output.available ? `当前输出：${output.deviceName ?? '未知设备'}，无法确认是否为耳机；可手动戴上预览` :
          '暂时无法读取音频输出，可手动戴上预览' :
        `当前输出：${output.deviceName ?? output.dataSource ?? '音频设备'} · ${active ? '人物已戴上耳机' : '人物已取下耳机'}`;
    } catch {
      if (current === generation) { apply(false);status.textContent = '自动检测暂不可用，可手动戴上预览'; }
    } finally { clearTimeout(timeout);reading = false; }
  };
  const update = () => {
    generation++;
    if (interval !== null) clearInterval(interval);interval = null;
    try { localStorage.setItem('kuroning-boy-headphones-preview', select.value); } catch { /* Optional. */ }
    if (select.value === 'auto') { void read();interval = setInterval(() => void read(), 2000); }
    else { apply(select.value === 'on');status.textContent = select.value === 'on' ? '手动预览：人物戴上耳机' : '手动预览：人物取下耳机'; }
  };
  select.onchange = update;
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void read(); });
  window.addEventListener('pagehide', () => { generation++;if (interval !== null) clearInterval(interval); });
  window.addEventListener('pageshow', update);
  update();
}
