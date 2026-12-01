import atlasUrl from './assets/clean-boy-b/atlas.png';
import baseUrl from './assets/clean-boy-b/base-no-pocket.png';
import pinkBaseUrl from './assets/pink-boy/base-v2.png';
import pinkClosedUrl from './assets/pink-boy/closed-v2.png';
import type { BoySkinId } from './boySkins';
import dogAtlasUrl from './assets/clean-boy-b/shoulder-dog-atlas.png';
import dogLayout from './assets/clean-boy-b/shoulder-dog-layout.json';
import { dailyTypingCounter, dailyTypingDisplay } from './dailyTypingCounter';
import { drawAngerMark } from './characterFx';
import { PINK_BOY, pinkBoyScene } from './pinkBoyGeometry';

export interface BoyRenderLayers { arms?: boolean; companion?: boolean; hud?: boolean }

interface SpriteFrame { image: HTMLImageElement; x: number; y: number; w: number; h: number }
const ATLAS_FRAMES = {
  "idle": {
    "x": 95,
    "y": 0,
    "w": 400,
    "h": 512
  },
  "blink": {
    "x": 568,
    "y": 0,
    "w": 400,
    "h": 512
  },
  "shy": {
    "x": 1042,
    "y": 0,
    "w": 400,
    "h": 512
  },
  "happy": {
    "x": 95,
    "y": 512,
    "w": 400,
    "h": 512
  },
  "privacy": {
    "x": 567,
    "y": 512,
    "w": 400,
    "h": 512
  }
} as const;
type SpriteName = keyof typeof ATLAS_FRAMES;
type BoyExpression = SpriteName | 'angry';
// Measured inside the opaque shirt, including enough coverage for the sleeve cap.
const SHOULDER_X = { left: 0.33, right: 0.67 } as const;
const SHOULDER_Y = 0.65;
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
  private skin: BoySkinId = 'dafeiyu';
  private sprites: Record<SpriteName, SpriteFrame> | null = null;
  private baseImage: HTMLImageElement | null = null;
  private pinkClosedImage: HTMLImageElement | null = null;
  private dogImage: HTMLImageElement | null = null;
  private sleeveLayer: HTMLCanvasElement | null = null;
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
    this.moodTier = 0;this.typingHeat = 0;this.keyTimes.length = 0;
    this.blinkUntil = 0;
  }

  private facePoint(x: number, y: number) {
    return this.skin === 'pink-boy' ? { x: x / 400, y: y / 512 } : facePoint(x, y);
  }

  private imagePoint(x: number, y: number) {
    return this.skin === 'pink-boy' ? {
      x: (PINK_LANDMARKS.x + x * PINK_LANDMARKS.w) / PINK_IMAGE.w,
      y: (PINK_LANDMARKS.y + y * PINK_LANDMARKS.h) / PINK_IMAGE.h,
    } : { x, y };
  }

  private ensureSprites(): Record<SpriteName, SpriteFrame> {
    if (!this.sprites) {
      const image = new Image();
      image.decoding = 'async';
      image.src = atlasUrl;
      this.sprites = Object.fromEntries(
        Object.entries(ATLAS_FRAMES).map(([name, rect]) => [name, { image, ...rect }]),
      ) as Record<SpriteName, SpriteFrame>;
    }
    return this.sprites;
  }

  private ensureDogImage(): HTMLImageElement {
    if (!this.dogImage) {
      this.dogImage = new Image();
      this.dogImage.decoding = 'async';
      this.dogImage.src = dogAtlasUrl;
    }
    return this.dogImage;
  }

  private ensureBaseImage(): HTMLImageElement {
    if (!this.baseImage) {
      this.baseImage = new Image();
      this.baseImage.decoding = 'async';
      this.baseImage.src = this.skin === 'pink-boy' ? pinkBaseUrl : baseUrl;
      if (this.skin === 'pink-boy') this.ensurePinkClosedImage();
    }
    return this.baseImage;
  }

  private ensurePinkClosedImage(): HTMLImageElement {
    if (!this.pinkClosedImage) {
      this.pinkClosedImage = new Image();
      this.pinkClosedImage.decoding = 'async';
      this.pinkClosedImage.src = pinkClosedUrl;
    }
    return this.pinkClosedImage;
  }

  public async preloadSprites(): Promise<void> {
    await Promise.all([this.ensureSprites().idle.image.decode(), this.ensureBaseImage().decode(), this.ensureDogImage().decode(),
      ...(this.skin === 'pink-boy' ? [this.ensurePinkClosedImage().decode()] : [])]);
  }

  public releaseSprites(): void {
    if (this.sprites) this.sprites.idle.image.src = '';
    this.sprites = null;
    if (this.baseImage) this.baseImage.src = '';
    this.baseImage = null;
    if (this.pinkClosedImage) this.pinkClosedImage.src = '';
    this.pinkClosedImage = null;
    if (this.dogImage) this.dogImage.src = '';
    this.dogImage = null;
    this.particles.length = 0;
    this.nextParticleAt = 0;
    if (this.sleeveLayer) {
      this.sleeveLayer.width = 0;
      this.sleeveLayer.height = 0;
      this.sleeveLayer = null;
    }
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
      this.bodyShiftTarget = this.pose.swing * 3;
      this.bodyTiltTarget = this.pose.swing * 0.055 * this.pose.lift;
      this.bodyDiveY += (-7 * this.pose.lift - this.bodyDiveY) * (1 - Math.exp(-10 * dt));
    } else if (mouseMode) {
      // A human torso only leans slightly toward the mouse. The old whale lean
      // dragged the right shoulder far away from the keyboard on the 108-key layout.
      const baseShift = this.skin === 'pink-boy' ? 0 : layout.is108 ? -44 : -24;
      const keyboardBusy = this.rightHand.heldVks.size > 0 || now - this.rightHand.lastAt < 380;
      const balancedShift = keyboardBusy ? (layout.mouseBtnX + this.rightHand.tx) * 0.5 - charX : baseShift;
      this.bodyShiftTarget = this.skin === 'pink-boy' ? 0 : Math.max(baseShift, balancedShift) + (layout.mouseNX - 0.5) * 8;
      this.bodyTiltTarget = (this.skin === 'pink-boy' ? PINK_BOY.mouseTilt : -0.10) - this.pose.curious * 0.025;
      this.bodyDiveY += ((this.skin === 'pink-boy' ? 0 : 8) - this.bodyDiveY) * (1 - Math.exp(-10 * dt));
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

    const shiftAcc = (this.bodyShiftTarget - this.bodyShiftX) * 160 - this.bodyShiftVel * 18;
    this.bodyShiftVel += shiftAcc * dt;
    this.bodyShiftX += this.bodyShiftVel * dt;

    const tiltAcc = (this.bodyTiltTarget - this.bodyTilt) * 180 - this.bodyTiltVel * 17;
    this.bodyTiltVel += tiltAcc * dt;
    this.bodyTilt += this.bodyTiltVel * dt;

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
    const pink = this.skin === 'pink-boy' ? pinkBoyScene(layout.is108, layout.kbCenterX, layout.kbCenterY) : null;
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
      characterDrawW: drawW * (this.skin === 'pink-boy' ? PINK_LANDMARKS.w / PINK_IMAGE.w : 1),
      characterDrawH: drawH * (this.skin === 'pink-boy' ? PINK_LANDMARKS.h / PINK_IMAGE.h : 1),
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
    if (this.skin !== 'pink-boy') return null;
    const g = this.computeGeom(now, layout);
    return { image: PINK_BOY.image,
      origin: g.sourcePointToWorld({ x: 0, y: 0 }),
      axisX: g.sourcePointToWorld({ x: PINK_IMAGE.w, y: 0 }),
      axisY: g.sourcePointToWorld({ x: 0, y: PINK_IMAGE.h }),
      shoulders: { left: g.sourcePointToWorld(PINK_BOY.shoulders.left), right: g.sourcePointToWorld(PINK_BOY.shoulders.right) },
      hands: { left: { x: this.leftHand.x, y: this.leftHand.y }, right: { x: this.rightHand.x, y: this.rightHand.y } } };
  }

  public getHitZones(now: number, layout: DaFeiYuLayout) {
    const g = this.computeGeom(now, layout);
    const zone = (x: number, y: number, rx: number, ry: number) => ({ ...g.spritePointToWorld(x, y), rx, ry });
    const nose = this.facePoint(200, 230.4), chin = this.facePoint(200, 273.92), head = this.facePoint(200, 153.6);
    return {
      nose: zone(nose.x, nose.y, 11, 8), chin: zone(chin.x, chin.y, 20, 10),
      head: zone(head.x, head.y, g.characterDrawW * 0.34, g.characterDrawH * 0.25),
      body: zone(0.5, 0.73, g.characterDrawW * 0.23, g.characterDrawH * 0.15),
    };
  }

  /** The same shoulder registration and size used by drawShoulderDog. */
  public getCompanionCorners(now: number, layout: DaFeiYuLayout) {
    const g = this.computeGeom(now, layout), frame = dogLayout.frames.idle;
    const width = 0.24, height = g.characterDrawW * width * frame.h / frame.w / g.characterDrawH;
    const x = dogLayout.bodyAnchor.x - width * dogLayout.pawAnchor.x;
    const y = dogLayout.bodyAnchor.y - height * dogLayout.pawAnchor.y;
    return [g.spritePointToWorld(x, y), g.spritePointToWorld(x + width, y),
      g.spritePointToWorld(x, y + height), g.spritePointToWorld(x + width, y + height)];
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
    if (this.skin === 'pink-boy') {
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

  /** Use the existing eyes and skin palette: angled lids and a closed pout. */
  private drawAngryFace(ctx: CanvasRenderingContext2D, g: ReturnType<DaFeiYuRenderer['computeGeom']>): void {
    ctx.save();this.applyFaceSpace(ctx, g);
    // Confine eyelid changes to the original eye openings, preserving the fringe.
    for (const right of [false, true]) {
      ctx.save();this.traceEyeOpening(ctx, right);ctx.clip();
      const outerX = right ? 270 : 131, innerX = right ? 226 : 175;
      ctx.fillStyle = '#f9cdb2';ctx.beginPath();
      ctx.moveTo(outerX, 179);ctx.lineTo(innerX, 179);ctx.lineTo(innerX, 207);
      ctx.lineTo(outerX, 195);ctx.closePath();ctx.fill();
      ctx.strokeStyle = '#443536';ctx.lineWidth = 3;ctx.lineCap = 'round';
      ctx.beginPath();ctx.moveTo(outerX, 195);ctx.lineTo(innerX, 207);ctx.stroke();
      ctx.restore();
    }
    // Feather a tiny skin patch over the painted open smile; keep nose, cheeks,
    // chin outline and all non-face pixels from the original atlas untouched.
    ctx.save();ctx.translate(200, 252);ctx.scale(1, 0.65);
    const skin = ctx.createRadialGradient(0, 0, 21, 0, 0, 29);
    skin.addColorStop(0, '#fdd3bd');skin.addColorStop(1, 'rgba(253,211,189,0)');
    ctx.fillStyle = skin;ctx.beginPath();ctx.arc(0, 0, 29, 0, Math.PI * 2);ctx.fill();ctx.restore();
    ctx.strokeStyle = '#855148';ctx.lineWidth = 2.1;ctx.lineCap = 'round';
    ctx.beginPath();ctx.moveTo(190, 253);ctx.quadraticCurveTo(200, 247, 210, 253);ctx.stroke();
    ctx.restore();
  }

  private drawGaze(
    ctx: CanvasRenderingContext2D, g: ReturnType<DaFeiYuRenderer['computeGeom']>, frame: SpriteFrame,
  ): void {
    if (Math.hypot(this.gazeX, this.gazeY) < 0.08 && this.pose.curious < 0.01 && this.pose.crossEye < 0.01) return;
    ctx.save();
    this.applyFaceSpace(ctx, g);
    // Only the iris moves. The opening clips its travel; eyelids, lashes, hair
    // and the painted face remain fixed. Blink/smile/privacy never call this.
    for (const side of ['left', 'right'] as const) {
      const right = side === 'right';
      ctx.save();this.traceEyeOpening(ctx, right);ctx.clip();
      const white = ctx.createLinearGradient(0, 193, 0, 225);
      white.addColorStop(0, '#cfc1c2');white.addColorStop(0.34, '#fbf9f6');white.addColorStop(1, '#fff9f1');
      ctx.fillStyle = white;ctx.fillRect(126, 190, 148, 39);
      const converge = this.pose.crossEye;
      ctx.translate(this.gazeX * (this.skin === 'pink-boy' ? 1 : -1) * (1 - converge) + (right ? -10 : 10) * converge,
        this.gazeY * (1 - converge));
      const cx = this.skin === 'pink-boy' ? right ? 239 : 156 : right ? 241 : 159;
      const zoom = 1 + this.pose.curious * 0.06;
      ctx.translate(cx, 207);ctx.scale(zoom, zoom);ctx.translate(-cx, -207);
      ctx.beginPath();ctx.ellipse(cx, 207, this.skin === 'pink-boy' ? 17.4 : 15.7,
        this.skin === 'pink-boy' ? 21.0 : 18.8, right ? 0.03 : -0.03, 0, Math.PI * 2);ctx.clip();
      if (this.skin === 'pink-boy') this.drawPinkSource(ctx);
      else ctx.drawImage(frame.image, frame.x, frame.y, frame.w, frame.h, 0, 0, frame.w, frame.h);
      ctx.restore();
    }
    ctx.restore();
  }

  private applyFaceSpace(ctx: CanvasRenderingContext2D, g: ReturnType<DaFeiYuRenderer['computeGeom']>): void {
    ctx.translate(g.localLeft, g.localTop);
    if (this.skin === 'pink-boy') {
      ctx.translate(PINK_LANDMARKS.x * g.drawW / PINK_IMAGE.w, PINK_LANDMARKS.y * g.drawH / PINK_IMAGE.h);
      ctx.scale(g.characterDrawW / 400, g.characterDrawH / 512);return;
    }
    ctx.scale(g.drawW / BASE_W, g.drawH / BASE_H);
    ctx.transform(-0.73, 0, 0, 0.71, 286, -12);
  }

  /** Reuse only facial details/raised sleeves; never paint an old torso or halo. */
  private drawExpressionOverlay(
    ctx: CanvasRenderingContext2D, g: ReturnType<DaFeiYuRenderer['computeGeom']>,
    frame: SpriteFrame, expression: SpriteName,
  ): void {
    if (this.skin === 'pink-boy') { this.drawPinkExpression(ctx, g, expression);return; }
    if (expression === 'idle') return;
    ctx.save();this.applyFaceSpace(ctx, g);
    ctx.beginPath();
    if (expression === 'privacy') {
      // Dedicated baked hands-over-eyes artwork, clipped inside its silhouette.
      // The original idle sleeves/torso and translucent atlas backdrop stay out.
      ctx.save();
      ctx.ellipse(154, 207, 31, 25, 0, 0, Math.PI * 2);
      ctx.moveTo(277, 207);ctx.ellipse(246, 207, 31, 25, 0, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(frame.image, frame.x, frame.y, frame.w, frame.h, 0, 0, frame.w, frame.h);
      ctx.restore();ctx.beginPath();
      ctx.moveTo(127, 211);ctx.bezierCurveTo(135, 195, 164, 197, 176, 211);
      ctx.bezierCurveTo(188, 224, 179, 244, 166, 249);
      ctx.bezierCurveTo(155, 288, 132, 337, 98, 363);
      ctx.bezierCurveTo(80, 345, 68, 323, 73, 301);
      ctx.bezierCurveTo(79, 279, 101, 260, 111, 244);
      ctx.lineTo(128, 231);ctx.closePath();
      ctx.moveTo(273, 211);ctx.bezierCurveTo(265, 195, 236, 197, 224, 211);
      ctx.bezierCurveTo(212, 224, 221, 244, 234, 249);
      ctx.bezierCurveTo(245, 288, 268, 337, 302, 363);
      ctx.bezierCurveTo(320, 345, 332, 323, 327, 301);
      ctx.bezierCurveTo(321, 279, 299, 260, 289, 244);
      ctx.lineTo(272, 231);ctx.closePath();
    } else if (expression === 'shy') {
      ctx.ellipse(140, 234, 23, 14, 0, 0, Math.PI * 2);
      ctx.moveTo(283, 234);ctx.ellipse(260, 234, 23, 14, 0, 0, Math.PI * 2);
    } else {
      ctx.ellipse(154, 207, 31, 25, 0, 0, Math.PI * 2);
      ctx.moveTo(277, 207);ctx.ellipse(246, 207, 31, 25, 0, 0, Math.PI * 2);
    }
    ctx.clip();
    ctx.drawImage(frame.image, frame.x, frame.y, frame.w, frame.h, 0, 0, frame.w, frame.h);
    ctx.restore();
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
  private drawPinkExpression(
    ctx: CanvasRenderingContext2D, g: ReturnType<DaFeiYuRenderer['computeGeom']>, expression: SpriteName,
  ): void {
    if (expression === 'idle') return;
    ctx.save();this.applyFaceSpace(ctx, g);
    if (expression === 'blink' || expression === 'privacy') {
      const closed = this.ensurePinkClosedImage();
      if (closed.complete && closed.naturalWidth) {
        ctx.beginPath();ctx.ellipse(154, 207, 35, 30, 0, 0, Math.PI * 2);
        ctx.moveTo(281, 207);ctx.ellipse(246, 207, 35, 30, 0, 0, Math.PI * 2);
        ctx.clip();
        this.drawPinkSource(ctx, closed);
      }
      ctx.restore();return;
    }
    if (expression === 'shy') {
      for (const x of [139, 260]) {
        ctx.save();ctx.translate(x, 237);ctx.scale(1, 0.53);
        const blush = ctx.createRadialGradient(0, 0, 1, 0, 0, 23);
        blush.addColorStop(0, 'rgba(244,113,135,.38)');blush.addColorStop(1, 'rgba(244,113,135,0)');
        ctx.fillStyle = blush;ctx.beginPath();ctx.arc(0, 0, 23, 0, Math.PI * 2);ctx.fill();ctx.restore();
      }
    } else {
      for (const right of [false, true]) {
        const x = right ? 248 : 150;
        ctx.save();
        // A fitted skin patch includes the painted upper lash, while keeping
        // the fringe and eyebrows outside the opening untouched.
        ctx.beginPath();
        if (!right) {
          ctx.moveTo(121, 201);ctx.bezierCurveTo(124, 184, 142, 178, 158, 184);
          ctx.bezierCurveTo(170, 190, 179, 199, 180, 211);
          ctx.bezierCurveTo(180, 230, 159, 237, 142, 229);
          ctx.bezierCurveTo(131, 224, 124, 214, 121, 201);
        } else {
          ctx.moveTo(219, 208);ctx.bezierCurveTo(220, 188, 239, 178, 256, 185);
          ctx.bezierCurveTo(271, 190, 278, 200, 278, 211);
          ctx.bezierCurveTo(275, 228, 255, 237, 238, 231);
          ctx.bezierCurveTo(225, 227, 220, 217, 219, 208);
        }
        ctx.closePath();
        const skin = ctx.createLinearGradient(x, 181, x, 234);
        skin.addColorStop(0, '#ffdfca');skin.addColorStop(1, '#ffdbc5');
        ctx.fillStyle = skin;ctx.fill();
        ctx.strokeStyle = '#4b302b';ctx.lineWidth = 3.2;ctx.lineCap = 'round';
        const l = right ? 225 : 128, r = right ? 272 : 174;
        ctx.beginPath();ctx.moveTo(l, 210);
        ctx.quadraticCurveTo((l + r) / 2, expression === 'happy' ? 191 : 221, r, 210);
        ctx.stroke();ctx.restore();
      }
    }
    ctx.restore();
    // Pink privacy is closed eyes only. No covering hands or input arms.
  }

  private drawShoulderDog(
    ctx: CanvasRenderingContext2D, g: ReturnType<DaFeiYuRenderer['computeGeom']>, expression: BoyExpression,
  ): void {
    const image = this.ensureDogImage();
    if (!image.complete || !image.naturalWidth) return;
    const frame = dogLayout.frames[expression === 'happy' ? 'happy' :
      expression === 'blink' || expression === 'privacy' ? 'blink' : 'idle'];
    const w = g.characterDrawW * 0.24, h = w * frame.h / frame.w;
    // The first little paw rests on the outer shirt, below the cheek. The dog
    // shares the body's transform and never changes the arm roots or key targets.
    const anchor = this.imagePoint(dogLayout.bodyAnchor.x, dogLayout.bodyAnchor.y);
    const x = g.localLeft + anchor.x * g.drawW - w * dogLayout.pawAnchor.x;
    const y = g.localTop + anchor.y * g.drawH - h * dogLayout.pawAnchor.y;
    ctx.drawImage(image, frame.x, frame.y, frame.w, frame.h, x, y, w, h);
  }

  private drawBoyHeadphones(
    ctx: CanvasRenderingContext2D, g: ReturnType<DaFeiYuRenderer['computeGeom']>,
    amount: number, layer: 'back' | 'front', privacy = false,
  ): void {
    const value = Math.max(0, Math.min(1, amount));
    if (value < 0.015) return;
    if (layer === 'back') return;
    ctx.save();ctx.globalAlpha *= Math.min(1, value * 1.6);
    this.applyFaceSpace(ctx, g);
    this.drawWiredEarphones(ctx, privacy);
    ctx.restore();
  }

  private drawWiredEarphones(ctx: CanvasRenderingContext2D, privacy: boolean): void {
    ctx.lineCap = 'round';ctx.lineJoin = 'round';
    if (!privacy) {
      const cords = () => {
        ctx.beginPath();ctx.moveTo(112, 240);
        ctx.bezierCurveTo(114, 263, 127, 287, 145, 301);
        ctx.moveTo(288, 240);ctx.bezierCurveTo(286, 263, 273, 287, 255, 301);
      };
      // The two fine cords disappear under the collar independently, as in
      // concept B. No visible Y junction, chest loop or inline remote.
      const shadow=ctx.createLinearGradient(0,240,0,301);
      shadow.addColorStop(0,'rgba(102,117,139,.7)');shadow.addColorStop(.8,'rgba(102,117,139,.5)');shadow.addColorStop(1,'rgba(102,117,139,0)');
      cords();ctx.strokeStyle=shadow;ctx.lineWidth=2.6;ctx.stroke();
      const wire=ctx.createLinearGradient(0,240,0,301);
      wire.addColorStop(0,'#eef2f7');wire.addColorStop(.8,'#e1e7ee');wire.addColorStop(1,'rgba(225,231,238,0)');
      cords();ctx.strokeStyle=wire;ctx.lineWidth=1.6;ctx.stroke();
    }
    // Sit inside the ear canal, above the lobe, rather than dangling like earrings.
    for (const side of [-1, 1]) {
      ctx.save();ctx.translate(side < 0 ? 108 : 292, 228);ctx.rotate(-side * 0.28);
      const pearl = ctx.createLinearGradient(-4, -5, 4, 6);
      pearl.addColorStop(0, '#ffffff');pearl.addColorStop(1, '#cbd4df');
      ctx.fillStyle = pearl;ctx.strokeStyle = '#7a8798';ctx.lineWidth = 1;
      ctx.beginPath();ctx.ellipse(0, 0, 4.4, 5.4, 0, 0, Math.PI * 2);ctx.fill();ctx.stroke();
      ctx.strokeStyle = '#a9b4c2';ctx.lineWidth = 3.9;
      ctx.beginPath();ctx.moveTo(0, 3);ctx.lineTo(0, 11);ctx.stroke();
      ctx.strokeStyle = '#f6f8fb';ctx.lineWidth = 2.6;ctx.stroke();
      ctx.fillStyle = '#7d8997';ctx.beginPath();ctx.ellipse(0, -1, 0.8, 1.2, 0, 0, Math.PI * 2);ctx.fill();
      ctx.restore();
    }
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

    const sprites = this.ensureSprites();
    const base = this.ensureBaseImage();
    const frame = sprites[exprKey === 'angry' ? 'idle' : exprKey];
    if (!frame.image.complete || !frame.image.naturalWidth || !base.complete || !base.naturalWidth) return;
    if (layers.arms !== false && !layout.privacyMode && peekP < 0.35) this.renderArms(ctx, now, layout, 'back');
    ctx.save();
    if (peekP < 0.05 && this.skin !== 'pink-boy') {
      ctx.beginPath();
      ctx.rect(0, 0, layout.logicalW, layout.kbCenterY - layout.kbHeight * 0.36);
      ctx.clip();
    }
    ctx.translate(g.charCenterX, g.pivotY);
    ctx.rotate(this.bodyTilt);
    ctx.scale(g.scaleX, g.scaleY);
    this.drawBoyHeadphones(ctx, g, layout.headphoneAmount ?? 0, 'back');
    ctx.drawImage(base, g.localLeft, g.localTop, g.drawW, g.drawH);
    if (exprKey !== 'angry') this.drawExpressionOverlay(ctx, g, frame, exprKey);
    if (exprKey === 'idle' || exprKey === 'shy' || exprKey === 'angry') this.drawGaze(ctx, g, frame);
    if (exprKey === 'angry') this.drawAngryFace(ctx, g);
    this.drawBoyHeadphones(ctx, g, layout.headphoneAmount ?? 0, 'front', layout.privacyMode);
    if (layers.companion !== false) this.drawShoulderDog(ctx, g, exprKey);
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
    this.drawDailyCount(ctx, now, layout);
    if (this.pose.angry > 0.12) {
      const anchor = this.computeGeom(now, layout).spritePointToWorld(0.10, 0.21);
      drawAngerMark(ctx, anchor.x, anchor.y, this.pose.angry * (1 + Math.sin(now * 0.012) * 0.07), this.pose.angry * 1.1);
    }
    if (this.pose.sleep > 0.65) {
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
    const shL = this.skin === 'pink-boy' ? g.sourcePointToWorld(PINK_BOY.shoulders.left) : g.spritePointToWorld(SHOULDER_X.left, SHOULDER_Y);
    const shR = this.skin === 'pink-boy' ? g.sourcePointToWorld(PINK_BOY.shoulders.right) : g.spritePointToWorld(SHOULDER_X.right, SHOULDER_Y);
    const pink = this.skin === 'pink-boy' ? pinkBoyScene(layout.is108, layout.kbCenterX, layout.kbCenterY) : null;
    const idleLeft = pink?.point(PINK_BOY.idleHands.left);
    const idleRight = pink?.point(PINK_BOY.idleHands.right);

    const isHappy = this.isPettingPose(now, layout);
    const mouseMode =
      !isHappy &&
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
  private renderArms(
    ctx: CanvasRenderingContext2D,
    now: number,
    layout: DaFeiYuLayout,
    layer: 'back' | 'front',
  ): void {
    const sprites = this.ensureSprites();
    if (!sprites.idle.image.complete || !sprites.idle.image.naturalWidth) return;
    const g = this.computeGeom(now, layout);
    for (const side of ['left', 'right'] as const) {
      const left = side === 'left';
      const hand = left ? this.leftHand : this.rightHand;
      const shoulder = this.skin === 'pink-boy' ? g.sourcePointToWorld(PINK_BOY.shoulders[side])
        : g.spritePointToWorld(SHOULDER_X[side], SHOULDER_Y);
      if (layer === 'front') {
        this.renderFrontSleeve(ctx, shoulder.x, shoulder.y, hand.x, hand.y, side, hand.squash);
      } else {
        this.drawSleeveArm(ctx, shoulder.x, shoulder.y, hand.x, hand.y, side, hand.squash, false);
      }
    }
  }

  private renderFrontSleeve(
    ctx: CanvasRenderingContext2D, sx: number, sy: number, tx: number, ty: number,
    side: 'left' | 'right', squash: number,
  ): void {
    const x = Math.floor(Math.min(sx, tx) - 44), y = Math.floor(Math.min(sy, ty) - 44);
    const w = Math.ceil(Math.abs(tx - sx) + 88), h = Math.ceil(Math.abs(ty - sy) + 100);
    const layer = this.sleeveLayer ?? (this.sleeveLayer = document.createElement('canvas'));
    // Cache a small high-resolution surface; copy only the sleeve's bounding box.
    if (layer.width < w * 2) layer.width = Math.ceil(w * 2 / 128) * 128;
    if (layer.height < h * 2) layer.height = Math.ceil(h * 2 / 128) * 128;
    const paint = layer.getContext('2d');
    if (!paint) return;
    paint.setTransform(1, 0, 0, 1, 0, 0);paint.clearRect(0, 0, layer.width, layer.height);
    paint.setTransform(2, 0, 0, 2, -x * 2, -y * 2);
    this.drawSleeveArm(paint, sx, sy, tx, ty, side, squash, true);
    // The cap stays behind the original shirt; feather the overlap into its blue
    // cloth instead of cutting a visible straight or circular seam across it.
    paint.save();paint.globalCompositeOperation = 'destination-out';
    const inner = this.skin === 'pink-boy' ? PINK_BOY.sleeve.featherInner : 18;
    const outer = this.skin === 'pink-boy' ? PINK_BOY.sleeve.featherOuter : 34;
    const mask = paint.createRadialGradient(sx, sy, inner, sx, sy, outer);
    mask.addColorStop(0, 'rgba(0,0,0,1)');mask.addColorStop(1, 'rgba(0,0,0,0)');
    paint.fillStyle = mask;paint.beginPath();paint.arc(sx, sy, outer, 0, Math.PI * 2);paint.fill();
    paint.restore();
    ctx.drawImage(layer, 0, 0, w * 2, h * 2, x, y, w, h);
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
  ): void {
    const dx = targetX - sx, dy = targetY - sy;
    const length = Math.max(0.001, Math.hypot(dx, dy));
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
    const root = this.skin === 'pink-boy' ? PINK_BOY.sleeve.root : 16;
    const mid = this.skin === 'pink-boy' ? PINK_BOY.sleeve.mid : 18, cuff = 12;
    const gradient = ctx.createLinearGradient(sx + snx * root, sy + sny * root,
      wx - enx * cuff, wy - eny * cuff);
    gradient.addColorStop(0, this.skin === 'pink-boy' ? PINK_BOY.sleeve.colors[0] : '#bed0ed');
    gradient.addColorStop(0.5, this.skin === 'pink-boy' ? PINK_BOY.sleeve.colors[1] : '#a2b3d8');
    gradient.addColorStop(1, this.skin === 'pink-boy' ? PINK_BOY.sleeve.colors[2] : '#8fa4ce');
    ctx.save();
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.moveTo(sx + snx * root, sy + sny * root);
    ctx.bezierCurveTo(c1.x + snx * mid, c1.y + sny * mid,
      c2.x + enx * mid, c2.y + eny * mid, wx + enx * cuff, wy + eny * cuff);
    ctx.lineTo(wx - enx * cuff, wy - eny * cuff);
    ctx.bezierCurveTo(c2.x - enx * mid, c2.y - eny * mid,
      c1.x - snx * mid, c1.y - sny * mid, sx - snx * root, sy - sny * root);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();ctx.arc(sx, sy, root, 0, Math.PI * 2);ctx.fill();
    ctx.strokeStyle = this.skin === 'pink-boy' ? PINK_BOY.sleeve.outline : '#48516d';
    ctx.lineWidth = this.skin === 'pink-boy' ? PINK_BOY.sleeve.lineWidth : 1.5;ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx + snx * root, sy + sny * root);
    ctx.bezierCurveTo(c1.x + snx * mid, c1.y + sny * mid,
      c2.x + enx * mid, c2.y + eny * mid, wx + enx * cuff, wy + eny * cuff);
    ctx.moveTo(sx - snx * root, sy - sny * root);
    ctx.bezierCurveTo(c1.x - snx * mid, c1.y - sny * mid,
      c2.x - enx * mid, c2.y - eny * mid, wx - enx * cuff, wy - eny * cuff);
    ctx.stroke();
    // A softly curved cuff and short crease suggest fabric, without an elbow ring.
    ctx.strokeStyle = this.skin === 'pink-boy' ? 'rgba(138,86,105,.50)' : 'rgba(71, 87, 121, 0.50)';ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(wx + enx * (cuff - 1) - ux * 3, wy + eny * (cuff - 1) - uy * 3);
    ctx.quadraticCurveTo(wx - ux * 5, wy - uy * 5,
      wx - enx * (cuff - 1) - ux * 3, wy - eny * (cuff - 1) - uy * 3);
    ctx.stroke();
    if (withHand) this.drawRoundHand(ctx, targetX, targetY, squash);
    ctx.restore();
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
