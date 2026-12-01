export type WaterReminderPhase = 'waiting' | 'due' | 'snoozed';
export const WATER_SNOOZE_MS = 5 * 60_000;
const KEY = 'kuroning-water-reminder-v1';
const validMinutes = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 240;

/** One deadline owned by the pet window. Menus never create or save a timer. */
export class WaterReminder {
  private enabled = true;
  private minutes = 30;
  private phase: WaterReminderPhase = 'waiting';
  private deadline: number | null;

  constructor(private storage: Pick<Storage, 'getItem' | 'setItem'> | null = null, private now = Date.now) {
    this.deadline = now() + this.minutes * 60_000;
    try {
      const saved = JSON.parse(storage?.getItem(KEY) ?? 'null');
      if (saved && validMinutes(saved.minutes)) {
        this.minutes = saved.minutes;this.enabled = saved.enabled !== false;
        if (!this.enabled) this.deadline = null;
        else if (saved.phase === 'due') { this.phase = 'due';this.deadline = null; }
        else if ((saved.phase === 'waiting' || saved.phase === 'snoozed') &&
          typeof saved.deadline === 'number' && Number.isFinite(saved.deadline) && saved.deadline > 0) {
          this.phase = saved.phase;this.deadline = saved.deadline;
        } else this.deadline = now() + this.minutes * 60_000;
      }
    } catch { /* A blocked store still permits an in-memory reminder. */ }
    this.tick();this.save();
  }

  public snapshot() {
    const remainingMs = this.deadline === null ? 0 : Math.max(0, this.deadline - this.now());
    const seconds = Math.ceil(remainingMs / 1000);
    return { enabled: this.enabled, minutes: this.minutes, phase: this.phase,
      cup: this.phase === 'waiting' ? 'full' as const : 'empty' as const,
      remainingMs, showActions: this.enabled && this.phase === 'due',
      label: `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}` };
  }

  public tick(): boolean {
    if (!this.enabled || this.phase === 'due' || this.deadline === null || this.now() < this.deadline) return false;
    this.phase = 'due';this.deadline = null;this.save();return true;
  }

  public setEnabled(enabled: boolean): void {
    if (this.enabled === enabled) return;
    this.enabled = enabled;this.phase = 'waiting';
    this.deadline = enabled ? this.now() + this.minutes * 60_000 : null;this.save();
  }

  public setMinutes(minutes: number): boolean {
    if (!validMinutes(minutes)) return false;
    this.minutes = minutes;this.phase = 'waiting';
    this.deadline = this.enabled ? this.now() + minutes * 60_000 : null;this.save();return true;
  }

  public drank(): void {
    this.tick();if (!this.enabled || this.phase !== 'due') return;
    this.phase = 'waiting';this.deadline = this.now() + this.minutes * 60_000;this.save();
  }

  public snooze(): void {
    this.tick();if (!this.enabled || this.phase !== 'due') return;
    this.phase = 'snoozed';this.deadline = this.now() + WATER_SNOOZE_MS;this.save();
  }

  /** A short preview changes only the current deadline, not the configured interval. */
  public test(): void {
    if (!this.enabled) return;
    this.phase = 'waiting';this.deadline = this.now() + 5000;this.save();
  }

  private save(): void {
    try { this.storage?.setItem(KEY, JSON.stringify({ enabled: this.enabled, minutes: this.minutes,
      phase: this.phase, deadline: this.deadline })); } catch { /* Optional persistence. */ }
  }
}
