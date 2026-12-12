import { logDiagnostic, logDiagnosticThrottled, watchAudioContext } from './diagnosticsLogger';

interface SavedSound { name: string; blob: Blob }
const DATABASE = 'kuroning-countdown-sound';
const MAX_BYTES = 10 * 1024 * 1024;

function openStore(database = DATABASE): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(database, 1);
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

  constructor(private readonly database = DATABASE, private storageKey = 'reminder') {}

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
      db = await openStore(this.database);
      const saved = await new Promise<SavedSound | undefined>((resolve, reject) => {
        const request = db!.transaction('audio').objectStore('audio').get(this.storageKey);
        request.onsuccess = () => resolve(request.result);request.onerror = () => reject(request.error);
      });
      if (selection === this.selection && saved?.blob instanceof Blob && saved.blob.size <= MAX_BYTES) {
        this.use(saved);
      }
    } catch (error) {
      logDiagnostic('countdown-audio', '恢复本地提示音配置失败，将使用默认提示音', {
        error:error instanceof Error ? error.message : String(error),
      }, 'warning');
    }
    finally { db?.close(); }
  }

  /** Other app windows persist the file in the same local store, never through IPC. */
  public async reload(): Promise<void> {
    this.selection++;this.stop();
    if (this.objectUrl) URL.revokeObjectURL(this.objectUrl);
    this.objectUrl = null;this.audio = null;this.name = '默认轻铃声';
    await this.restore();
  }

  public async selectStorageKey(storageKey: string): Promise<void> {
    if (!storageKey || storageKey === this.storageKey) return;
    this.storageKey = storageKey;
    await this.reload();
  }

  public async removeStored(storageKey = this.storageKey): Promise<boolean> {
    let db: IDBDatabase | null = null;
    try {
      db = await openStore(this.database);
      await new Promise<void>((resolve, reject) => {
        const tx = db!.transaction('audio', 'readwrite');
        tx.objectStore('audio').delete(storageKey);
        tx.oncomplete = () => resolve();tx.onerror = tx.onabort = () => reject(tx.error);
      });
      if (storageKey === this.storageKey) await this.reload();
      return true;
    } catch { return false; }
    finally { db?.close(); }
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
      db = await openStore(this.database);
      await new Promise<void>((resolve, reject) => {
        const tx = db!.transaction('audio', 'readwrite');
        if (sound) tx.objectStore('audio').put(sound, this.storageKey);
        else tx.objectStore('audio').delete(this.storageKey);
        tx.oncomplete = () => resolve();tx.onerror = tx.onabort = () => reject(tx.error);
      });
      return true;
    } catch { return false; }
    finally { db?.close(); }
  }

  /** Called inside a user click so later completion can play without a popup. */
  public unlock(): void {
    if (this.volume <= 0) {
      logDiagnosticThrottled('countdown-audio-unlock-muted', 'countdown-audio', '提示音解锁被跳过：音量为零',
        { volume:this.volume }, 10_000, 'info');
      return;
    }
    try {
      if (this.audio) {
        const audio = this.audio;
        audio.muted = true;
        void audio.play().then(() => {
          audio.pause();audio.currentTime = 0;audio.muted = false;
          logDiagnosticThrottled('countdown-audio-unlocked-html', 'countdown-audio', '本地提示音播放权限已解锁',
            { route:'html-audio', volume:this.volume }, 10_000, 'info');
        }).catch(error => {
          audio.muted = false;
          logDiagnosticThrottled('countdown-audio-unlock-html-failed', 'countdown-audio', '解锁本地提示音失败',
            { route:'html-audio', error:error instanceof Error ? error.message : String(error) }, 5_000, 'warning');
        });
        return;
      }
      const context = this.getContext();
      this.clearIdleSuspendTimer();
      void context.resume().then(() => {
        logDiagnosticThrottled('countdown-audio-unlocked-web', 'countdown-audio', '倒计时音频上下文已解锁',
          { route:'web-audio', state:context.state, volume:this.volume }, 10_000, 'info');
        this.scheduleIdleSuspend();
      }).catch(error => logDiagnosticThrottled('countdown-audio-unlock-web-failed', 'countdown-audio',
        '解锁倒计时音频上下文失败', { route:'web-audio', state:context.state,
          error:error instanceof Error ? error.message : String(error) }, 5_000, 'warning'));
    } catch (error) {
      logDiagnostic('countdown-audio', '解锁倒计时提示音时发生异常', {
        error:error instanceof Error ? error.message : String(error),
      }, 'warning');
    }
  }

  public async play(): Promise<void> {
    this.stop();
    this.clearIdleSuspendTimer();
    const version = this.playVersion;
    if (this.volume <= 0) {
      logDiagnosticThrottled('countdown-audio-muted', 'countdown-audio', '提示音未播放：音量为零',
        { volume:this.volume }, 10_000, 'info');
      return;
    }
    if (this.audio) {
      this.audio.muted = false;this.audio.volume = this.volume;this.audio.currentTime = 0;
      logDiagnosticThrottled('countdown-audio-play-request-html', 'countdown-audio', '收到倒计时提示音播放请求',
        { route:'html-audio', volume:this.volume, audioReadyState:this.audio.readyState }, 5_000, 'info');
      try { await this.audio.play(); }
      catch (error) {
        logDiagnostic('countdown-audio', '本地提示音播放失败', { route:'html-audio', volume:this.volume,
          audioReadyState:this.audio.readyState, error:error instanceof Error ? error.message : String(error) }, 'warning');
        throw error;
      }
      if (version !== this.playVersion) return;
      logDiagnosticThrottled('countdown-audio-play-started-html', 'countdown-audio', '本地提示音已开始播放',
        { route:'html-audio', volume:this.volume, audioReadyState:this.audio.readyState }, 5_000, 'info');
      this.stopTimer = setTimeout(() => this.stop(), 15_000);
      return;
    }
    let context: AudioContext;
    try { context = this.getContext(); }
    catch (error) {
      logDiagnostic('countdown-audio', '倒计时提示音无法创建音频上下文', {
        route:'web-audio', volume:this.volume, error:error instanceof Error ? error.message : String(error),
      }, 'warning');
      throw error;
    }
    logDiagnosticThrottled('countdown-audio-play-request-web', 'countdown-audio', '收到倒计时提示音播放请求',
      { route:'web-audio', volume:this.volume, contextState:context.state }, 5_000, 'info');
    try { await context.resume(); }
    catch (error) {
      logDiagnostic('countdown-audio', '倒计时音频上下文恢复失败，提示音无法播放', {
        route:'web-audio', volume:this.volume, contextState:context.state,
        error:error instanceof Error ? error.message : String(error),
      }, 'warning');
      throw error;
    }
    if (version !== this.playVersion) return;
    const ctx = context;
    try {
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
    } catch (error) {
      logDiagnostic('countdown-audio', '创建或启动倒计时提示音振荡器失败', {
        route:'web-audio', volume:this.volume, contextState:context.state,
        scheduledOscillators:this.oscillators.length,
        error:error instanceof Error ? error.message : String(error),
      }, 'warning');
      this.stop();
      throw error;
    }
    logDiagnosticThrottled('countdown-audio-play-started-web', 'countdown-audio', '倒计时提示音已提交播放',
      { route:'web-audio', volume:this.volume, contextState:context.state, oscillatorCount:this.oscillators.length }, 5_000, 'info');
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
