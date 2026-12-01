import { DailyTypingCounter } from './dailyTypingCounter';

/** Isolated storage: these checks never change the user's real daily total. */
export function runDailyTypingCounterChecks() {
  let checks = 0;
  const failures: string[] = [];
  const assert = (ok: unknown, message: string) => { checks++;if (!ok) failures.push(message); };
  const records = new Map<string, string>();
  let now = new Date(2026, 10, 30, 12).getTime(), writes = 0, rejectWrites = false;
  const storage = {
    getItem: (key: string) => records.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (rejectWrites) throw new Error('Storage unavailable');
      records.set(key, value);writes++;
    },
  };
  const owner = new DailyTypingCounter(storage, () => now);
  const menu = new DailyTypingCounter(storage, () => now);
  owner.record(false);owner.record(true);owner.record(false);
  assert(owner.getToday() === 2 && writes === 0, '只统计真实按下，并合并保存');
  owner.flush();
  assert(writes === 1, '一批按键只保存一次');
  menu.flush();
  assert(writes === 1 && new DailyTypingCounter(storage, () => now).getToday() === 2,
    '关闭旧菜单不能覆盖主窗口的今日次数');
  now += 2000;
  assert(menu.getToday() === 2, '只读窗口同步已保存的今日次数');
  owner.record(false);now += 2000;
  assert(owner.getToday() === 3, '未保存的按键不会被旧存储值覆盖');
  owner.flush();menu.flush();
  assert(writes === 2 && menu.getToday() === 3, '重复关闭只读窗口不会回写');

  // A still-open menu from yesterday must not erase today's first keystroke.
  now = new Date(2026, 11, 1, 0, 0, 1).getTime();
  owner.record(false);owner.flush();
  menu.flush();
  assert(menu.getToday() === 1 && new DailyTypingCounter(storage, () => now).getToday() === 1,
    '跨午夜关闭旧菜单不会清空新一天的次数');
  assert(records.size === 1, '只保存当天总数，不存储历史按键');
  owner.record(false);
  now = new Date(2026, 11, 2, 0, 0, 1).getTime();
  owner.flush();
  assert(owner.getToday() === 0 && writes === 3, '午夜后不把昨日未保存按键计入今天');

  rejectWrites = true;owner.record(false);owner.flush();
  assert(owner.getToday() === 1, '保存失败时保留内存中的次数');
  rejectWrites = false;owner.flush();
  assert(new DailyTypingCounter(storage, () => now).getToday() === 1, '保存失败后可再次保存');
  owner.flush();
  assert(writes === 4, '没有新按键时不重复写入');
  const broken = new DailyTypingCounter({ getItem: () => 'invalid', setItem: () => {} }, () => now);
  assert(broken.getToday() === 0, '损坏的存储不会导致计数报错');
  return { checks, failures, passed: failures.length === 0,
    text: `今日计数：${checks} 项检查，${failures.length} 项失败${failures.length ? '\n' + failures.join('\n') : ''}` };
}
