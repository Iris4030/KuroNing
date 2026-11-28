import atlasUrl from './assets/clean-boy-b/atlas.png';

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
// Measured inside the opaque shirt, including enough coverage for the sleeve cap.
const SHOULDER_X = { left: 0.33, right: 0.67 } as const;
const SHOULDER_Y = 0.65;

export interface DaFeiYuLayout {
  logicalW: number;
  kbCenterX: number;
  kbCenterY: number;
  kbWidth: number;
  kbHeight: number;
  kbTiltRad: number;
  mouseBtnX: number;
  mouseBtnY: number;
  cursor: { x: number; y: number } | null;
  mouseNX: number;
  mouseLeft: boolean;
  mouseRight: boolean;
  mouseActiveAt: number;
  mouseClickAt: number;
  petEnergy: number;
  privacyMode: boolean;
  privacyTypingAt: number;
  is108: boolean;
  peekAmount?: number;
  keyboardOffsetY: number;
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
  private sprites: Record<SpriteName, SpriteFrame> | null = null;
  private sleeveLayer: HTMLCanvasElement | null = null;
  private lastKeyAt = -10000;
  private keyTimes: number[] = [];
  private typingHeat = 0;
  private moodTier: 0 | 1 | 2 = 0;
  private moodChangedAt = -10000;
  private nextBlinkAt = performance.now() + 3600 + Math.random() * 2600;
  private blinkUntil = 0;

  private bodyShiftX = 0;
  private bodyShiftVel = 0;
  private bodyShiftTarget = 0;
  private bodyTilt = 0;
  private bodyTiltVel = 0;
  private bodyTiltTarget = 0;
  private bodyDiveY = 0;
  private bodyBob = 0;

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

  public releaseSprites(): void {
    if (this.sprites) this.sprites.idle.image.src = '';
    this.sprites = null;
    if (this.sleeveLayer) {
      this.sleeveLayer.width = 0;
      this.sleeveLayer.height = 0;
      this.sleeveLayer = null;
    }
    this.resetHands();
  }

  public resetHands(): void {
    for (const hand of [this.leftHand, this.rightHand]) {
      hand.heldVks.clear();
      hand.lastAt = -10000;
      hand.squash = 0;
    }
    this.lastKeyAt = -10000;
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
    // The mouse occupies the screen-left hand; keep any held keyboard keys on the other hand.
    for (const [vk, pt] of this.leftHand.heldVks) {
      this.rightHand.heldVks.set(vk, pt);
      this.rightHand.tx = pt.x;
      this.rightHand.ty = pt.y;
      this.rightHand.lastAt = performance.now();
    }
    this.leftHand.heldVks.clear();
    this.leftHand.lastAt = -10000;
  }

  public onMouseAction(): void {
    this.bodyBob = Math.min(0.65, this.bodyBob + 0.12);
  }

  public previewKey(pt: { x: number; y: number }, layout: DaFeiYuLayout): void {
    this.animateKey(pt, layout);
  }

  public onKeyDown(
    vk: number,
    pt: { x: number; y: number },
    layout: DaFeiYuLayout,
    repeat: boolean,
  ): void {
    if (repeat) return;
    this.animateKey(pt, layout, vk);
  }

  private animateKey(pt: { x: number; y: number }, layout: DaFeiYuLayout, vk?: number): void {
    if (layout.privacyMode) return;
    const now = performance.now();
    this.lastKeyAt = now;
    this.keyTimes.push(now);
    this.bodyBob = Math.min(1.1, this.bodyBob + 0.48);
    const normX = Math.max(-1, Math.min(1, (pt.x - layout.kbCenterX) / (layout.kbWidth * 0.46)));
    const mouseBusy = layout.mouseLeft || layout.mouseRight || now - layout.mouseActiveAt < 900;
    if (!mouseBusy) {
      this.bodyTiltTarget = normX * 0.045;
      this.bodyShiftTarget = normX * (layout.is108 ? 34 : 20);
    }
    // pt is already projected for the keyboard orientation. Never mirror or clamp it again.
    const hand = !mouseBusy && pt.x < layout.kbCenterX ? this.leftHand : this.rightHand;
    hand.tx = pt.x;
    hand.ty = pt.y;
    hand.lastAt = now;
    hand.squash = 1;
    if (vk !== undefined) hand.heldVks.set(vk, { ...pt });
  }

