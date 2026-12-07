import outlineShapeUrl from './assets/outline-boy/body-shape.png';
import { NingArtwork } from './ningArtwork';
import { isPinkBoyGeometry, type BoySkinId } from './boySkins';
import { dailyTypingCounter, dailyTypingDisplay } from './dailyTypingCounter';
import { drawAngerMark } from './characterFx';
import { PINK_BOY, pinkBoyScene } from './pinkBoyGeometry';
import { traceBoyBodyOutline, strokeBoyBodyOutline, strokeBoyOutlineFace, type BodyOutlinePoint } from './boyBodyOutline';
import { logDiagnosticThrottled } from './diagnosticsLogger';

export interface BoyRenderLayers { arms?: boolean; companion?: boolean; hud?: boolean; bodyOutline?: boolean }

type SpriteName = 'idle' | 'blink' | 'shy' | 'happy' | 'privacy';
type BoyExpression = SpriteName | 'angry';
// Measured inside the opaque shirt, including enough coverage for the sleeve cap.
const SHOULDER_X = { left: 0.33, right: 0.67 } as const;
const SHOULDER_Y = 0.65;
// Opaque fallback sampled from Ning's outer shoulder cloth. The sleeve fill
// uses cached real cloth pixels from the original privacy PNG once it is ready.
const NING_SLEEVE = {
  color: '#fe8cad',
  outline: '#4c1d24',
  crease: '#a85c75',
  rightRootOffsetX: -4,
} as const;
// Plain cloth inside the supplied privacy sleeve; no outline, hand or patches.
const NING_CLOTH_SAMPLE = { x: 674, y: 804, size: 80 } as const;
// The supplied transparent base faces the opposite way to the original atlas.
// Register facial overlays in its native 284 × 360 pixels, independently of
// world-space arms, the keyboard view, and the shoulder companion.
const BASE_W = 284, BASE_H = 360;
// Render the entire uploaded PNG, including its transparent margins.
const PINK_IMAGE = { w: PINK_BOY.image.width, h: PINK_BOY.image.height } as const;
// Registration of the existing 400 × 512 face/shoulder landmarks inside the
// original PNG. This is a coordinate map, never an image source-crop rectangle.
const PINK_LANDMARKS = { x: PINK_BOY.landmarks.x, y: PINK_BOY.landmarks.y,
  w: PINK_BOY.landmarks.width, h: PINK_BOY.landmarks.height } as const;
const facePoint = (x: number, y: number) => ({
  x: (286 - x * 0.73) / BASE_W, y: (y * 0.71 - 12) / BASE_H,
});

interface BoyMotion {
  sleep: number; curious: number; angry: number; crossEye: number;
  knead: number; kneadPhase: number; lift: number; swing: number;
  idle: { kind: string; progress: number; side: number } | null;
}

export interface DaFeiYuLayout {
  logicalW: number;
  renderScale?: number;
  peekEdge?: 'none' | 'left' | 'right';
  kbCenterX: number;
  kbCenterY: number;
  kbWidth: number;
  kbHeight: number;
  kbTiltRad: number;
  mouseBtnX: number;
  mouseBtnY: number;
  mouseRestX: number;
  mouseRestY: number;
  cursor: { x: number; y: number } | null;
  mouseNX: number;
  mouseLeft: boolean;
  mouseRight: boolean;
  mouseMiddle?: boolean;
  mousePress?: number;
  mouseActiveAt: number;
  mouseClickAt: number;
  petEnergy: number;
  privacyMode: boolean;
  privacyTypingAt: number;
  is108: boolean;
  deviceHands?: { left: {x:number;y:number}; right: {x:number;y:number} };
  peekAmount?: number;
  keyboardOffsetY: number;
  headphoneAmount?: number;
  motion?: BoyMotion;
}

interface HandState {
  x: number;
  y: number;
  tx: number;
  ty: number;
  lastAt: number;
  squash: number;
  heldVks: Map<number, { x: number; y: number }>;
}

type HandSide = 'left' | 'right';

interface FloatingParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  kind: 'heart' | 'note';
}

/** Clear Boy sprite renderer. The legacy class/skin ID keeps saved preferences compatible. */
export class DaFeiYuRenderer {
  private skin: BoySkinId = 'test-boy';
  private get fixedArtwork(): boolean { return this.skin === 'test-boy'; }
  private get isPinkGeometry(): boolean { return isPinkBoyGeometry(this.skin); }
  private characterOutlinePoints: BodyOutlinePoint[] | null = null;
  private baseImage: HTMLImageElement | null = null;
  private ningArtwork: NingArtwork | null = null;
  private sleeveLayer: HTMLCanvasElement | null = null;
  private sleeveTexture: HTMLCanvasElement | null = null;
  private sleevePatterns = new WeakMap<CanvasRenderingContext2D, CanvasPattern>();
  private bodyOutlinePoints: BodyOutlinePoint[] | null = null;
  private nextParticleAt = 0;
  private nextParticleKind: FloatingParticle['kind'] = 'heart';
  private lastDailyCount = -1;
  private dailyCountLabel = '';
  private nextCountLabelAt = 0;
  private lastKeyAt = -10000;
  private keyTimes: number[] = [];
  private typingHeat = 0;
  private moodTier: 0 | 1 | 2 = 0;
  private moodChangedAt = -10000;
  private nextBlinkAt = performance.now() + 3600 + Math.random() * 2600;
  private blinkUntil = 0;
  private pose = { sleep: 0, curious: 0, angry: 0, crossEye: 0, knead: 0, lift: 0, swing: 0, idleTilt: 0 };
  private landedAt = -10000;
  private heldAt = new Map<number, number>();
  private heldHands = new Map<number, HandSide>();
  private lastSpaceHand: HandSide = 'left';

  private bodyShiftX = 0;
  private bodyShiftVel = 0;
  private bodyShiftTarget = 0;
  private bodyTilt = 0;
  private bodyTiltVel = 0;
  private bodyTiltTarget = 0;
  private diagnosticTilt = 0;
  private lastPhysicsScale: number | null = null;
  private lastPhysicsPeek: string | null = null;
  private bodyDiveY = 0;
  private bodyBob = 0;
  // Source-sprite pixels: much smaller than the cat's gaze, for a calm human face.
  private gazeX = 0;
  private gazeY = 0;
  private lastGazeKey: { x: number; y: number } | null = null;

  private leftHand: HandState = {
    x: 155,
    y: 312,
    tx: 155,
    ty: 312,
    lastAt: -10000,
    squash: 0,
    heldVks: new Map(),
  };
  private rightHand: HandState = {
    x: 235,
    y: 312,
    tx: 235,
    ty: 312,
    lastAt: -10000,
    squash: 0,
    heldVks: new Map(),
  };

  private particles: FloatingParticle[] = [];

  public setSkin(skin: BoySkinId): void {
    if (this.skin === skin) return;
    this.releaseSprites();
    this.skin = skin;
    this.bodyShiftX = this.bodyShiftVel = this.bodyShiftTarget = 0;
    this.bodyTilt = this.bodyTiltVel = this.bodyTiltTarget = this.diagnosticTilt = 0;
    this.lastPhysicsScale = null;
    this.lastPhysicsPeek = null;
    this.moodTier = 0;this.typingHeat = 0;this.keyTimes.length = 0;
    this.blinkUntil = 0;
  }

  private facePoint(x: number, y: number) {
    return this.isPinkGeometry ? { x: x / 400, y: y / 512 } : facePoint(x, y);
  }

  private imagePoint(x: number, y: number) {
    return this.isPinkGeometry ? {
      x: (PINK_LANDMARKS.x + x * PINK_LANDMARKS.w) / PINK_IMAGE.w,
      y: (PINK_LANDMARKS.y + y * PINK_LANDMARKS.h) / PINK_IMAGE.h,
    } : { x, y };
  }

  private ensureBaseImage(): HTMLImageElement {
    if (!this.baseImage) {
      if (this.fixedArtwork) return this.baseImage = this.ensureNingArtwork().getFrames('idle').body;
      this.baseImage = new Image();
      this.baseImage.decoding = 'async';
      this.baseImage.src = outlineShapeUrl;
    }
    return this.baseImage;
  }

  private ensureNingArtwork(): NingArtwork {
    return this.ningArtwork ?? (this.ningArtwork = new NingArtwork());
  }

  public async preloadSprites(): Promise<void> {
    if(this.fixedArtwork) { this.ensureBaseImage();await this.ensureNingArtwork().preload();return; }
    await this.ensureBaseImage().decode();
  }

  public releaseSprites(): void {
    this.bodyOutlinePoints = null;this.characterOutlinePoints = null;
    if (this.baseImage) this.baseImage.src = '';
    this.baseImage = null;
    this.ningArtwork?.release();this.ningArtwork = null;
    this.particles.length = 0;
    this.nextParticleAt = 0;
    if (this.sleeveLayer) {
      this.sleeveLayer.width = 0;
      this.sleeveLayer.height = 0;
      this.sleeveLayer = null;
    }
    if (this.sleeveTexture) {
      this.sleeveTexture.width = this.sleeveTexture.height = 0;
      this.sleeveTexture = null;
    }
    this.sleevePatterns = new WeakMap();
    this.resetHands();
  }

