export type CountdownPhase = 'idle' | 'running' | 'paused' | 'finished';
type TimerStorage = Pick<Storage, 'getItem' | 'setItem'>;
const KEY = 'kuroning-countdown-v1';
const DEFAULT_MS = 45 * 60_000;
const validDuration = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 1000 && value <= 240 * 60_000;

/** Deadlines, rather than interval ticks, keep the clock accurate after a delayed frame. */
export class CountdownTimer {
  private enabled = true;
  private phase: CountdownPhase = 'idle';
  private durationMs = DEFAULT_MS;
  private activeDurationMs = DEFAULT_MS;
  private remainingMs = DEFAULT_MS;
  private deadline: number | null = null;

  constructor(private storage: TimerStorage | null = null, private now = Date.now) {
    try {
      const saved = JSON.parse(storage?.getItem(KEY) ?? 'null');
      if (!saved || !validDuration(saved.durationMs)) return;
      this.durationMs = saved.durationMs;
      this.activeDurationMs = validDuration(saved.activeDurationMs) ? saved.activeDurationMs : saved.durationMs;
      this.remainingMs = this.durationMs;
      this.enabled = saved.enabled !== false;
      if (!this.enabled) return;
      if (saved.phase === 'running' && Number.isFinite(saved.deadline) && saved.deadline > 0) {
        this.phase = 'running';this.deadline = saved.deadline;
      } else if (saved.phase === 'paused' && Number.isFinite(saved.remainingMs) && saved.remainingMs > 0 && saved.remainingMs <= 240 * 60_000) {
        this.phase = 'paused';this.remainingMs = saved.remainingMs;
      } else if (saved.phase === 'finished') {
        this.phase = 'finished';this.remainingMs = 0;
      }
    } catch { /* A restricted or invalid store does not prevent using the timer. */ }
  }

  public snapshot() {
    const ms = this.phase === 'running' && this.deadline !== null
      ? Math.max(0, this.deadline - this.now()) : this.remainingMs;
    const seconds = Math.ceil(ms / 1000);
    return { enabled: this.enabled, phase: this.phase, durationMs: this.durationMs,
      activeDurationMs: this.activeDurationMs, remainingMs: ms, seconds,
      label: `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}` };
  }

  public start(overrideMs?: number): void {
    if (overrideMs !== undefined && !validDuration(overrideMs)) return;
    if (this.phase === 'running' && overrideMs === undefined) return;
    if (overrideMs !== undefined || this.phase !== 'paused') {
      this.activeDurationMs = overrideMs ?? this.durationMs;
      this.remainingMs = this.activeDurationMs;
    }
    this.enabled = true;this.phase = 'running';this.deadline = this.now() + this.remainingMs;
    this.save();
  }

  public pause(): void {
    if (this.phase !== 'running' || this.tick()) return;
    this.remainingMs = this.snapshot().remainingMs;
    this.phase = 'paused';this.deadline = null;this.save();
  }

  public reset(): void {
    this.phase = 'idle';this.deadline = null;
    this.activeDurationMs = this.durationMs;this.remainingMs = this.durationMs;this.save();
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) this.reset();
    else this.save();
  }

  public setDuration(ms: number): boolean {
    if (!validDuration(ms)) return false;
    this.durationMs = Math.round(ms);this.reset();return true;
  }

  /** Returns true for the single transition to finished, never for later polls. */
  public tick(): boolean {
    if (this.phase !== 'running' || this.deadline === null || this.now() < this.deadline) return false;
    this.phase = 'finished';this.remainingMs = 0;this.deadline = null;this.save();return true;
  }

  private save(): void {
    try { this.storage?.setItem(KEY, JSON.stringify({ enabled: this.enabled, phase: this.phase,
      durationMs: this.durationMs, activeDurationMs: this.activeDurationMs,
      remainingMs: this.remainingMs, deadline: this.deadline })); }
    catch { /* Keep counting even when persistence is unavailable. */ }
  }
}