  public onKeyUp(vk: number): void {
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
      kind: Math.random() > 0.45 ? 'heart' : 'note',
    });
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
      !isHappy &&
      (layout.mouseLeft || layout.mouseRight || now - layout.mouseActiveAt < 900);
    if (mouseMode && this.leftHand.heldVks.size) this.resetLeftHandForMouse();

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
    if (isHappy && Math.random() < 0.06) {
      this.spawnParticles(charX + this.bodyShiftX, 120);
    } else if (!layout.privacyMode && this.moodTier === 2 && Math.random() < 0.025) {
      this.spawnParticles(charX + this.bodyShiftX, 124);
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
    } else if (mouseMode) {
      // A human torso only leans slightly toward the mouse. The old whale lean
      // dragged the right shoulder far away from the keyboard on the 108-key layout.
      const baseShift = layout.is108 ? -44 : -24;
      const keyboardBusy = this.rightHand.heldVks.size > 0 || now - this.rightHand.lastAt < 380;
      const balancedShift = keyboardBusy ? (layout.mouseBtnX + this.rightHand.tx) * 0.5 - charX : baseShift;
      this.bodyShiftTarget = Math.max(baseShift, balancedShift) + (layout.mouseNX - 0.5) * 8;
      this.bodyTiltTarget = -0.10;
      this.bodyDiveY += (8 - this.bodyDiveY) * (1 - Math.exp(-10 * dt));
    } else if (!isTyping) {
      this.bodyShiftTarget = 0;
      this.bodyTiltTarget = 0;
      this.bodyDiveY *= Math.exp(-9 * dt);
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

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.life -= 0.022 * (dt * 60);
      if (p.life <= 0) this.particles.splice(i, 1);
    }
  }

  private computeGeom(now: number, layout: DaFeiYuLayout) {
    const charX = layout.is108 ? layout.kbCenterX : 218;
    const baseCharY = layout.is108 ? 378 : 375;
    const breath = Math.sin(now * 0.0034) * 2.2 + this.bodyBob * 3.8 + this.bodyDiveY;
    const charCenterX = charX + this.bodyShiftX;
    const charBaseY = baseCharY + breath;
    const drawW = layout.is108 ? 280 : 267;
    const drawH = drawW * (512 / 400);
    const pivotOff = 48;
    const pivotY = charBaseY - pivotOff;

    const spritePointToWorld = (normX: number, normY: number) => {
      // Match the exact scale used to draw the body, including its typing squash.
      const lx = (normX - 0.5) * drawW * (1 + this.bodyBob * 0.022);
      const ly = (normY * drawH - drawH + pivotOff) * (1 - this.bodyBob * 0.018);
      const c = Math.cos(this.bodyTilt);
      const s = Math.sin(this.bodyTilt);
      return {
        x: charCenterX + lx * c - ly * s,
        y: pivotY + lx * s + ly * c,
      };
    };

    return {
      charCenterX,
      charBaseY,
      drawW,
      drawH,
      pivotOff,
      pivotY,
      spritePointToWorld,
    };
  }

  /** Body is behind the keyboard; the original eyes and expression pixels stay untouched. */
  public renderBody(
    ctx: CanvasRenderingContext2D,
    now: number,
    layout: DaFeiYuLayout,
    peekAmount = 0,
  ): void {
    const g = this.computeGeom(now, layout);
    const isHappy = !layout.privacyMode && layout.petEnergy > 0.25;
    const isBlinking = now < this.blinkUntil;
    const peekP = Math.max(0, Math.min(1, peekAmount));

    let exprKey: 'idle' | 'blink' | 'shy' | 'happy' | 'privacy' = 'idle';
    if (layout.privacyMode) exprKey = 'privacy';
    else if (isHappy || this.moodTier === 2) exprKey = 'happy';
    else if (this.moodTier === 1) exprKey = 'shy';
    else if (isBlinking) exprKey = 'blink';

    const sprites = this.ensureSprites();
    const frame = sprites[exprKey];
    if (!frame.image.complete || !frame.image.naturalWidth) return;
    if (!layout.privacyMode && peekP < 0.35) this.renderArms(ctx, now, layout, 'back');
    ctx.save();
    if (peekP < 0.05) {
      ctx.beginPath();
      ctx.rect(0, 0, layout.logicalW, layout.kbCenterY - layout.kbHeight * 0.36);
      ctx.clip();
    }
    ctx.translate(g.charCenterX, g.pivotY);
    ctx.rotate(this.bodyTilt);
    ctx.scale(1 + this.bodyBob * 0.022, 1 - this.bodyBob * 0.018);
    const draw = (sprite: SpriteFrame) => ctx.drawImage(sprite.image,
      sprite.x, sprite.y, sprite.w, sprite.h,
      -g.drawW * 0.5, -g.drawH + g.pivotOff, g.drawW, g.drawH);
    // Lock the torso and shoulder pixels across all four facial expressions.
    // Privacy is a complete, dedicated hands-over-eyes frame.
    if (exprKey === 'privacy') draw(frame);
    else {
      draw(sprites.idle);
      if (exprKey !== 'idle') {
        ctx.beginPath();
        ctx.rect(-g.drawW * 0.5, -g.drawH + g.pivotOff, g.drawW, g.drawH * 0.57);
        ctx.clip();
        draw(frame);
      }
    }
    ctx.restore();
  }

  public renderForeground(
    ctx: CanvasRenderingContext2D,
    dt: number,
    now: number,
    layout: DaFeiYuLayout,
  ): void {
    // The dedicated privacy frame already includes both hands covering the eyes.
    if (layout.privacyMode) return;

    this.renderArms(ctx, now, layout, 'front');

    // Musical notes & hearts
    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.font = '14px sans-serif';
      ctx.fillText(p.kind === 'heart' ? '💙' : '🎵', p.x, p.y);
      ctx.restore();
    }
  }

  private updateHands(dt: number, now: number, layout: DaFeiYuLayout): void {
    if (layout.privacyMode) return;
    const g = this.computeGeom(now, layout);
    const shL = g.spritePointToWorld(SHOULDER_X.left, SHOULDER_Y);
    const shR = g.spritePointToWorld(SHOULDER_X.right, SHOULDER_Y);

    const isHappy = layout.petEnergy > 0.25;
    const mouseMode =
      !isHappy &&
      (layout.mouseLeft || layout.mouseRight || now - layout.mouseActiveAt < 900);

    const leftTyping =
      !mouseMode &&
      (now - this.leftHand.lastAt < 380 || this.leftHand.heldVks.size > 0);
    const rightTyping =
      now - this.rightHand.lastAt < 380 || this.rightHand.heldVks.size > 0;

    let lTargetX: number;
    let lTargetY: number;
    let rTargetX: number;
    let rTargetY: number;
    if (isHappy) {
      const cheer = Math.sin(now * 0.016) * 5.0;
      lTargetX = shL.x + 18;
      lTargetY = shL.y + 66 + cheer;
      rTargetX = shR.x - 18;
      rTargetY = shR.y + 66 - cheer;
    } else {
      if (mouseMode) {
        const pressOff = layout.mouseLeft || layout.mouseRight ? 2.5 : 0;
        lTargetX = layout.mouseBtnX;
        lTargetY = layout.mouseBtnY + pressOff;
      } else if (leftTyping) {
        lTargetX = this.leftHand.tx;
        lTargetY = this.leftHand.ty + layout.keyboardOffsetY;
      } else {
        lTargetX = shL.x + 23;
        lTargetY = shL.y + 80;
      }
      if (rightTyping) {
        rTargetX = this.rightHand.tx;
        rTargetY = this.rightHand.ty + layout.keyboardOffsetY;
      } else {
        rTargetX = shR.x - 23;
        rTargetY = shR.y + 80;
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
      const shoulder = g.spritePointToWorld(SHOULDER_X[side], SHOULDER_Y);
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
    const mask = paint.createRadialGradient(sx, sy, 18, sx, sy, 34);
    mask.addColorStop(0, 'rgba(0,0,0,1)');mask.addColorStop(1, 'rgba(0,0,0,0)');
    paint.fillStyle = mask;paint.beginPath();paint.arc(sx, sy, 34, 0, Math.PI * 2);paint.fill();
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
    const c1 = { x: sx + dx * 0.12 + sign * Math.min(12, length * 0.08),
      y: sy + Math.max(17, dy * 0.38) };
    const c2 = { x: wx - dx * 0.12 + sign * Math.min(7, length * 0.04),
      y: wy - Math.max(8, dy * 0.16) };
    const startLen = Math.max(0.001, Math.hypot(c1.x - sx, c1.y - sy));
    const endLen = Math.max(0.001, Math.hypot(wx - c2.x, wy - c2.y));
    const snx = -(c1.y - sy) / startLen, sny = (c1.x - sx) / startLen;
    const enx = -(wy - c2.y) / endLen, eny = (wx - c2.x) / endLen;
    const root = 16, mid = 18, cuff = 12;
    const gradient = ctx.createLinearGradient(sx + snx * root, sy + sny * root,
      wx - enx * cuff, wy - eny * cuff);
    gradient.addColorStop(0, '#bed0ed');
    gradient.addColorStop(0.5, '#a2b3d8');
    gradient.addColorStop(1, '#8fa4ce');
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
    ctx.strokeStyle = '#48516d';ctx.lineWidth = 1.5;ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx + snx * root, sy + sny * root);
    ctx.bezierCurveTo(c1.x + snx * mid, c1.y + sny * mid,
      c2.x + enx * mid, c2.y + eny * mid, wx + enx * cuff, wy + eny * cuff);
    ctx.moveTo(sx - snx * root, sy - sny * root);
    ctx.bezierCurveTo(c1.x - snx * mid, c1.y - sny * mid,
      c2.x - enx * mid, c2.y - eny * mid, wx - enx * cuff, wy - eny * cuff);
    ctx.stroke();
    // A softly curved cuff and short crease suggest fabric, without an elbow ring.
    ctx.strokeStyle = 'rgba(71, 87, 121, 0.50)';ctx.lineWidth = 1;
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
