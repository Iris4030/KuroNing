const STORAGE_KEY = 'kuroning-daily-typing-count';
type CounterStorage = Pick<Storage, 'getItem' | 'setItem'>;

function localDay(timestamp: number): string {
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** One total for the local calendar day; no keys or typed text are stored. */
export class DailyTypingCounter {
  private day: string;
  private count = 0;
  private dirty = false;
  private checkedSecond = -1;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private storage: CounterStorage | null, private clock = Date.now) {
    this.day = localDay(clock());
    this.refreshSavedCount();
  }

  private refreshSavedCount(): void {
    try {
      const saved = JSON.parse(this.storage?.getItem(STORAGE_KEY) ?? 'null');
      if (saved?.date === this.day && Number.isSafeInteger(saved.count) && saved.count >= 0) {
        this.count = saved.count;
      }
    } catch { /* Keep the in-memory total when storage is unavailable or invalid. */ }
  }

  public getToday(): number {
    const now = this.clock(), second = Math.floor(now / 1000);
    if (second !== this.checkedSecond) {
      this.checkedSecond = second;
      const day = localDay(now);
      if (day !== this.day) {
        this.day = day;
        this.count = 0;
        this.dirty = false;
      }
      // Menu and OBS windows can read the total, but must never save a stale
      // snapshot over the window that actually receives keyboard input.
      if (!this.dirty) this.refreshSavedCount();
    }
    return this.count;
  }

  public record(repeat: boolean): void {
    if (repeat) return;
    this.getToday();
    this.count += 1;
    this.dirty = true;
    // At most one save per second during continuous typing, not one per key.
    if (this.saveTimer === null) this.saveTimer = setTimeout(() => this.flush(), 1000);
  }

  public flush(): void {
    if (this.saveTimer !== null) clearTimeout(this.saveTimer);
    this.saveTimer = null;
    this.getToday();
    if (!this.dirty || !this.storage) return;
    try {
      this.storage.setItem(STORAGE_KEY, JSON.stringify({ date: this.day, count: this.count }));
      this.dirty = false;
    }
    catch { /* Counting continues when browser storage is disabled or full. */ }
  }
}

function browserStorage(): Storage | null {
  try { return typeof window === 'undefined' ? null : window.localStorage; }
  catch { return null; }
}

export const dailyTypingCounter = new DailyTypingCounter(browserStorage());
// The two placements can be compared locally before choosing a permanent setting.
export const dailyTypingDisplay: { position: 'below' | 'bubble' } = { position: 'below' };
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => dailyTypingCounter.flush());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) dailyTypingCounter.flush();
  });
}
