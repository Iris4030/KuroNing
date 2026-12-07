import { watchAudioContext } from './diagnosticsLogger';

interface SavedSound { name: string; blob: Blob }
const DATABASE = 'kuroning-countdown-sound';
const MAX_BYTES = 10 * 1024 * 1024;

function openStore(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('audio');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export class CountdownSound {
  private context: AudioContext | null = null;
  private oscillators: OscillatorNode[] = [];
  private audio: HTMLAudioElement | null = null;
  private objectUrl: string | null = null;
  private stopTimer: ReturnType<typeof setTimeout> | null = null;
  private idleSuspendTimer: ReturnType<typeof setTimeout> | null = null;
  private selection = 0;
  private playVersion = 0;
  public name = '默认轻铃声';
  public volume = 0.35;

  private clearIdleSuspendTimer(): void {
    if (this.idleSuspendTimer !== null) clearTimeout(this.idleSuspendTimer);
    this.idleSuspendTimer = null;
  }

  private getContext(): AudioContext {
    if (!this.context) {
      this.context = new AudioContext();
      watchAudioContext(this.context, 'countdown-sound');
    }
    return this.context;
  }

  private scheduleIdleSuspend(): void {
    const context = this.context;
    if (!context) return;
    this.clearIdleSuspendTimer();
    if (this.oscillators.length > 0) return;
    this.idleSuspendTimer = setTimeout(() => {
      this.idleSuspendTimer = null;
      if (this.context === context && this.oscillators.length === 0 && context.state === 'running') {
        void context.suspend().catch(() => {
          // A WebView may reject suspension after its output device has disappeared.
        });
      }
    }, 1400);
  }

  public async restore(): Promise<void> {
    const selection = this.selection;
    let db: IDBDatabase | null = null;
    try {
      db = await openStore();
      const saved = await new Promise<SavedSound | undefined>((resolve, reject) => {
        const request = db!.transaction('audio').objectStore('audio').get('reminder');
        request.onsuccess = () => resolve(request.result);request.onerror = () => reject(request.error);
      });
      if (selection === this.selection && saved?.blob instanceof Blob && saved.blob.size <= MAX_BYTES) {
        this.use(saved);
      }
    } catch { /* Default chime remains available if browser file storage is blocked. */ }
    finally { db?.close(); }
  }

  /** Other app windows persist the file in the same local store, never through IPC. */
  public async reload(): Promise<void> {
    this.selection++;this.stop();
    if (this.objectUrl) URL.revokeObjectURL(this.objectUrl);
    this.objectUrl = null;this.audio = null;this.name = '默认轻铃声';
    await this.restore();
  }

  public async choose(file: File): Promise<boolean> {
    if (file.size === 0 || file.size > MAX_BYTES) throw new Error('请选择 10 MB 以内的非空音频文件');
    if (!file.type.startsWith('audio/') && !/\.(mp3|wav|m4a|aac|ogg|flac)$/i.test(file.name)) {
      throw new Error('请选择音频文件');
    }
    this.selection++;this.use({ name: file.name, blob: file });
    return this.persist({ name: file.name, blob: file });
  }

  public async restoreDefault(): Promise<boolean> {
    this.selection++;this.stop();
    if (this.objectUrl) URL.revokeObjectURL(this.objectUrl);
    this.objectUrl = null;this.audio = null;this.name = '默认轻铃声';
    return this.persist(null);
  }

  private use(saved: SavedSound): void {
    this.stop();
    if (this.objectUrl) URL.revokeObjectURL(this.objectUrl);
    this.objectUrl = URL.createObjectURL(saved.blob);
    this.audio = new Audio(this.objectUrl);this.audio.preload = 'metadata';this.name = saved.name;
  }

  private async persist(sound: SavedSound | null): Promise<boolean> {
    let db: IDBDatabase | null = null;
    try {
      db = await openStore();
      await new Promise<void>((resolve, reject) => {
        const tx = db!.transaction('audio', 'readwrite');
        if (sound) tx.objectStore('audio').put(sound, 'reminder');
        else tx.objectStore('audio').delete('reminder');
        tx.oncomplete = () => resolve();tx.onerror = tx.onabort = () => reject(tx.error);
      });
      return true;
    } catch { return false; }
    finally { db?.close(); }
  }

  /** Called inside a user click so later completion can play without a popup. */
  public unlock(): void {
    if (this.volume <= 0) return;
    try {
      if (this.audio) {
        const audio = this.audio;
        audio.muted = true;
        void audio.play().then(() => { audio.pause();audio.currentTime = 0;audio.muted = false; })
          .catch(() => { audio.muted = false; });
        return;
      }
      const context = this.getContext();
      this.clearIdleSuspendTimer();
      void context.resume().then(() => this.scheduleIdleSuspend()).catch(() => {});
    } catch { /* The visual reminder still works without an audio device. */ }
  }

  public async play(): Promise<void> {
    this.stop();
    this.clearIdleSuspendTimer();
    const version = this.playVersion;
    if (this.volume <= 0) return;
    if (this.audio) {
      this.audio.muted = false;this.audio.volume = this.volume;this.audio.currentTime = 0;
      await this.audio.play();
      if (version !== this.playVersion) return;
      this.stopTimer = setTimeout(() => this.stop(), 15_000);
      return;
    }
    const context = this.getContext();
    await context.resume();
    if (version !== this.playVersion) return;
    const ctx = context;
    for (const [offset, frequency] of [[0, 660], [0.38, 880], [0.76, 660]]) {
      const oscillator = ctx.createOscillator(), gain = ctx.createGain(), at = ctx.currentTime + offset;
      oscillator.type = 'sine';oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0, at);gain.gain.linearRampToValueAtTime(this.volume * 0.18, at + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, at + 0.42);
      oscillator.connect(gain);gain.connect(ctx.destination);
      oscillator.onended = () => { oscillator.disconnect();gain.disconnect();
        this.oscillators = this.oscillators.filter(o => o !== oscillator);
        this.scheduleIdleSuspend(); };
      this.oscillators.push(oscillator);oscillator.start(at);oscillator.stop(at + 0.44);
    }
  }

  public stop(): void {
    this.playVersion++;
    if (this.stopTimer !== null) clearTimeout(this.stopTimer);
    this.stopTimer = null;this.audio?.pause();
    for (const oscillator of this.oscillators) { try { oscillator.stop(); } catch { /* Already ended. */ } }
    this.oscillators = [];
    this.scheduleIdleSuspend();
  }

  public dispose(): void {
    this.stop();this.clearIdleSuspendTimer();if (this.objectUrl) URL.revokeObjectURL(this.objectUrl);
    this.objectUrl = null;this.audio = null;void this.context?.close();this.context = null;
  }
}
