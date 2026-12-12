import bodyIdle from './assets/ning/body-idle.png';
import bodyBlink from './assets/ning/body-blink.png';
import bodyShy from './assets/ning/body-shy.png';
import bodyHappy from './assets/ning/body-happy.png';
import bodyAngry from './assets/ning/body-angry.png';
import bodyPrivacy from './assets/ning/body-privacy.png';
import headphones from './assets/ning/headphones.png';
import dogIdle from './assets/ning/dog-idle.png';
import dogBlink from './assets/ning/dog-blink.png';
import dogShy from './assets/ning/dog-shy.png';
import dogHappy from './assets/ning/dog-happy.png';
import dogAngry from './assets/ning/dog-angry.png';
import idleWithoutPupils from './assets/ning/body-idle-no-pupils.png';
import shyWithoutPupils from './assets/ning/body-shy-no-pupils.png';
import angryWithoutPupils from './assets/ning/body-angry-no-pupils.png';
import idleWhite from './assets/ning/eye-white-idle.png';
import idlePupils from './assets/ning/eye-pupils-idle.png';
import idleRim from './assets/ning/eye-rim-idle.png';
import angryWhite from './assets/ning/eye-white-angry.png';
import angryPupils from './assets/ning/eye-pupils-angry.png';
import angryRim from './assets/ning/eye-rim-angry.png';

export type NingExpression = 'idle' | 'blink' | 'shy' | 'happy' | 'angry' | 'privacy';
export function ningEyesAreOpen(expression: NingExpression): boolean {
  return expression === 'idle' || expression === 'shy' || expression === 'angry';
}
const sources: Record<NingExpression, readonly [string, string]> = {
  idle: [bodyIdle, dogIdle], blink: [bodyBlink, dogBlink],
  shy: [bodyShy, dogShy], happy: [bodyHappy, dogHappy], angry: [bodyAngry, dogAngry],
  privacy: [bodyPrivacy, dogBlink],
};
const eyeSources = { idleWithoutPupils, shyWithoutPupils, angryWithoutPupils,
  idleWhite, idlePupils, idleRim, angryWhite, angryPupils, angryRim };
export interface NingGaze { x: number; y: number; crossEye: number; curious: number }
type DogParts = { back: HTMLCanvasElement; front: HTMLCanvasElement };
const DOG_REGION = { x: 575, y: 585, w: 240, h: 270 } as const;

/** Original 1080 × 1456 source exports. Every layer retains its source position. */
export class NingArtwork {
  private frames = new Map<NingExpression, { body: HTMLImageElement; dog: HTMLImageElement }>();
  private eyes = new Map<keyof typeof eyeSources, HTMLImageElement>();
  private headphones: HTMLImageElement;
  private pupilCanvas: HTMLCanvasElement | null = null;
  private pawMask: HTMLCanvasElement | null = null;
  private dogParts = new Map<HTMLImageElement, DogParts>();

  constructor() {
    this.headphones = new Image();this.headphones.decoding = 'async';this.headphones.src = headphones;
    // Begin loading every expression together, so the first blink never blanks the character.
    for (const expression of Object.keys(sources) as NingExpression[]) this.getFrames(expression);
    for (const key of Object.keys(eyeSources) as (keyof typeof eyeSources)[]) {
      const image = new Image();image.decoding = 'async';image.src = eyeSources[key];this.eyes.set(key, image);
    }
  }

  public getFrames(expression: NingExpression) {
    let frame = this.frames.get(expression);
    if (!frame) {
      const [body, dog] = sources[expression].map(src => {
        const image = new Image();image.decoding = 'async';image.src = src;return image;
      });
      frame = { body, dog };this.frames.set(expression, frame);
    }
    return frame;
  }

  public async preload(): Promise<void> {
    await Promise.all([...(Object.keys(sources) as NingExpression[]).flatMap(expression => {
      const { body, dog } = this.getFrames(expression);return [body.decode(), dog.decode()];
    }), this.headphones.decode(), ...[...this.eyes.values()].map(image => image.decode())]);
    for (const expression of Object.keys(sources) as NingExpression[]) this.getDogParts(expression);
  }

  private readyFrames(expression: NingExpression) {
    const { body, dog } = this.getFrames(expression);
    return body.complete && body.naturalWidth && dog.complete && dog.naturalWidth
      ? { body, dog } : this.getFrames(expression === 'privacy' ? 'blink' : 'idle');
  }

