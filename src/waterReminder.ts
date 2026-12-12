export type WaterReminderPhase = 'ready' | 'waiting' | 'paused' | 'due' | 'snoozed' | 'test' | 'drank';
export const WATER_SNOOZE_MS = 5 * 60_000;
const KEY = 'kuroning-water-reminder-v2';
const LEGACY_KEY = 'kuroning-water-reminder-v1';
const EMPTY_CUP_MS = 2_000;
const validMinutes = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 240;

interface WaterBackup {
  phase: 'ready' | 'waiting' | 'paused' | 'snoozed';
  deadline: number | null;
  remainingMs: number;
  pausedFrom: 'waiting' | 'snoozed';
}

interface SavedWaterReminder {
  enabled?: unknown;
  minutes?: unknown;
  phase?: unknown;
  deadline?: unknown;
  remainingMs?: unknown;
  pausedFrom?: unknown;
  emptyUntil?: unknown;
  testBackup?: unknown;
}

/** One deadline owned by the pet window. The settings menu only sends actions. */
export class WaterReminder {
  private enabled = true;
  private minutes = 30;
  private phase: WaterReminderPhase = 'ready';
  private deadline: number | null = null;
  private remainingMs = this.minutes * 60_000;
  private pausedFrom: 'waiting' | 'snoozed' = 'waiting';
  private emptyUntil: number | null = null;
  private testBackup: WaterBackup | null = null;

  constructor(private storage: Pick<Storage, 'getItem' | 'setItem'> | null = null, private now = Date.now) {
    this.restore();
    this.tick();
    this.save();
  }

  public snapshot() {
    const remainingMs = this.deadline === null ? Math.max(0, this.remainingMs) : Math.max(0, this.deadline - this.now());
    const seconds = Math.ceil(remainingMs / 1000);
    const full = this.phase === 'due' || this.phase === 'snoozed';
    return { enabled: this.enabled, minutes: this.minutes, phase: this.phase,
      cup: full ? 'full' as const : 'empty' as const,
      remainingMs, showActions: this.enabled && this.phase === 'due',
      label: `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}` };
  }

  /** Returns true only on the transition into the due state. */
  public tick(): boolean {
    let changed = false;
    if (this.phase === 'drank' && this.emptyUntil !== null && this.now() >= this.emptyUntil) {
      this.emptyUntil = null;
      this.finishDrink();
      changed = true;
    }
    if (!this.enabled || this.phase === 'due' || this.deadline === null || this.now() < this.deadline) {
      if (changed) this.save();
      return false;
    }
    this.phase = 'due';this.deadline = null;this.remainingMs = 0;this.save();return true;
  }

  public toggle(): void {
    if (!this.enabled || this.phase === 'test' || this.phase === 'due' || this.phase === 'drank') return;
    if (this.phase === 'waiting' || this.phase === 'snoozed') {
      this.remainingMs = Math.max(0, (this.deadline ?? this.now()) - this.now());
      this.pausedFrom = this.phase;this.deadline = null;this.phase = 'paused';
    } else if (this.phase === 'paused') {
      this.phase = this.pausedFrom;this.deadline = this.now() + this.remainingMs;
    } else {
      this.remainingMs = this.minutes * 60_000;this.phase = 'waiting';this.deadline = this.now() + this.remainingMs;
    }
    this.save();
  }

  public reset(): void {
    if (!this.enabled) return;
    this.phase = 'ready';this.deadline = null;this.remainingMs = this.minutes * 60_000;
    this.emptyUntil = null;this.testBackup = null;this.pausedFrom = 'waiting';this.save();
  }

  public setEnabled(enabled: boolean): void {
    if (this.enabled === enabled) return;
    this.enabled = enabled;this.resetAfterEnabledChange();this.save();
  }

  public setMinutes(minutes: number): boolean {
    if (!validMinutes(minutes)) return false;
    this.minutes = minutes;
    if (this.enabled) this.reset();
    else { this.phase = 'ready';this.deadline = null;this.remainingMs = minutes * 60_000;this.save(); }
    return true;
  }

  public drank(): void {
    this.tick();if (!this.enabled || this.phase !== 'due') return;
    this.phase = 'drank';this.deadline = null;this.remainingMs = this.minutes * 60_000;
    this.emptyUntil = this.now() + EMPTY_CUP_MS;this.save();
  }

