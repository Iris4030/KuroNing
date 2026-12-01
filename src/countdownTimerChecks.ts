import { CountdownTimer } from './countdownTimer';

/** A private store and clock keep these checks separate from the user's timer. */
export function runCountdownTimerChecks() {
  let checks = 0, now = 1_000_000;
  const failures: string[] = [];
  const assert = (ok: unknown, message: string) => { checks++;if (!ok) failures.push(message); };
  const records = new Map<string, string>();
  const storage = { getItem: (key: string) => records.get(key) ?? null,
    setItem: (key: string, value: string) => { records.set(key, value); } };
  const restore = () => new CountdownTimer(storage, () => now);
  let timer = restore();
  assert(timer.snapshot().mode === 'shown' && timer.snapshot().visible && timer.snapshot().enabled, '默认显示时钟');
  timer.start();now += 1200;
  const remaining = timer.snapshot().remainingMs;
  timer.setMode('hidden');
  assert(!timer.snapshot().visible && timer.snapshot().enabled && timer.snapshot().phase === 'running', '隐藏时继续计时');
  assert(timer.snapshot().remainingMs === remaining, '隐藏不重设截止时间');
  now += 1300;timer = restore();
  assert(timer.snapshot().mode === 'hidden' && timer.snapshot().remainingMs === remaining - 1300, '隐藏倒计时刷新后继续');
  timer.pause();const paused = timer.snapshot().remainingMs;
  now += 3000;timer = restore();
  assert(timer.snapshot().mode === 'hidden' && timer.snapshot().phase === 'paused' && timer.snapshot().remainingMs === paused, '隐藏暂停状态可恢复');
  timer.start();now += 500;timer.setMode('shown');
  assert(timer.snapshot().visible && timer.snapshot().remainingMs === paused - 500, '重新显示不重启计时');
  timer.setMode('hidden');timer.start(5000);now += 5000;
  assert(timer.tick() && timer.snapshot().phase === 'finished' && timer.snapshot().visible, '隐藏模式到点显示提醒');
  assert(!timer.tick(), '到点只通知一次');
  timer = restore();
  assert(timer.snapshot().mode === 'hidden' && timer.snapshot().phase === 'finished' && timer.snapshot().visible, '刷新不会丢失待确认提醒');
  timer.reset();
  assert(timer.snapshot().mode === 'hidden' && !timer.snapshot().visible && timer.snapshot().label === '45:00', '确认提醒后恢复隐藏及正式时长');
  timer.start(5000);now += 1000;timer.setMode('off');
  assert(!timer.snapshot().enabled && !timer.snapshot().visible && timer.snapshot().phase === 'idle', '关闭立即取消计时');
  now += 10_000;
  assert(!timer.tick() && timer.snapshot().label === '45:00', '关闭后不会迟到触发提醒');
  timer.start();timer.start(5000);
  assert(timer.snapshot().phase === 'idle' && timer.snapshot().mode === 'off', '关闭后旧开始或体验操作不能重新启动');
  assert(timer.setDuration(25 * 60_000), '关闭时可以保存下次使用的时长');
  timer = restore();
  assert(timer.snapshot().mode === 'off' && timer.snapshot().label === '25:00', '关闭状态与设定时长刷新后保留');
  timer.setMode('shown');
  assert(timer.snapshot().visible && timer.snapshot().phase === 'idle', '重新开启只显示，不自动开始');
  timer.start(1000);now += 1000;timer.tick();timer.setMode('off');
  assert(timer.snapshot().phase === 'idle' && !timer.snapshot().visible && !timer.tick(), '关闭清除已经完成的提醒');
  timer.setEnabled(true);
  assert(timer.snapshot().mode === 'shown', '兼容旧版开启操作');
  timer.setEnabled(false);
  assert(timer.snapshot().mode === 'off', '兼容旧版关闭操作');

  const legacy = (value: object) => new CountdownTimer({ getItem: () => JSON.stringify({ durationMs: 60_000, ...value }), setItem: () => {} }, () => now);
  assert(legacy({ enabled: false, phase: 'running', deadline: now + 5000 }).snapshot().mode === 'off', '迁移旧版关闭设置');
  assert(legacy({ enabled: true, phase: 'running', deadline: now + 5000 }).snapshot().remainingMs === 5000, '迁移旧版计时不会重置');
  assert(legacy({ mode: 'invalid', enabled: false }).snapshot().mode === 'off', '损坏模式按旧版设置恢复');
  assert(legacy({ mode: 'hidden', enabled: true }).snapshot().mode === 'hidden', '新隐藏状态不受兼容字段干扰');
  const memory = new CountdownTimer({ getItem: () => { throw new Error('No storage'); }, setItem: () => { throw new Error('No storage'); } }, () => now);
  memory.setMode('hidden');memory.start(1000);now += 1000;
  assert(memory.tick() && memory.snapshot().visible, '存储不可用时三种状态仍可使用');
  return { checks, failures, passed: failures.length === 0,
    text: `时钟三种状态：${checks} 项检查，${failures.length} 项失败${failures.length ? '\n' + failures.join('\n') : ''}` };
}