  public resetHands(): void {
    this.heldAt.clear();
    this.heldHands.clear();
    this.lastSpaceHand = 'left';
    for (const hand of [this.leftHand, this.rightHand]) {
      hand.heldVks.clear();
      hand.lastAt = -10000;
      hand.squash = 0;
    }
    this.lastKeyAt = -10000;
    this.lastGazeKey = null;
    this.gazeX = this.gazeY = 0;
  }

  public hasHeldKeys(): boolean {
    return this.leftHand.heldVks.size > 0 || this.rightHand.heldVks.size > 0;
  }

  public onLand(now: number): void { this.landedAt = now; }

  public clearMoodParticles(): void {
    this.particles.length = 0;this.nextParticleAt = 0;
  }

  public getStateLabel(now: number, layout: DaFeiYuLayout): string {
    if (layout.privacyMode) return '隐私防偷窥';
    if ((layout.peekAmount ?? 0) > 0.45) return '贴边偷看';
    if (this.pose.lift > 0.35) return '拎起轻晃';
    if (this.pose.sleep > 0.5) return '坐着睡觉 Zzz';
    if (this.pose.crossEye > 0.1) return '对眼 👀';
    if (this.pose.angry > 0.15) return '生气 💢';
    if (this.hasHeldKeys() || now - this.lastKeyAt < 550) return '打字中';
    if (layout.mouseLeft || layout.mouseRight || layout.mouseMiddle || now - layout.mouseActiveAt < 900) return '使用鼠标';
    if (this.pose.knead > 0.2) return '双手轻拍';
    if (this.pose.curious > 0.2) return '好奇侧头';
    if (layout.petEnergy > 0.25) return '摸头开心';
    return '平静待机';
  }

  public refreshHeldKey(vk: number, now: number): void {
    if (this.heldAt.has(vk)) this.heldAt.set(vk, now);
  }

  public expireHeldKeys(now: number): number[] {
    const expired: number[] = [];
    for (const [vk, at] of this.heldAt) {
      if (now - at > 15000) { this.onKeyUp(vk);expired.push(vk); }
    }
    return expired;
  }

  public onPrivacyModeChanged(active: boolean): void {
    if (active) {
      this.resetHands();
      this.keyTimes.length = 0;
      this.particles.length = 0;
    }
  }

  public onPrivacyTyping(): void {
    this.bodyBob = Math.min(0.65, this.bodyBob + 0.42);
  }

  public resetLeftHandForMouse(): void {
    this.syncHeldHands(true, performance.now());
    this.leftHand.lastAt = -10000;
  }

  private isMouseBusy(now: number, layout: DaFeiYuLayout): boolean {
    // Match the original cat's input handoff; the idle palm can linger longer.
    return !!(layout.mouseLeft || layout.mouseRight || layout.mouseMiddle || now - layout.mouseActiveAt < 320);
  }

  private isMousePose(now: number, layout: DaFeiYuLayout): boolean {
    return this.isMouseBusy(now, layout) ||
      (!this.hasHeldKeys() && now - this.lastKeyAt >= 550 && now - layout.mouseActiveAt < 900);
  }

  private syncHeldHands(mouseBusy: boolean, now: number): void {
    const changed = new Set<HandState>();
    for (const hand of [this.leftHand, this.rightHand]) {
      for (const [vk, pt] of hand.heldVks) {
        const target = !mouseBusy && this.heldHands.get(vk) === 'left' ? this.leftHand : this.rightHand;
        if (target === hand) continue;
        hand.heldVks.delete(vk);target.heldVks.set(vk, pt);
        changed.add(hand);changed.add(target);
      }
    }
    for (const hand of changed) {
      // Recover each hand's most recently pressed key, not the last key moved
      // between maps. Mouse use is temporary and must not erase keyboard ownership.
      let newest = -Infinity;
      for (const [vk, pt] of hand.heldVks) {
        const at = this.heldAt.get(vk) ?? -10000;
        if (at < newest) continue;
        newest = at;hand.tx = pt.x;hand.ty = pt.y;
      }
      hand.lastAt = hand.heldVks.size ? now : -10000;
    }
  }

  public onMouseAction(): void {
    this.bodyBob = Math.min(0.65, this.bodyBob + 0.12);
  }

  public previewKey(pt: { x: number; y: number }, layout: DaFeiYuLayout, side?: HandSide): void {
    this.animateKey(pt, layout, undefined, side);
  }

  public onKeyDown(
    vk: number,
    pt: { x: number; y: number },
    layout: DaFeiYuLayout,
    repeat: boolean,
    side?: HandSide,
  ): void {
    if (repeat) return;
    if (!layout.privacyMode) this.heldAt.set(vk, performance.now());
    this.animateKey(pt, layout, vk, side);
  }

  private animateKey(pt: { x: number; y: number }, layout: DaFeiYuLayout, vk?: number, side?: HandSide): void {
    if (layout.privacyMode) return;
    const now = performance.now();
    this.lastKeyAt = now;
    this.lastGazeKey = { ...pt };
    this.keyTimes.push(now);
    this.bodyBob = Math.min(1.1, this.bodyBob + 0.48);
    const normX = Math.max(-1, Math.min(1, (pt.x - layout.kbCenterX) / (layout.kbWidth * 0.46)));
    const mouseBusy = this.isMouseBusy(now, layout);
    let home = side ?? (pt.x < layout.kbCenterX ? 'left' : 'right');
    if (vk === 0x20) {
      if (mouseBusy) home = 'right';
      else { this.lastSpaceHand = this.lastSpaceHand === 'left' ? 'right' : 'left';home = this.lastSpaceHand; }
    }
    if (vk !== undefined) this.heldHands.set(vk, home);
    this.syncHeldHands(mouseBusy, now);
    if (!mouseBusy) {
      this.bodyTiltTarget = normX * 0.045;
      this.bodyShiftTarget = normX * (layout.is108 ? 34 : 20);
    }
    // pt is already projected for the keyboard orientation. Never mirror or clamp it again.
    const hand = !mouseBusy && home === 'left' ? this.leftHand : this.rightHand;
    hand.tx = pt.x;
    hand.ty = pt.y;
    hand.lastAt = now;
    hand.squash = 1;
    if (vk !== undefined) hand.heldVks.set(vk, { ...pt });
  }

  public onKeyUp(vk: number): void {
    this.heldAt.delete(vk);
    this.heldHands.delete(vk);
    for (const hand of [this.leftHand, this.rightHand]) {
      if (!hand.heldVks.delete(vk)) continue;
      const remaining = [...hand.heldVks.values()].pop();
      if (remaining) {
        hand.tx = remaining.x;
        hand.ty = remaining.y;
      }
      hand.lastAt = performance.now();
    }
  }

  private spawnParticles(x: number, y: number): void {
    this.particles.push({
      x: x + (Math.random() - 0.5) * 48,
      y: y + (Math.random() - 0.5) * 16,
      vx: (Math.random() - 0.5) * 0.8,
      vy: -1.1 - Math.random() * 1.2,
      life: 1,
      kind: this.nextParticleKind,
    });
    this.nextParticleKind = this.nextParticleKind === 'heart' ? 'note' : 'heart';
  }