  public snooze(): void {
    this.tick();if (!this.enabled || this.phase !== 'due') return;
    if (this.testBackup) { this.restoreBackup();this.save();return; }
    this.phase = 'snoozed';this.remainingMs = WATER_SNOOZE_MS;
    this.deadline = this.now() + WATER_SNOOZE_MS;this.save();
  }

  /** A short preview restores the configured timer after the user dismisses it. */
  public test(): void {
    if (!this.enabled || this.phase !== 'ready') return;
    this.testBackup = { phase: this.phase, deadline: this.deadline, remainingMs: this.remainingMs, pausedFrom: this.pausedFrom };
    this.phase = 'test';this.remainingMs = 5_000;this.deadline = this.now() + 5_000;this.save();
  }

  private resetAfterEnabledChange(): void {
    this.phase = 'ready';this.deadline = null;this.remainingMs = this.minutes * 60_000;
    this.emptyUntil = null;this.testBackup = null;this.pausedFrom = 'waiting';
  }

  private finishDrink(): void {
    if (this.testBackup) { this.restoreBackup();return; }
    this.phase = 'waiting';this.remainingMs = this.minutes * 60_000;
    this.deadline = this.now() + this.remainingMs;
  }

  private restoreBackup(): void {
    const backup = this.testBackup;if (!backup) return;
    this.testBackup = null;this.phase = backup.phase;this.deadline = backup.deadline;
    this.remainingMs = backup.remainingMs;this.pausedFrom = backup.pausedFrom;this.emptyUntil = null;
  }

  private restore(): void {
    try {
      const raw = this.storage?.getItem(KEY) ?? this.storage?.getItem(LEGACY_KEY) ?? 'null';
      const saved = JSON.parse(raw) as SavedWaterReminder | null;
      if (!saved || !validMinutes(saved.minutes)) return;
      this.minutes = saved.minutes;this.enabled = saved.enabled !== false;
      if (saved.testBackup && typeof saved.testBackup === 'object') {
        const backup = saved.testBackup as Partial<WaterBackup>;
        if ((backup.phase === 'ready' || backup.phase === 'waiting' || backup.phase === 'paused' || backup.phase === 'snoozed') &&
            typeof backup.remainingMs === 'number' && Number.isFinite(backup.remainingMs)) {
          this.testBackup = { phase: backup.phase, deadline: typeof backup.deadline === 'number' ? backup.deadline : null,
            remainingMs: Math.max(0, backup.remainingMs), pausedFrom: backup.pausedFrom === 'snoozed' ? 'snoozed' : 'waiting' };
        }
      }
      const rawDeadline = typeof saved.deadline === 'number' && Number.isFinite(saved.deadline) ? saved.deadline : null;
      this.remainingMs = typeof saved.remainingMs === 'number' && Number.isFinite(saved.remainingMs)
        ? Math.max(0, saved.remainingMs) : this.minutes * 60_000;
      if (!this.enabled) { this.resetAfterEnabledChange();return; }
      if (saved.phase === 'due') { this.phase = 'due';this.deadline = null;this.remainingMs = 0;return; }
      if (saved.phase === 'snoozed' && rawDeadline !== null) {
        this.phase = rawDeadline <= this.now() ? 'due' : 'snoozed';
        this.deadline = this.phase === 'due' ? null : rawDeadline;
        return;
      }
      if ((saved.phase === 'waiting' || saved.phase === 'test') && rawDeadline !== null) {
        // v1 stored an automatically running reminder as "waiting".
        this.phase = rawDeadline <= this.now() ? 'due' : saved.phase;
        this.deadline = this.phase === 'due' ? null : rawDeadline;
        return;
      }
      if (saved.phase === 'paused' || saved.phase === 'ready') {
        this.phase = saved.phase;
        this.pausedFrom = saved.pausedFrom === 'snoozed' ? 'snoozed' : 'waiting';
        this.deadline = null;
        return;
      }
      this.resetAfterEnabledChange();
    } catch { /* A blocked or malformed store still permits an in-memory reminder. */ }
  }

  private save(): void {
    try { this.storage?.setItem(KEY, JSON.stringify({ enabled: this.enabled, minutes: this.minutes,
      phase: this.phase, deadline: this.deadline, remainingMs: this.remainingMs,
      pausedFrom: this.pausedFrom, emptyUntil: this.emptyUntil, testBackup: this.testBackup })); }
    catch { /* Optional persistence. */ }
  }
}
