import voiceUrl from './assets/ning/nose-click.m4a';

export type BoyReactionSoundState = 'idle' | 'ready' | 'playing' | 'muted' | 'blocked' | 'error';
type Reaction = 'angry' | 'cross-eye';

/** One nose-click voice clip; anger/hover gestures are silent. Never stack it. */
export class BoyReactionSound {
  private audio: HTMLAudioElement | null = null;
  private enabled = true;
  private priming = false;
  private unlocked = false;
  private playing = false;
  private version = 0;
  private lastStarted = -Infinity;
  private state: BoyReactionSoundState = 'idle';
  public onStatusChange: ((state: BoyReactionSoundState) => void) | null = null;

  constructor() {
    if (typeof window !== 'undefined') window.addEventListener('pagehide', () => this.stop());
  }

  public getState(): BoyReactionSoundState { return this.state; }

  private update(state: BoyReactionSoundState): void {
    if (this.audio) this.audio.dataset.phase = state;
    if (state === this.state) return;
    this.state = state;this.onStatusChange?.(state);
  }

  private ensureAudio(): HTMLAudioElement | null {
    if (typeof document === 'undefined') return null;
    if (this.audio) return this.audio;
    const audio = document.createElement('audio');
    audio.id = 'boy-reaction-audio';audio.hidden = true;audio.preload = 'auto';
    audio.src = voiceUrl;audio.volume = 0.5;audio.loop = false;audio.dataset.playCount = '0';
    audio.addEventListener('canplay', () => {
      if (!this.playing && !this.priming) this.update(this.enabled ? 'ready' : 'muted');
    });
    audio.addEventListener('playing', () => {
      if (!this.playing || audio.muted) return;
      audio.dataset.playCount = String(Number(audio.dataset.playCount) + 1);this.update('playing');
    });
    audio.addEventListener('ended', () => {
      this.playing = false;this.update(this.enabled ? 'ready' : 'muted');
    });
    audio.addEventListener('error', () => {
      this.playing = false;this.priming = false;this.update('error');
    });
    document.body.append(audio);this.audio = audio;return audio;
  }

  /** Prime the same element during an actual click/key, before hover-only gestures. */
  public unlock(): void {
    if (!this.enabled || this.unlocked || this.priming || this.playing) return;
    const audio = this.ensureAudio();if (!audio) return;
    const version = ++this.version;this.priming = true;audio.muted = true;
    void audio.play().then(() => {
      if (version !== this.version) return;
      audio.pause();try { audio.currentTime = 0; } catch { /* Not yet seekable. */ }audio.muted = false;
      this.priming = false;this.unlocked = true;this.update('ready');
    }).catch(() => {
      if (version !== this.version) return;
      this.priming = false;audio.muted = false;this.update('blocked');
    });
  }

  public play(reaction: Reaction): void {
    if (reaction !== 'cross-eye') return;
    const now = performance.now();
    if (!this.enabled || this.playing || now - this.lastStarted < 1000) return;
    const audio = this.ensureAudio();if (!audio) return;
    const version = ++this.version;
    this.lastStarted = now;this.playing = true;this.priming = false;
    audio.muted = false;try { audio.currentTime = 0; } catch { /* Not yet seekable. */ }audio.dataset.lastReaction = reaction;
    void audio.play().then(() => {
      if (version === this.version) { this.unlocked = true;this.update('playing'); }
    }).catch(error => {
      if (version !== this.version) return;
      this.playing = false;this.lastStarted = -Infinity;this.unlocked = false;
      this.update(error instanceof DOMException && error.name === 'NotAllowedError' ? 'blocked' : 'error');
    });
  }

  public setEnabled(enabled: boolean): void {
    if (enabled === this.enabled) return;
    this.enabled = enabled;
    if (!enabled) { this.stop();this.update('muted'); }
    else this.update(this.audio?.readyState ? 'ready' : 'idle');
  }

  private stop(): void {
    this.version++;this.playing = false;this.priming = false;this.unlocked = false;this.lastStarted = -Infinity;
    if (this.audio) { this.audio.pause();try { this.audio.currentTime = 0; } catch { /* Not yet seekable. */ }this.audio.muted = false; }
    this.update(!this.enabled ? 'muted' : this.audio?.readyState ? 'ready' : 'idle');
  }
}

export const boyReactionSound = new BoyReactionSound();