  public drawBody(ctx: CanvasRenderingContext2D, expression: NingExpression,
    x: number, y: number, w: number, h: number, gaze: NingGaze): void {
    const { body } = this.readyFrames(expression);
    if (!body.complete || !body.naturalWidth) return;
    const open = ningEyesAreOpen(expression);
    if (!open || Math.hypot(gaze.x, gaze.y) < 0.08 && gaze.crossEye < 0.01 && gaze.curious < 0.01 ||
      [...this.eyes.values()].some(image => !image.complete || !image.naturalWidth)) {
      ctx.drawImage(body, x, y, w, h);return;
    }
    const angry = expression === 'angry';
    const base = this.eyes.get(angry ? 'angryWithoutPupils' : expression === 'shy' ? 'shyWithoutPupils' : 'idleWithoutPupils')!;
    const white = this.eyes.get(angry ? 'angryWhite' : 'idleWhite')!;
    const pupils = this.eyes.get(angry ? 'angryPupils' : 'idlePupils')!;
    const rim = this.eyes.get(angry ? 'angryRim' : 'idleRim')!;
    // A small cache covers just the eye region; source PNG canvases stay untouched.
    const canvas = this.pupilCanvas ?? (this.pupilCanvas = document.createElement('canvas'));
    if (canvas.width !== 380) { canvas.width = 380;canvas.height = 150; }
    const paint = canvas.getContext('2d');
    if (!paint) { ctx.drawImage(body, x, y, w, h);return; }
    paint.clearRect(0, 0, 380, 150);
    for (const [left, cx] of [[true, 383], [false, 593]] as const) {
      paint.save();paint.beginPath();paint.rect(left ? 0 : 190, 0, 190, 150);paint.clip();
      paint.translate(-300, -520);
      paint.translate(gaze.x * 2.04 * (1 - gaze.crossEye) + (left ? 20 : -20) * gaze.crossEye,
        gaze.y * 2.04 * (1 - gaze.crossEye));
      paint.translate(cx, 598);paint.scale(1 + gaze.curious * .06, 1 + gaze.curious * .06);paint.translate(-cx, -598);
      paint.drawImage(pupils, 0, 0);paint.restore();
    }
    paint.save();paint.globalCompositeOperation = 'destination-in';paint.drawImage(white, -300, -520);paint.restore();
    ctx.save();ctx.translate(x, y);ctx.scale(w / 1080, h / 1456);
    ctx.drawImage(base, 0, 0);ctx.drawImage(canvas, 300, 520);ctx.drawImage(rim, 0, 0);ctx.restore();
  }

  /** The supplied transparent layer shares the full body's original registration. */
  public drawHeadphones(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
    if (this.headphones.complete && this.headphones.naturalWidth) ctx.drawImage(this.headphones, x, y, w, h);
  }

  /** Reuse only the marked right hood lip, in the original body's coordinates.
   * The caller composites this onto existing sleeve pixels; no sleeve alpha or
   * source artwork is erased, and the lower zipper/chest is outside this path. */
  public drawRightHoodShoulder(ctx: CanvasRenderingContext2D, expression: NingExpression,
    x: number, y: number, w: number, h: number): void {
    const { body } = this.readyFrames(expression);
    if (!body.complete || !body.naturalWidth) return;
    ctx.save();ctx.translate(x, y);ctx.scale(w / 1080, h / 1456);
    ctx.beginPath();ctx.moveTo(566, 730);
    ctx.bezierCurveTo(606, 730, 664, 749, 680, 771);
    ctx.bezierCurveTo(686, 779, 686, 791, 681, 795);
    ctx.bezierCurveTo(674, 791, 669, 787, 661, 787);
    ctx.bezierCurveTo(641, 788, 615, 809, 606, 831);
    ctx.lineTo(592, 838);
    ctx.bezierCurveTo(594, 808, 594, 775, 581, 749);
    ctx.closePath();ctx.clip();ctx.drawImage(body, 0, 0);ctx.restore();
  }

  /** The left hood has its own original contour; do not mirror the right cap
   * or include the shirt collar, zipper, or the static sleeve underneath. */
  public drawLeftHoodShoulder(ctx: CanvasRenderingContext2D, expression: NingExpression,
    x: number, y: number, w: number, h: number, includeInnerEdge = false): void {
    const { body } = this.readyFrames(expression);
    if (!body.complete || !body.naturalWidth) return;
    ctx.save();ctx.translate(x, y);ctx.scale(w / 1080, h / 1456);
    ctx.beginPath();ctx.moveTo(400, 731);
    ctx.bezierCurveTo(366, 731, 315, 744, 298, 765);
    ctx.bezierCurveTo(290, 774, 287, 784, 294, 790);
    ctx.bezierCurveTo(306, 788, 319, 782, 330, 784);
    ctx.bezierCurveTo(348, 787, 357, 809, 361, 832);
    if (includeInnerEdge) {
      // Continue only along the marked pink hood lining. The shirt, zipper,
      // original sleeve artwork and lower torso remain outside the foreground.
      ctx.bezierCurveTo(365, 855, 367, 892, 370, 921);
      ctx.lineTo(386, 925);
      ctx.bezierCurveTo(385, 867, 387, 776, 400, 731);
    } else {
      ctx.lineTo(377, 839);
      ctx.bezierCurveTo(377, 805, 382, 759, 400, 731);
    }
    ctx.closePath();ctx.clip();ctx.drawImage(body, 0, 0);ctx.restore();
  }