  public update(dt: number, now: number, layout: DaFeiYuLayout): void {
    this.bodyBob *= Math.exp(-12 * dt);

    const isHappy = !layout.privacyMode && layout.petEnergy > 0.25;
    const isTyping =
      !layout.privacyMode &&
      (now - this.lastKeyAt < 550 ||
        this.leftHand.heldVks.size > 0 ||
        this.rightHand.heldVks.size > 0);
    const mouseMode =
      !layout.privacyMode &&
      !this.isPettingPose(now, layout) &&
      this.isMousePose(now, layout);
    this.syncHeldHands(mouseMode, now);

    // Input wins immediately; settled shoulders and hands still use their normal springs.
    const m = layout.motion;
    const quiet = !layout.privacyMode && !isTyping && !mouseMode && (layout.peekAmount ?? 0) < 0.08;
    const idle = m?.idle;
    const envelope = idle ? Math.sin(Math.PI * idle.progress) ** 2 : 0;
    this.pose = {
      sleep: quiet ? Math.min(1, m?.sleep ?? 0) : 0,
      curious: !isTyping && !layout.privacyMode ? Math.min(1, m?.curious ?? 0) : 0,
      angry: !layout.privacyMode && (m?.sleep ?? 0) < 0.3 && (m?.lift ?? 0) < 0.3 && (m?.crossEye ?? 0) < 0.05 ? Math.min(1, m?.angry ?? 0) : 0,
      crossEye: !layout.privacyMode && (m?.sleep ?? 0) < 0.3 && (m?.lift ?? 0) < 0.3 ? Math.max(0, Math.min(1, m?.crossEye ?? 0)) : 0,
      knead: quiet ? m?.knead ?? 0 : 0,
      lift: !layout.privacyMode ? Math.min(1, m?.lift ?? 0) : 0,
      swing: m?.swing ?? 0,
      idleTilt: quiet && idle?.kind === 'tilt' ? envelope * idle.side * 0.035 : 0,
    };

    // 1) Calm 2.8s typing-speed window + hysteresis-locked blush mood (min 2.2s dwell, zero flicker!)
    while (this.keyTimes.length && now - this.keyTimes[0] > 2800) {
      this.keyTimes.shift();
    }
    const typingCPS = this.keyTimes.length / 2.8;
    const heatTarget = layout.privacyMode
      ? 0
      : Math.min(1, Math.max(0, (typingCPS - 2.4) / 5.4));
    if (heatTarget > this.typingHeat) {
      this.typingHeat += (heatTarget - this.typingHeat) * (1 - Math.exp(-2.2 * dt));
    } else {
      this.typingHeat += (heatTarget - this.typingHeat) * (1 - Math.exp(-0.65 * dt));
    }

    const dwell = now - this.moodChangedAt;
    if (this.moodTier === 0) {
      if (this.typingHeat >= 0.40 && dwell >= 1400) {
        this.moodTier = 1;
        this.moodChangedAt = now;
      }
    } else if (this.moodTier === 1) {
      if (this.typingHeat >= 0.78 && dwell >= 1800) {
        this.moodTier = 2;
        this.moodChangedAt = now;
      } else if (this.typingHeat < 0.22 && dwell >= 2200) {
        this.moodTier = 0;
        this.moodChangedAt = now;
      }
    } else if (this.moodTier === 2) {
      if (this.typingHeat < 0.55 && dwell >= 2200) {
        this.moodTier = 1;
        this.moodChangedAt = now;
      }
    }

    // Natural calm blinking every 4.5 - 7.2s
    if (now >= this.nextBlinkAt) {
      this.blinkUntil = now + 135;
      this.nextBlinkAt = now + 4500 + Math.random() * 2700;
    }

    const charX = layout.is108 ? layout.kbCenterX : 218;
    if (!layout.privacyMode && this.pose.angry < 0.08 && this.pose.crossEye < 0.01 && (isHappy || this.moodTier === 2)) {
      if (now >= this.nextParticleAt) {
        // Keep the two symbols present at any frame rate, above and outside the face.
        const origin = this.computeGeom(now, layout).spritePointToWorld(
          this.nextParticleKind === 'heart' ? 0.12 : 0.88, 0.14,
        );
        this.spawnParticles(origin.x, origin.y);
        this.nextParticleAt = now + (isHappy ? 230 : 480);
      }
    } else {
      this.nextParticleAt = 0;
    }

    const peekAmt = Math.max(0, Math.min(1, layout.peekAmount ?? 0));
    const isPeeking = peekAmt > 0.08;

    // 2) Body spring physics
    if (isPeeking) {
      // Keep head cleanly anchored on the peek pivot (no off-center mouse-lean shift or typing dive)
      this.bodyShiftTarget = 0;
      this.bodyTiltTarget = Math.sin(now * 0.0026) * 0.025;
      this.bodyDiveY *= Math.exp(-10 * dt);
    } else if (layout.privacyMode) {
      this.bodyShiftTarget = 0;
      const shySway =
        Math.sin(now * 0.0042) * 0.032 +
        (now - layout.privacyTypingAt < 240 ? Math.sin(now * 0.04) * 0.024 : 0);
      this.bodyTiltTarget = shySway;
      this.bodyDiveY *= Math.exp(-9 * dt);
    } else if (this.pose.lift > 0.05) {
      this.bodyShiftTarget = this.pose.swing * 5;
      this.bodyTiltTarget = this.pose.swing * 0.095 * this.pose.lift;
      this.bodyDiveY += (-7 * this.pose.lift - this.bodyDiveY) * (1 - Math.exp(-10 * dt));
    } else if(this.fixedArtwork && (this.pose.angry>0.08 || this.pose.crossEye>0.05)) {
      const anger=this.pose.angry,boop=this.pose.crossEye;
      this.bodyShiftTarget=Math.sin(now*0.035)*anger*2;
      this.bodyTiltTarget=Math.sin(now*(anger>0.08?0.035:0.012))*(anger*0.018+boop*0.025);
      this.bodyDiveY+=(-3*boop-this.bodyDiveY)*(1-Math.exp(-9*dt));
    } else if (mouseMode) {
      // A human torso only leans slightly toward the mouse. The old whale lean
      // dragged the right shoulder far away from the keyboard on the 108-key layout.
      const baseShift = this.isPinkGeometry ? 0 : layout.is108 ? -44 : -24;
      const keyboardBusy = this.rightHand.heldVks.size > 0 || now - this.rightHand.lastAt < 380;
      const balancedShift = keyboardBusy ? (layout.mouseBtnX + this.rightHand.tx) * 0.5 - charX : baseShift;
      this.bodyShiftTarget = this.isPinkGeometry ? 0 : Math.max(baseShift, balancedShift) + (layout.mouseNX - 0.5) * 8;
      this.bodyTiltTarget = (this.isPinkGeometry ? PINK_BOY.mouseTilt : -0.10) - this.pose.curious * 0.025;
      this.bodyDiveY += ((this.isPinkGeometry ? 0 : 8) - this.bodyDiveY) * (1 - Math.exp(-10 * dt));
    } else if (!isTyping) {
      this.bodyShiftTarget = 0;
      this.bodyTiltTarget = this.pose.sleep * 0.035 + this.pose.curious * -0.045 + this.pose.idleTilt;
      const dive = this.pose.sleep * 7;
      this.bodyDiveY += (dive - this.bodyDiveY) * (1 - Math.exp(-9 * dt));
    } else {
      const leftBusy = this.leftHand.heldVks.size > 0 || now - this.leftHand.lastAt < 380;
      const rightBusy = this.rightHand.heldVks.size > 0 || now - this.rightHand.lastAt < 380;
      if (leftBusy && rightBusy) {
        // Balance a two-handed reach instead of leaning toward the last key only.
        const center = (this.leftHand.tx + this.rightHand.tx) * 0.5;
        this.bodyShiftTarget = Math.max(-30, Math.min(30, center - charX));
        this.bodyTiltTarget = Math.max(-0.035, Math.min(0.035, (center - layout.kbCenterX) / layout.kbWidth * 0.08));
      }
      this.bodyDiveY *= Math.exp(-9 * dt);
    }

    // Ning leans gently for keyboard/mouse input and settles upright for other
    // poses. Keep the target separate: scaling the stored key target each frame
    // would make a held key's lean fade away. Other characters retain their spring.
    const ningInputTilt = !isPeeking && !layout.privacyMode && this.pose.lift <= 0.05 &&
      this.pose.angry <= 0.08 && this.pose.crossEye <= 0.05 && (isTyping || mouseMode);
    const tiltTarget = this.fixedArtwork
      ? ningInputTilt ? Math.max(-0.045, Math.min(0.045, this.bodyTiltTarget * 0.7)) : 0
      : this.bodyTiltTarget;
    const rawTarget = tiltTarget;
    const safeTarget = Number.isFinite(rawTarget) ? Math.max(-0.35, Math.min(0.35, rawTarget)) : 0;
    const peekState = layout.peekEdge ?? (isPeeking ? 'peek' : 'none');
    const scaleState = typeof layout.renderScale === 'number' && Number.isFinite(layout.renderScale)
      ? layout.renderScale : null;
    if ((this.lastPhysicsScale !== null && scaleState !== null && Math.abs(scaleState - this.lastPhysicsScale) > 0.02) ||
      (this.lastPhysicsPeek !== null && peekState !== this.lastPhysicsPeek)) {
      // A changed coordinate basis must not inherit angular or shoulder momentum.
      this.bodyTiltVel = 0;
      this.bodyShiftVel = 0;
    }
    this.lastPhysicsScale = scaleState;
    this.lastPhysicsPeek = peekState;

    const previousAngle = this.bodyTilt;
    let rawAngle = this.bodyTilt;
    let rawAngularVelocity = this.bodyTiltVel;
    if (!Number.isFinite(this.bodyTilt) || !Number.isFinite(this.bodyTiltVel) ||
      !Number.isFinite(this.bodyShiftX) || !Number.isFinite(this.bodyShiftVel)) {
      this.bodyTilt = 0;
      this.bodyTiltVel = 0;
      this.bodyShiftX = 0;
      this.bodyShiftVel = 0;
    }

    // Substep the two explicit-Euler springs even when the render loop is slow.
    // The hard bounds are a final guard against corrupt input or a bad state restore.
    const physicsDt = Number.isFinite(dt) ? Math.max(0, Math.min(0.05, dt)) : 0;
    const substeps = Math.max(1, Math.ceil(physicsDt / (1 / 120)));
    const step = physicsDt / substeps;
    const safeShiftTarget = Number.isFinite(this.bodyShiftTarget)
      ? Math.max(-80, Math.min(80, this.bodyShiftTarget)) : 0;
    for (let i = 0; i < substeps; i++) {
      const shiftAcc = (safeShiftTarget - this.bodyShiftX) * 160 - this.bodyShiftVel * 18;
      const nextShiftVel = this.bodyShiftVel + shiftAcc * step;
      const tiltAcc = (safeTarget - this.bodyTilt) * (this.fixedArtwork ? 120 : 180) -
        this.bodyTiltVel * (this.fixedArtwork ? 22 : 17);
      const nextTiltVel = this.bodyTiltVel + tiltAcc * step;
      rawAngle = this.bodyTilt + nextTiltVel * step;
      rawAngularVelocity = nextTiltVel;
      this.bodyShiftVel = Math.max(-400, Math.min(400, nextShiftVel));
      this.bodyShiftX += this.bodyShiftVel * step;
      if (this.bodyShiftX < -80 || this.bodyShiftX > 80) {
        this.bodyShiftX = Math.max(-80, Math.min(80, this.bodyShiftX));
        if (this.bodyShiftX * this.bodyShiftVel > 0) this.bodyShiftVel = 0;
      }
      this.bodyTiltVel = Math.max(-2.4, Math.min(2.4, nextTiltVel));
      this.bodyTilt = Math.max(-0.35, Math.min(0.35, rawAngle));
      if (this.bodyTilt !== rawAngle && this.bodyTilt * this.bodyTiltVel > 0) this.bodyTiltVel = 0;
    }
    const angularVelocity = (this.bodyTilt - this.diagnosticTilt) / Math.max(0.001, physicsDt);
    const angleJump = Math.abs(this.bodyTilt - this.diagnosticTilt);
    if (!Number.isFinite(previousAngle) || !Number.isFinite(rawTarget) || !Number.isFinite(rawAngle) ||
      !Number.isFinite(rawAngularVelocity) || !Number.isFinite(angularVelocity) ||
      Math.abs(rawAngle) > 0.35 || Math.abs(rawAngularVelocity) > 2.4 || angleJump > 0.12 ||
      Math.abs(angularVelocity) > 3.5) {
      logDiagnosticThrottled('boy-torso-rotation-anomaly', 'pose', '[DIAG_BODY_SPIN] 躯干异常已限幅并复位', {
        dt, safeDt: physicsDt, trigger: 'body-spring', scale: layout.renderScale,
        peekEdge: peekState, rawTargetAngle: rawTarget, rawAngle, previousAngle,
        angle: this.bodyTilt, clampedAngularVelocity: this.bodyTiltVel, measuredAngularVelocity: angularVelocity,
      }, 1500);
    }
    this.diagnosticTilt = this.bodyTilt;

    this.updateHands(dt, now, layout);
    this.updateGaze(dt, now, layout);

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.life -= 0.022 * (dt * 60);
      if (p.life <= 0) this.particles.splice(i, 1);
    }
  }

  private computeGeom(now: number, layout: DaFeiYuLayout) {
    const pink = this.isPinkGeometry ? pinkBoyScene(layout.is108, layout.kbCenterX, layout.kbCenterY) : null;
    const charX = layout.is108 ? layout.kbCenterX : 218;
    const drawW = pink ? PINK_IMAGE.w * pink.scale : layout.is108 ? 280 : 267;
    const drawH = pink ? PINK_IMAGE.h * pink.scale : drawW * BASE_H / BASE_W;
    const baseCharY = pink ? pink.origin.y + drawH : layout.is108 ? 378 : 375;
    const landing = Math.max(0, (now - this.landedAt) / 1000);
    const settle = landing < 0.8 ? Math.sin(landing * 18) * Math.exp(-landing * 6) : 0;
    const breath = Math.sin(now * (this.pose.sleep > 0.5 ? 0.0017 : 0.0034)) * 2.2 + this.bodyBob * 3.8 + this.bodyDiveY + settle * 5;
    const charCenterX = (pink ? pink.pivot.x : charX) + this.bodyShiftX;
    const charBaseY = baseCharY + breath;
    const pivotOff = pink ? (PINK_IMAGE.h - PINK_BOY.pivot.y) * pink.scale : 48;
    const pivotY = charBaseY - pivotOff;
    const localLeft = pink ? -PINK_BOY.pivot.x * pink.scale : -drawW * 0.5;
    const localTop = -drawH + pivotOff;
    const scaleX = 1 + this.bodyBob * 0.022 + settle * 0.008;
    const scaleY = 1 - this.bodyBob * 0.018 - this.pose.sleep * 0.012 - settle * 0.012;

    const pointToWorld = (normX: number, normY: number) => {
      const lx = (localLeft + normX * drawW) * scaleX;
      const ly = (localTop + normY * drawH) * scaleY;
      const c = Math.cos(this.bodyTilt);
      const s = Math.sin(this.bodyTilt);
      return {
        x: charCenterX + lx * c - ly * s,
        y: pivotY + lx * s + ly * c,
      };
    };
    const spritePointToWorld = (normX: number, normY: number) => {
      const p = this.imagePoint(normX, normY);return pointToWorld(p.x, p.y);
    };
    const sourcePointToWorld = (point: { x: number; y: number }) =>
      pointToWorld(point.x / PINK_IMAGE.w, point.y / PINK_IMAGE.h);

    return {
      charCenterX,
      charBaseY,
      drawW,
      drawH,
      characterDrawW: drawW * (this.isPinkGeometry ? PINK_LANDMARKS.w / PINK_IMAGE.w : 1),
      characterDrawH: drawH * (this.isPinkGeometry ? PINK_LANDMARKS.h / PINK_IMAGE.h : 1),
      pivotOff,
      pivotY,
      scaleX, scaleY,
      localLeft, localTop,
      spritePointToWorld,
      sourcePointToWorld,
    };
  }

  /** Registration from the same transform that paints the complete PNG. */
  public getPinkRegistration(now: number, layout: DaFeiYuLayout) {
    if (!this.isPinkGeometry) return null;
    const g = this.computeGeom(now, layout);
    return { image: PINK_BOY.image,
      origin: g.sourcePointToWorld({ x: 0, y: 0 }),
      axisX: g.sourcePointToWorld({ x: PINK_IMAGE.w, y: 0 }),
      axisY: g.sourcePointToWorld({ x: 0, y: PINK_IMAGE.h }),
      shoulders: { left: g.sourcePointToWorld(PINK_BOY.shoulders.left), right: g.sourcePointToWorld(PINK_BOY.shoulders.right) },
      armShoulders: { left: this.armShoulder(g, 'left'), right: this.armShoulder(g, 'right') },
      hands: { left: { x: this.leftHand.x, y: this.leftHand.y }, right: { x: this.rightHand.x, y: this.rightHand.y } } };
  }

  public getHitZones(now: number, layout: DaFeiYuLayout) {
    const g = this.computeGeom(now, layout);
    if (this.fixedArtwork) return {
      nose: { ...g.sourcePointToWorld({ x: 464, y: 643 }), rx: 28, ry: 22 },
      chin: { ...g.sourcePointToWorld({ x: 490, y: 741 }), rx: 20, ry: 10 },
      head: { ...g.sourcePointToWorld({ x: 490, y: 440 }), rx: g.characterDrawW * .34, ry: g.characterDrawH * .25 },
      body: { ...g.sourcePointToWorld({ x: 490, y: 940 }), rx: g.characterDrawW * .23, ry: g.characterDrawH * .15 },
    };
    const zone = (x: number, y: number, rx: number, ry: number) => ({ ...g.spritePointToWorld(x, y), rx, ry });
    const nose = this.facePoint(200, 230.4), chin = this.facePoint(200, 273.92), head = this.facePoint(200, 153.6);
    return {
      nose: zone(nose.x, nose.y, 26, 20), chin: zone(chin.x, chin.y, 20, 10),
      head: zone(head.x, head.y, g.characterDrawW * 0.34, g.characterDrawH * 0.25),
      body: zone(0.5, 0.73, g.characterDrawW * 0.23, g.characterDrawH * 0.15),
    };
  }

  /** The same shoulder registration and size used by drawShoulderDog. */
  public getCompanionCorners(now: number, layout: DaFeiYuLayout) {
    if (this.fixedArtwork) {
      const g = this.computeGeom(now, layout);
      return [{ x: 582, y: 595 }, { x: 805, y: 595 }, { x: 582, y: 846 }, { x: 805, y: 846 }]
        .map(point => { const p = g.sourcePointToWorld(point);return { x: p.x + NING_SLEEVE.rightRootOffsetX, y: p.y }; });
    }
    return [];
  }

  public hitTestHead(x: number, y: number, now: number, layout: DaFeiYuLayout): boolean {
    const g = this.computeGeom(now, layout);
    const head = this.facePoint(200, 153.6);
    const center = g.spritePointToWorld(head.x, head.y);
    const horizontal = g.spritePointToWorld(head.x + 0.34, head.y);
    const vertical = g.spritePointToWorld(head.x, head.y + 0.25);
    const hx = horizontal.x - center.x, hy = horizontal.y - center.y;
    const vx = vertical.x - center.x, vy = vertical.y - center.y;
    const dx = x - center.x, dy = y - center.y;
    const det = hx * vy - hy * vx;
    const u = (dx * vy - dy * vx) / det;
    const v = (hx * dy - hy * dx) / det;
    return u * u + v * v <= 1;
  }

  private isPettingPose(now: number, layout: DaFeiYuLayout): boolean {
    const typing = now - this.lastKeyAt < 550 ||
      this.leftHand.heldVks.size > 0 || this.rightHand.heldVks.size > 0;
    return (layout.motion?.angry ?? 0) < 0.08 && layout.petEnergy > 0.25 && !typing && !layout.mouseLeft && !layout.mouseRight && !layout.mouseMiddle &&
      (layout.mousePress ?? 0) < 0.08 &&
      (!layout.cursor || this.hitTestHead(layout.cursor.x, layout.cursor.y, now, layout));
  }

  private getExpression(now: number, layout: DaFeiYuLayout): BoyExpression {
    if (layout.privacyMode) return 'privacy';
    if (this.pose.lift > 0.4 || this.pose.sleep > 0.3) return 'blink';
    if (this.pose.crossEye > 0.05) return 'idle';
    if (this.pose.angry > 0.15) return 'angry';
    const idle = layout.motion?.idle;
    if (idle?.kind === 'slowBlink' && idle.progress > 0.25 && idle.progress < 0.72) return 'blink';
    if (layout.petEnergy > 0.25 || this.moodTier === 2) return 'happy';
    if (this.moodTier === 1) return 'shy';
    return now < this.blinkUntil ? 'blink' : 'idle';
  }

  private updateGaze(dt: number, now: number, layout: DaFeiYuLayout): void {
    const held = [...this.leftHand.heldVks.values(), ...this.rightHand.heldVks.values()];
    let target: { x: number; y: number } | null = null;
    if (!layout.privacyMode && held.length) {
      // Simultaneous keys share one stable point instead of fighting each other.
      target = held.reduce((p, key) => ({ x: p.x + key.x / held.length, y: p.y + key.y / held.length }), { x: 0, y: 0 });
    } else if (!layout.privacyMode && now - this.lastKeyAt < 650) {
      target = this.lastGazeKey;
    } else if (!layout.privacyMode && this.pose.curious > 0.1 && layout.cursor) {
      target = layout.cursor;
    } else if (!layout.privacyMode &&
      (layout.mouseLeft || layout.mouseRight || layout.mouseMiddle || now - layout.mouseActiveAt < 900)) {
      target = { x: layout.mouseRestX, y: layout.mouseRestY };
    }
    if (!target && this.pose.curious > 0.1) target = layout.cursor;
    const idle = layout.motion?.idle;
    if (!target && idle?.kind === 'look') target = { x: layout.kbCenterX + idle.side * 80, y: layout.kbCenterY };
    const eye = this.facePoint(200, 207);
    const head = this.computeGeom(now, layout).spritePointToWorld(eye.x, eye.y);
    // Targets are already in screen coordinates for either keyboard view.
    const x = target ? Math.max(-4, Math.min(4, (target.x - head.x) / (layout.kbWidth * 0.5) * 4)) : 0;
    const y = target ? this.pose.curious > 0.1 ? -0.5 : 2 : 0;
    const blend = 1 - Math.exp(-8 * Math.min(dt, 0.05));
    this.gazeX += (x - this.gazeX) * blend;
    this.gazeY += (y - this.gazeY) * blend;
  }

  private traceEyeOpening(ctx: CanvasRenderingContext2D, right: boolean): void {
    ctx.beginPath();
    if (this.isPinkGeometry) {
      if (!right) {
        ctx.moveTo(123, 204);ctx.bezierCurveTo(128, 191, 139, 187, 151, 189);
        ctx.bezierCurveTo(165, 189, 174, 196, 176, 207);
        ctx.bezierCurveTo(178, 220, 168, 230, 156, 230);
        ctx.bezierCurveTo(140, 230, 127, 219, 123, 204);
      } else {
        ctx.moveTo(222, 204);ctx.bezierCurveTo(227, 190, 239, 186, 251, 190);
        ctx.bezierCurveTo(263, 192, 271, 198, 275, 206);
        ctx.bezierCurveTo(270, 221, 257, 230, 241, 230);
        ctx.bezierCurveTo(227, 229, 220, 218, 222, 204);
      }
      ctx.closePath();return;
    }
      if (!right) {
        ctx.moveTo(131, 204);
        ctx.bezierCurveTo(137, 196, 145, 193, 154, 193);
        ctx.bezierCurveTo(166, 193, 173, 198, 174, 205);
        ctx.bezierCurveTo(176, 216, 169, 225, 160, 225);
        ctx.bezierCurveTo(145, 226, 135, 218, 131, 204);
      } else {
        ctx.moveTo(226, 202);
        ctx.bezierCurveTo(231, 194, 242, 192, 252, 194);
        ctx.bezierCurveTo(262, 195, 267, 199, 270, 204);
        ctx.bezierCurveTo(265, 219, 255, 225, 242, 225);
        ctx.bezierCurveTo(232, 224, 224, 215, 226, 202);
      }
    ctx.closePath();
  }

  private applyFaceSpace(ctx: CanvasRenderingContext2D, g: ReturnType<DaFeiYuRenderer['computeGeom']>): void {
    ctx.translate(g.localLeft, g.localTop);
    if (this.fixedArtwork) {
      // Register the existing wired earphones at Ning's ears and shirt collar.
      ctx.scale(g.drawW / 1080, g.drawH / 1456);ctx.translate(-65, 75);ctx.scale(2.777, 2.44);return;
    }
    if (this.isPinkGeometry) {
      ctx.translate(PINK_LANDMARKS.x * g.drawW / PINK_IMAGE.w, PINK_LANDMARKS.y * g.drawH / PINK_IMAGE.h);
      ctx.scale(g.characterDrawW / 400, g.characterDrawH / 512);return;
    }
    ctx.scale(g.drawW / BASE_W, g.drawH / BASE_H);
    ctx.transform(-0.73, 0, 0, 0.71, 286, -12);
  }

  private drawPinkSource(ctx: CanvasRenderingContext2D, image = this.ensureBaseImage()): void {
    // Whole-image drawing in face coordinates. Eye masks restrict the overlay;
    // no pixels are extracted from a cropped source rectangle.
    ctx.drawImage(image,
      -PINK_LANDMARKS.x * 400 / PINK_LANDMARKS.w,
      -PINK_LANDMARKS.y * 512 / PINK_LANDMARKS.h,
      PINK_IMAGE.w * 400 / PINK_LANDMARKS.w,
      PINK_IMAGE.h * 512 / PINK_LANDMARKS.h);
  }

  /** The closed-eye asset supplies only its eye patches. All other pixels and
   * existing expression behavior stay registered to this boy's own base. */


  private drawBoyHeadphones(
    ctx: CanvasRenderingContext2D, g: ReturnType<DaFeiYuRenderer['computeGeom']>,
    amount: number, layer: 'back' | 'front', privacy = false,
  ): void {
    const value = Math.max(0, Math.min(1, amount));
    if (value < 0.015) return;
    if (layer === 'back') return;
    ctx.save();ctx.globalAlpha *= Math.min(1, value * 1.6);
    if (this.fixedArtwork) {
      this.ensureNingArtwork().drawHeadphones(ctx, g.localLeft, g.localTop, g.drawW, g.drawH);
      ctx.restore();return;
    }
    ctx.restore();
  }

  /** Body is behind the keyboard; only open-eye irises receive a small gaze offset. */
  public renderBody(
    ctx: CanvasRenderingContext2D,
    now: number,
    layout: DaFeiYuLayout,
    peekAmount = 0,
    layers: BoyRenderLayers = {},
  ): void {
    const g = this.computeGeom(now, layout);
    const peekP = Math.max(0, Math.min(1, peekAmount));
    const exprKey = this.getExpression(now, layout);

    if(this.fixedArtwork) {
      const base=this.ensureBaseImage();if(!base.complete||!base.naturalWidth)return;
      if(layers.arms!==false&&!layout.privacyMode&&peekP<0.35)this.renderArms(ctx,now,layout,'back');
      ctx.save();ctx.translate(g.charCenterX,g.pivotY);ctx.rotate(this.bodyTilt);ctx.scale(g.scaleX,g.scaleY);
      const ning = this.ensureNingArtwork(), expression = exprKey;
      ning.drawBody(ctx,expression,g.localLeft,g.localTop,g.drawW,g.drawH,
        {x:this.gazeX,y:this.gazeY,crossEye:this.pose.crossEye,curious:this.pose.curious});
      this.drawBoyHeadphones(ctx,g,layout.headphoneAmount??0,'front',layout.privacyMode);
      if (layers.companion !== false) {
        const x = g.localLeft + NING_SLEEVE.rightRootOffsetX / g.scaleX;
        // When arms are absent, paint the original complete dog in this pass.
        if (layout.privacyMode || layers.arms === false) ning.drawDog(ctx, expression, x, g.localTop, g.drawW, g.drawH);
        else ning.drawDogPart(ctx, expression, x, g.localTop, g.drawW, g.drawH, 'back');
      }
      ctx.restore();return;
    }
    const base=this.ensureBaseImage();if(!base.complete||!base.naturalWidth)return;
    if(layers.arms!==false&&!layout.privacyMode&&peekP<.35)this.renderArms(ctx,now,layout,'back');
    ctx.save();ctx.translate(g.charCenterX,g.pivotY);ctx.rotate(this.bodyTilt);ctx.scale(g.scaleX,g.scaleY);
      if (!this.bodyOutlinePoints || !this.characterOutlinePoints) {
        const sample = document.createElement('canvas');sample.width = base.naturalWidth;sample.height = base.naturalHeight;
        const paint = sample.getContext('2d', { willReadFrequently: true });
        if (paint) {
          paint.drawImage(base, 0, 0);
          const pixels = paint.getImageData(0, 0, sample.width, sample.height).data;
          this.characterOutlinePoints = traceBoyBodyOutline(pixels, sample.width, sample.height, 0, PINK_BOY.pivot.x);
          this.bodyOutlinePoints = traceBoyBodyOutline(pixels,
            sample.width, sample.height, 760, PINK_BOY.pivot.x);
        }
        sample.width = 0;sample.height = 0;
      }
      ctx.translate(g.localLeft, g.localTop);ctx.scale(g.drawW / base.naturalWidth, g.drawH / base.naturalHeight);
      strokeBoyBodyOutline(ctx, (this.skin === 'outline-boy' ? this.characterOutlinePoints : this.bodyOutlinePoints) ?? []);
      if (this.skin === 'outline-boy') strokeBoyOutlineFace(ctx, exprKey, this.pose.crossEye, this.gazeX, this.gazeY);

    ctx.restore();
  }

  public renderForeground(
    ctx: CanvasRenderingContext2D,
    dt: number,
    now: number,
    layout: DaFeiYuLayout,
    layers: BoyRenderLayers = {},
  ): void {
    // The dedicated privacy frame already includes both hands covering the eyes.
    if (layout.privacyMode) return;

    if (layers.arms !== false) this.renderArms(ctx, now, layout, 'front');
    if (layers.hud === false) return;
    if (this.skin !== 'outline-boy') this.drawDailyCount(ctx, now, layout);
    if (this.pose.angry > 0.12) {
      const anchor = this.computeGeom(now, layout).spritePointToWorld(0.10, 0.21);
      drawAngerMark(ctx, anchor.x, anchor.y, this.pose.angry * (1 + Math.sin(now * 0.012) * 0.07), this.pose.angry * 1.1);
    }
    if (this.pose.sleep > 0.45) {
      const g = this.computeGeom(now, layout), anchor = g.spritePointToWorld(0.90, 0.13);
      ctx.save();ctx.fillStyle = '#d5e2ef';ctx.textAlign = 'center';
      for (let i = 0; i < 3; i++) {
        const phase = (now / 1800 + i / 3) % 1;
        ctx.globalAlpha = Math.sin(phase * Math.PI) * this.pose.sleep;
        ctx.font = `${11 + phase * 5}px system-ui, sans-serif`;
        ctx.fillText('z', anchor.x + phase * 15, anchor.y - phase * 32);
      }
      ctx.restore();
    }

    // Musical notes & hearts
    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = '#ffd35a';
      ctx.shadowColor = 'rgba(255, 196, 62, 0.5)';
      ctx.shadowBlur = 6;
      ctx.textAlign = 'center';
      ctx.font = '600 16px system-ui, sans-serif';
      ctx.fillText(p.kind === 'heart' ? '♥\uFE0E' : '♫', p.x, p.y);
      ctx.restore();
    }
  }

  /** Paws sit over the sleeve, independently of its fade during edge peeking. */
  public renderCompanionForeground(ctx: CanvasRenderingContext2D, now: number,
    layout: DaFeiYuLayout, layers: BoyRenderLayers = {}): void {
    if (!this.fixedArtwork || layout.privacyMode || layers.arms === false || layers.companion === false) return;
    const g = this.computeGeom(now, layout), expression = this.getExpression(now, layout);
    ctx.save();ctx.translate(g.charCenterX, g.pivotY);ctx.rotate(this.bodyTilt);ctx.scale(g.scaleX, g.scaleY);
    this.ensureNingArtwork().drawDogPart(ctx, expression,
      g.localLeft + NING_SLEEVE.rightRootOffsetX / g.scaleX, g.localTop, g.drawW, g.drawH, 'front');
    ctx.restore();
  }

  private drawDailyCount(ctx: CanvasRenderingContext2D, now: number, layout: DaFeiYuLayout): void {
    if (now >= this.nextCountLabelAt) {
      const count = dailyTypingCounter.getToday();
      if (count !== this.lastDailyCount) {
        this.lastDailyCount = count;
        this.dailyCountLabel = `今日 ${count.toLocaleString()} 次`;
      }
      this.nextCountLabelAt = now + 1000;
    }
    ctx.save();ctx.font = '500 11px system-ui, sans-serif';ctx.textAlign = 'center';
    if (dailyTypingDisplay.position === 'bubble') {
      const anchor = this.computeGeom(now, layout).spritePointToWorld(0.02, 0.29);
      const w = ctx.measureText(this.dailyCountLabel).width + 18, h = 28, r = 9;
      const x = Math.max(6, anchor.x - w), y = anchor.y - h * 0.5;
      ctx.fillStyle = '#fff9e8';ctx.strokeStyle = '#ddbc6d';ctx.lineWidth = 1;
      ctx.beginPath();ctx.moveTo(x + r, y);ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + w - 12, y + h);ctx.lineTo(x + w - 3, y + h + 6);
      ctx.lineTo(x + w - 22, y + h);ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);ctx.closePath();ctx.fill();ctx.stroke();
      ctx.fillStyle = '#6b542c';ctx.fillText(this.dailyCountLabel, x + w * 0.5, y + 18);
    } else {
      const bottom = layout.kbCenterY + Math.abs(Math.sin(layout.kbTiltRad)) * layout.kbWidth * 0.5 +
        Math.abs(Math.cos(layout.kbTiltRad)) * layout.kbHeight * 0.5;
      ctx.fillStyle = '#d1c09c';ctx.fillText(this.dailyCountLabel, layout.kbCenterX, bottom + 24);
    }
    ctx.restore();
  }

  private updateHands(dt: number, now: number, layout: DaFeiYuLayout): void {
    if (layout.privacyMode) return;
    const g = this.computeGeom(now, layout);
    const shL = this.isPinkGeometry ? g.sourcePointToWorld(PINK_BOY.shoulders.left) : g.spritePointToWorld(SHOULDER_X.left, SHOULDER_Y);
    const shR = this.isPinkGeometry ? g.sourcePointToWorld(PINK_BOY.shoulders.right) : g.spritePointToWorld(SHOULDER_X.right, SHOULDER_Y);
    const pink = this.isPinkGeometry ? pinkBoyScene(layout.is108, layout.kbCenterX, layout.kbCenterY) : null;
    const idleLeft = pink?.point(PINK_BOY.idleHands.left);
    const idleRight = pink?.point(PINK_BOY.idleHands.right);

    const isHappy = this.isPettingPose(now, layout);
    const mouseMode =
      !isHappy &&
      !layout.deviceHands &&
      this.isMousePose(now, layout);

    const leftTyping =
      !mouseMode &&
      (now - this.leftHand.lastAt < 380 || this.leftHand.heldVks.size > 0);
    const rightTyping =
      now - this.rightHand.lastAt < 380 || this.rightHand.heldVks.size > 0;

    let lTargetX: number;
    let lTargetY: number;
    let rTargetX: number;
    let rTargetY: number;
    if (this.pose.lift > 0.1) {
      lTargetX = shL.x - 4 + this.pose.swing * 5;lTargetY = shL.y + 88;
      rTargetX = shR.x + 4 + this.pose.swing * 5;rTargetY = shR.y + 88;
    } else if (layout.deviceHands && !leftTyping && !rightTyping && !isHappy) {
      lTargetX=layout.deviceHands.left.x;lTargetY=layout.deviceHands.left.y;
      rTargetX=layout.deviceHands.right.x;rTargetY=layout.deviceHands.right.y;
    } else if (this.pose.knead > 0.05 && !leftTyping && !rightTyping && !mouseMode) {
      const phase = layout.motion?.kneadPhase ?? 0;
      const point = (side: number) => {
        const x = side * layout.kbWidth * 0.22, y = -layout.kbHeight * 0.05;
        return { x: layout.kbCenterX + x * Math.cos(layout.kbTiltRad) - y * Math.sin(layout.kbTiltRad),
          y: layout.kbCenterY + x * Math.sin(layout.kbTiltRad) + y * Math.cos(layout.kbTiltRad) -
            (5 + Math.sin(phase + (side < 0 ? 0 : Math.PI)) * 5) * this.pose.knead };
      };
      const l = point(-1), r = point(1);
      lTargetX = l.x;lTargetY = l.y;rTargetX = r.x;rTargetY = r.y;
    } else if (isHappy) {
      const cheer = Math.sin(now * 0.016) * 5.0;
      lTargetX = shL.x + 18;
      lTargetY = shL.y + 66 + cheer;
      rTargetX = shR.x - 18;
      rTargetY = shR.y + 66 - cheer;
    } else {
      if (mouseMode) {
        // Use the mouse's existing press animation so even a fast down/up has
        // a readable tap, then blend back to the rear palm shell.
        const press = Math.max(layout.mouseLeft || layout.mouseRight || layout.mouseMiddle ? 1 : 0, layout.mousePress ?? 0);
        const reach = Math.min(1, press * 2.5);
        lTargetX = layout.mouseRestX + (layout.mouseBtnX - layout.mouseRestX) * reach;
        lTargetY = layout.mouseRestY + (layout.mouseBtnY + 2.5 - layout.mouseRestY) * reach;
      } else if (leftTyping) {
        lTargetX = this.leftHand.tx;
        lTargetY = this.leftHand.ty + layout.keyboardOffsetY;
      } else {
        lTargetX = idleLeft?.x ?? shL.x + 23;
        lTargetY = idleLeft?.y ?? shL.y + 80;
      }
      if (rightTyping) {
        rTargetX = this.rightHand.tx;
        rTargetY = this.rightHand.ty + layout.keyboardOffsetY;
      } else {
        rTargetX = idleRight?.x ?? shR.x - 23;
        rTargetY = idleRight?.y ?? shR.y + 80;
      }
    }

    const hLerp = 1 - Math.exp(-26 * dt);
    this.leftHand.x += (lTargetX - this.leftHand.x) * hLerp;
    this.leftHand.y += (lTargetY - this.leftHand.y) * hLerp;
    this.rightHand.x += (rTargetX - this.rightHand.x) * hLerp;
    this.rightHand.y += (rTargetY - this.rightHand.y) * hLerp;
    this.leftHand.squash *= Math.exp(-14 * dt);
    this.rightHand.squash *= Math.exp(-14 * dt);

  }

  /** A continuous sleeve and a small round hand, like the original companion's silhouette. */
  private armShoulder(g: ReturnType<DaFeiYuRenderer['computeGeom']>, side: HandSide) {
    const point = this.isPinkGeometry ? g.sourcePointToWorld(PINK_BOY.shoulders[side])
      : g.spritePointToWorld(SHOULDER_X[side], SHOULDER_Y);
    const offset = this.fixedArtwork && side === 'right' ? NING_SLEEVE.rightRootOffsetX : 0;
    // The companion's offset is in body space, so the sleeve root must follow
    // that same rotation while the hand stays on its keyboard/mouse target.
    return { x: point.x + offset * Math.cos(this.bodyTilt), y: point.y + offset * Math.sin(this.bodyTilt) };
  }

  private renderArms(
    ctx: CanvasRenderingContext2D,
    now: number,
    layout: DaFeiYuLayout,
    layer: 'back' | 'front',
  ): void {
    const g = this.computeGeom(now, layout);
    for (const side of ['left', 'right'] as const) {
      const left = side === 'left';
      const hand = left ? this.leftHand : this.rightHand;
      const shoulder = this.armShoulder(g, side);
      if (layer === 'front') {
        this.renderFrontSleeve(ctx, shoulder.x, shoulder.y, hand.x, hand.y, side, hand.squash, g);
      } else {
        this.drawSleeveArm(ctx, shoulder.x, shoulder.y, hand.x, hand.y, side, hand.squash, false, g.drawW / PINK_IMAGE.w);
      }
    }
  }

  private renderFrontSleeve(
    ctx: CanvasRenderingContext2D, sx: number, sy: number, tx: number, ty: number,
    side: 'left' | 'right', squash: number,
    g: ReturnType<DaFeiYuRenderer['computeGeom']>,
  ): void {
    if (![sx, sy, tx, ty, squash, g.drawW].every(Number.isFinite) ||
      Math.max(Math.abs(sx), Math.abs(sy), Math.abs(tx), Math.abs(ty)) > 100000) return;
    const x = Math.floor(Math.min(sx, tx) - 44), y = Math.floor(Math.min(sy, ty) - 44);
    const w = Math.ceil(Math.abs(tx - sx) + 88), h = Math.ceil(Math.abs(ty - sy) + 100);
    if (![x, y, w, h].every(Number.isFinite) || Math.max(Math.abs(x), Math.abs(y)) > 100000 ||
      w <= 0 || h <= 0 || w > 2048 || h > 2048) return;
    const layer = this.sleeveLayer ?? (this.sleeveLayer = document.createElement('canvas'));
    // Cache a small high-resolution surface; copy only the sleeve's bounding box.
    if (layer.width < w * 2) layer.width = Math.ceil(w * 2 / 128) * 128;
    if (layer.height < h * 2) layer.height = Math.ceil(h * 2 / 128) * 128;
    const paint = layer.getContext('2d');
    if (!paint) return;
    paint.setTransform(1, 0, 0, 1, 0, 0);paint.clearRect(0, 0, layer.width, layer.height);
    paint.setTransform(2, 0, 0, 2, -x * 2, -y * 2);
    this.drawSleeveArm(paint, sx, sy, tx, ty, side, squash, true, g.drawW / PINK_IMAGE.w);
    // Ning uses the approved A fade only near the inner left collar. Other
    // skins keep their existing feathering; palm targets stay independent.
    if (this.fixedArtwork) {
      if (side === 'left') this.softenNingSleeveAtCollar(paint, g);
    } else {
      paint.save();paint.globalCompositeOperation = 'destination-out';
      const inner = this.isPinkGeometry ? PINK_BOY.sleeve.featherInner : 18;
      const outer = this.isPinkGeometry ? PINK_BOY.sleeve.featherOuter : 34;
      const mask = paint.createRadialGradient(sx, sy, inner, sx, sy, outer);
      mask.addColorStop(0, 'rgba(0,0,0,1)');mask.addColorStop(1, 'rgba(0,0,0,0)');
      paint.fillStyle = mask;paint.beginPath();paint.arc(sx, sy, outer, 0, Math.PI * 2);paint.fill();
      paint.restore();
    }
    if (layer.width < w * 2 || layer.height < h * 2) return;
    try {
      ctx.drawImage(layer, 0, 0, w * 2, h * 2, x, y, w, h);
    } catch (error) {
      logDiagnosticThrottled('boy-sleeve-cache-invalid', 'render-frame', '袖子缓存无效，改用即时绘制', {
        error: error instanceof Error ? { name: error.name, message: error.message } : String(error),
        sourceSize: { width: layer.width, height: layer.height }, crop: { width: w * 2, height: h * 2 },
      }, 5000);
      this.drawSleeveArm(ctx, sx, sy, tx, ty, side, squash, false, g.drawW / PINK_IMAGE.w);
    }
  }

  /** Blend offset pieces of real cloth once. A large, non-mirrored cache avoids
   * the circular motifs a small reflected tile introduced. Grain density stays
   * fixed in body space instead of stretching with arm length. */
  private getNingSleevePattern(ctx: CanvasRenderingContext2D, sx: number, sy: number,
    ux: number, uy: number, scale: number): CanvasPattern | null {
    if (!this.sleeveTexture) {
      const image = this.ensureNingArtwork().getFrames('privacy').body;
      if (!image.complete || !image.naturalWidth) return null;
      const { x, y, size } = NING_CLOTH_SAMPLE;
      const tile = document.createElement('canvas');tile.width = 256;tile.height = 768;
      const paint = tile.getContext('2d');if (!paint) return null;
      // Copy overlapping, feathered source patches without flipping them. The
      // fixed seed makes the cached texture stable across frames and reloads.
      const patchSize = 48, step = 32;
      const patch = document.createElement('canvas');patch.width = patch.height = patchSize;
      const patchPaint = patch.getContext('2d');if (!patchPaint) return null;
      const mask = document.createElement('canvas');mask.width = mask.height = patchSize;
      const maskPaint = mask.getContext('2d');if (!maskPaint) return null;
      for (const axis of ['x', 'y']) {
        const fade = maskPaint.createLinearGradient(0, 0, axis === 'x' ? patchSize : 0, axis === 'y' ? patchSize : 0);
        fade.addColorStop(0, 'transparent');fade.addColorStop(1 / 6, '#000');
        fade.addColorStop(5 / 6, '#000');fade.addColorStop(1, 'transparent');
        maskPaint.globalCompositeOperation = axis === 'x' ? 'source-over' : 'destination-in';
        maskPaint.fillStyle = fade;maskPaint.fillRect(0, 0, patchSize, patchSize);
      }
      let seed = 0x4e696e67;
      const offset = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;return seed % (size - patchSize + 1); };
      // Flatten only this cached cloth sample; the supplied PNG stays untouched.
      paint.fillStyle = NING_SLEEVE.color;paint.fillRect(0, 0, tile.width, tile.height);
      for (let py = -8; py < tile.height; py += step) for (let px = -8; px < tile.width; px += step) {
        patchPaint.clearRect(0, 0, patchSize, patchSize);
        patchPaint.drawImage(image, x + offset(), y + offset(), patchSize, patchSize, 0, 0, patchSize, patchSize);
        patchPaint.globalCompositeOperation = 'destination-in';patchPaint.drawImage(mask, 0, 0);
        patchPaint.globalCompositeOperation = 'source-over';paint.drawImage(patch, px, py);
      }
      patch.width = patch.height = mask.width = mask.height = 0;
      this.sleeveTexture = tile;
    }
    let pattern = this.sleevePatterns.get(ctx);
    if (!pattern) {
      const created = ctx.createPattern(this.sleeveTexture, 'repeat');if (!created) return null;
      pattern = created;this.sleevePatterns.set(ctx, pattern);
    }
    pattern.setTransform({ a: uy * scale, b: -ux * scale, c: ux * scale, d: uy * scale,
      e: sx - (uy * 128 + ux * 96) * scale, f: sy + (ux * 128 - uy * 96) * scale });
    return pattern;
  }

  private drawSleeveArm(
    ctx: CanvasRenderingContext2D,
    sx: number,
    sy: number,
    targetX: number,
    targetY: number,
    side: 'left' | 'right',
    squash: number,
    withHand: boolean,
    textureScale = 1 / PINK_BOY.pixelsPerUnit,
  ): void {
    if (![sx, sy, targetX, targetY, squash, textureScale, this.bodyTilt].every(Number.isFinite) ||
      Math.max(Math.abs(sx), Math.abs(sy), Math.abs(targetX), Math.abs(targetY)) > 100000) return;
    const dx = targetX - sx, dy = targetY - sy;
    const length = Math.max(0.001, Math.hypot(dx, dy));
    if (!Number.isFinite(length)) return;
    const ux = dx / length, uy = dy / length;
    const sign = side === 'left' ? -1 : 1;
    const wx = targetX - ux * 9, wy = targetY - uy * 9;
    // One smooth cloth shape: the sleeve leaves the shoulder downward and bends
    // toward the key. There are no separate upper-arm/forearm pieces or joints.
    const c1 = { x: sx + dx * 0.12 + sign * Math.min(12, length * 0.08), y: sy + Math.max(17, dy * 0.38) };
    const c2 = { x: wx - dx * 0.12 + sign * Math.min(7, length * 0.04), y: wy - Math.max(8, dy * 0.16) };
    const startLen = Math.max(0.001, Math.hypot(c1.x - sx, c1.y - sy));
    const endLen = Math.max(0.001, Math.hypot(wx - c2.x, wy - c2.y));
    const snx = -(c1.y - sy) / startLen, sny = (c1.x - sx) / startLen;
    const enx = -(wy - c2.y) / endLen, eny = (wx - c2.x) / endLen;
    const root = this.isPinkGeometry ? PINK_BOY.sleeve.root : 16;
    const mid = this.isPinkGeometry ? PINK_BOY.sleeve.mid : 18, cuff = 12;
    ctx.save();
    try {
    if (this.fixedArtwork) ctx.fillStyle =
      this.getNingSleevePattern(ctx, sx, sy, ux, uy, textureScale) ?? NING_SLEEVE.color;
    else {
      const gradient = ctx.createLinearGradient(sx + snx * root, sy + sny * root,
        wx - enx * cuff, wy - eny * cuff);
      const colors = this.isPinkGeometry ? PINK_BOY.sleeve.colors : ['#bed0ed', '#a2b3d8', '#8fa4ce'];
      gradient.addColorStop(0, colors[0]);gradient.addColorStop(0.5, colors[1]);gradient.addColorStop(1, colors[2]);
      ctx.fillStyle = gradient;
    }
    ctx.beginPath();
    ctx.moveTo(sx + snx * root, sy + sny * root);
    ctx.bezierCurveTo(c1.x + snx * mid, c1.y + sny * mid,
      c2.x + enx * mid, c2.y + eny * mid, wx + enx * cuff, wy + eny * cuff);
    ctx.lineTo(wx - enx * cuff, wy - eny * cuff);
    ctx.bezierCurveTo(c2.x - enx * mid, c2.y - eny * mid,
      c1.x - snx * mid, c1.y - sny * mid, sx - snx * root, sy - sny * root);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    if (this.fixedArtwork) {
      // +7.4 logical units is about 25 original-image pixels at 65%.
      // Keep the original shoulder joint, sleeve width, cuff and palm targets.
      ctx.ellipse(sx, sy, root, root + 7.4, this.bodyTilt, 0, Math.PI * 2);
    } else ctx.arc(sx, sy, root, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = this.fixedArtwork ? NING_SLEEVE.outline : this.isPinkGeometry ? PINK_BOY.sleeve.outline : '#48516d';
    ctx.lineWidth = this.isPinkGeometry ? PINK_BOY.sleeve.lineWidth : 1.5;ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx + snx * root, sy + sny * root);
    ctx.bezierCurveTo(c1.x + snx * mid, c1.y + sny * mid,
      c2.x + enx * mid, c2.y + eny * mid, wx + enx * cuff, wy + eny * cuff);
    ctx.moveTo(sx - snx * root, sy - sny * root);
    ctx.bezierCurveTo(c1.x - snx * mid, c1.y - sny * mid,
      c2.x - enx * mid, c2.y - eny * mid, wx - enx * cuff, wy - eny * cuff);
    ctx.stroke();
    // A softly curved cuff and short crease suggest fabric, without an elbow ring.
    ctx.strokeStyle = this.fixedArtwork ? NING_SLEEVE.crease : this.isPinkGeometry ? 'rgba(138,86,105,.50)' : 'rgba(71, 87, 121, 0.50)';ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(wx + enx * (cuff - 1) - ux * 3, wy + eny * (cuff - 1) - uy * 3);
    ctx.quadraticCurveTo(wx - ux * 5, wy - uy * 5,
      wx - enx * (cuff - 1) - ux * 3, wy - eny * (cuff - 1) - uy * 3);
    ctx.stroke();
    if (withHand) this.drawRoundHand(ctx, targetX, targetY, squash);
    } finally {
      ctx.restore();
    }
  }

  private drawRoundHand(ctx: CanvasRenderingContext2D, x: number, y: number, squash = 0): void {
    ctx.save();ctx.translate(x, y);
    const skin = ctx.createRadialGradient(-3, -4, 1, 0, 0, 14);
    skin.addColorStop(0, '#ffe9d0');skin.addColorStop(0.7, '#ffdfc3');skin.addColorStop(1, '#efc5af');
    ctx.fillStyle = skin;ctx.strokeStyle = '#624b57';ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, 11.2 * (1 + squash * 0.10), 10.4 * (1 - squash * 0.08), 0, 0, Math.PI * 2);
    ctx.fill();ctx.stroke();ctx.restore();
  }

  /** Approved A: at most 12% transparency, restricted to the inner sleeve cap. */
  private softenNingSleeveAtCollar(ctx: CanvasRenderingContext2D, g: ReturnType<DaFeiYuRenderer['computeGeom']>): void {
    ctx.save();ctx.globalCompositeOperation = 'destination-out';
    ctx.translate(g.charCenterX, g.pivotY);ctx.rotate(this.bodyTilt);ctx.scale(g.scaleX, g.scaleY);
    ctx.translate(g.localLeft, g.localTop);ctx.scale(g.drawW / 1080, g.drawH / 1456);
    ctx.translate(352, 818);ctx.scale(58, 64);
    const fade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    fade.addColorStop(0, 'rgba(0,0,0,0.12)');fade.addColorStop(.7, 'rgba(0,0,0,0.03)');
    fade.addColorStop(1, 'rgba(0,0,0,0)');ctx.fillStyle = fade;
    ctx.beginPath();ctx.arc(0, 0, 1, 0, Math.PI * 2);ctx.fill();ctx.restore();
  }

  /** Existing edge-peek interaction, using the boy's own sleeves instead of sailor cuffs. */
  public renderEdgePeekHands(
    ctx: CanvasRenderingContext2D,
    edgeX: number,
    midY: number,
    isLeft: boolean,
    peekP: number,
    now: number,
  ): void {
    const alpha = Math.max(0, Math.min(1, (peekP - 0.22) / 0.38));
    if (alpha <= 0.001) return;
    const dir = isLeft ? 1 : -1;
    ctx.save();
    ctx.globalAlpha *= alpha;
    for (const side of [-1, 1]) {
      const bob = Math.sin(now * 0.0032 + side) * 1.4;
      ctx.save();
      ctx.translate(edgeX - dir * (1 - peekP) * 24, midY + side * 72 + bob);
      ctx.rotate(-dir * Math.PI * 0.5);
      this.drawRoundHand(ctx, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }
}