  public drawDog(ctx: CanvasRenderingContext2D, expression: NingExpression,
    x: number, y: number, w: number, h: number): void {
    const { dog } = this.readyFrames(expression);
    if (dog.complete && dog.naturalWidth) ctx.drawImage(dog, x, y, w, h);
  }

  /** Partition the original dog only in small render caches. The source PNG
   * and its 1080 × 1456 registration are never edited or rescaled. */
  private getDogParts(expression: NingExpression): DogParts | null {
    const { dog } = this.readyFrames(expression);
    if (!dog.complete || !dog.naturalWidth) return null;
    const cached = this.dogParts.get(dog);
    if (cached) return cached;
    if (!this.pawMask) {
      const mask = document.createElement('canvas');mask.width = DOG_REGION.w;mask.height = DOG_REGION.h;
      const paint = mask.getContext('2d');if (!paint) return null;
      paint.translate(-DOG_REGION.x, -DOG_REGION.y);paint.beginPath();
      paint.moveTo(620, 743);
      paint.bezierCurveTo(602, 745, 580, 760, 582, 775);
      paint.bezierCurveTo(585, 788, 614, 810, 631, 798);
      paint.bezierCurveTo(639, 791, 642, 782, 646, 778);
      paint.bezierCurveTo(636, 764, 625, 753, 620, 743);paint.closePath();
      paint.moveTo(649, 779);
      paint.bezierCurveTo(665, 785, 686, 786, 703, 785);
      paint.bezierCurveTo(708, 811, 701, 839, 685, 846);
      paint.bezierCurveTo(669, 850, 646, 831, 644, 814);
      paint.bezierCurveTo(642, 800, 645, 787, 649, 779);paint.closePath();
      paint.fillStyle = '#fff';paint.fill();
      // Complementary binary masks avoid an alpha seam or doubled texture
      // where the body and paws meet, including translucent source pixels.
      const pixels = paint.getImageData(0, 0, DOG_REGION.w, DOG_REGION.h);
      for (let i=3;i<pixels.data.length;i+=4) pixels.data[i] = pixels.data[i] >= 128 ? 255 : 0;
      paint.setTransform(1, 0, 0, 1, 0, 0);paint.putImageData(pixels, 0, 0);this.pawMask = mask;
    }
    const make = (operation: GlobalCompositeOperation): HTMLCanvasElement | null => {
      const canvas = document.createElement('canvas');canvas.width = DOG_REGION.w;canvas.height = DOG_REGION.h;
      const paint = canvas.getContext('2d');if (!paint) return null;
      paint.drawImage(dog, -DOG_REGION.x, -DOG_REGION.y);
      paint.globalCompositeOperation = operation;paint.drawImage(this.pawMask!, 0, 0);return canvas;
    };
    const back = make('destination-out'), front = make('destination-in');
    if (!back || !front) return null;
    const parts = { back, front };this.dogParts.set(dog, parts);return parts;
  }

  public drawDogPart(ctx: CanvasRenderingContext2D, expression: NingExpression,
    x: number, y: number, w: number, h: number, layer: keyof DogParts): void {
    const parts = this.getDogParts(expression);
    if (!parts) { if (layer === 'back') this.drawDog(ctx, expression, x, y, w, h);return; }
    ctx.save();ctx.translate(x, y);ctx.scale(w / 1080, h / 1456);
    ctx.drawImage(parts[layer], DOG_REGION.x, DOG_REGION.y);ctx.restore();
  }

  public release(): void {
    this.headphones.src = '';
    for (const { body, dog } of this.frames.values()) { body.src = '';dog.src = ''; }
    this.frames.clear();
    for (const { back, front } of this.dogParts.values()) {
      back.width = back.height = front.width = front.height = 0;
    }
    this.dogParts.clear();
    if (this.pawMask) { this.pawMask.width = this.pawMask.height = 0;this.pawMask = null; }
    for (const image of this.eyes.values()) image.src = '';this.eyes.clear();
    if (this.pupilCanvas) { this.pupilCanvas.width = 0;this.pupilCanvas.height = 0;this.pupilCanvas = null; }
  }
}
