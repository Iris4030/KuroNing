import { PINK_BOY } from './pinkBoyGeometry';

export interface BodyOutlinePoint { x: number; y: number }

/** Trace the existing shirt's alpha silhouette. The PNG is read once and never
 * edited; dropping its fill leaves the whole torso interior transparent. */
export function traceBoyBodyOutline(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  firstRow: number,
  centerX: number,
): BodyOutlinePoint[] {
  const left: BodyOutlinePoint[] = [], right: BodyOutlinePoint[] = [];
  for (let y = Math.max(0, Math.round(firstRow)); y < height; y += 2) {
    let l = width, r = -1;
    // Ignore stray edge pixels; keep only the substantial connected shirt row.
    let runStart = -1, bestStart = -1, bestEnd = -1, bestDistance = Infinity;
    for (let x = 0; x <= width; x++) {
      const opaque = x < width && pixels[(y * width + x) * 4 + 3] >= 160;
      if (opaque && runStart < 0) runStart = x;
      if (!opaque && runStart >= 0) {
        if (x - runStart >= 24) {
          const distance = Math.max(runStart - centerX, centerX - (x - 1), 0);
          if (distance < bestDistance) { bestDistance = distance;bestStart = runStart;bestEnd = x - 1; }
        }
        runStart = -1;
      }
    }
    l = bestStart;r = bestEnd;
    if (l < 0 || r < l) { if (left.length) break;continue; }
    left.push({ x: l, y });right.push({ x: r, y });
  }
  return left.concat(right.reverse());
}

export function strokeBoyBodyOutline(ctx: CanvasRenderingContext2D, points: readonly BodyOutlinePoint[]): void {
  if (points.length < 3) return;
  ctx.save();ctx.strokeStyle = '#bd8495';ctx.lineWidth = 4;ctx.lineJoin = 'round';
  ctx.beginPath();ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();ctx.stroke();ctx.restore();
}

/** Stroke-only facial details: the desktop remains visible through the head. */
export function strokeBoyOutlineFace(ctx: CanvasRenderingContext2D, expression: string,
  crossEye: number, gazeX: number, gazeY: number): void {
  const m = PINK_BOY.landmarks;
  ctx.save();ctx.translate(m.x, m.y);ctx.scale(m.width / 400, m.height / 512);
  ctx.strokeStyle = '#bd8495';ctx.lineWidth = 1.8;ctx.lineCap = 'round';ctx.lineJoin = 'round';
  const curve = (x: number, y: number, cx: number, cy: number, ex: number, ey: number) => {
    ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(cx,cy,ex,ey);ctx.stroke();
  };
  // A few fringe lines retain the boy's hairstyle without painting its fill.
  ctx.beginPath();ctx.moveTo(116,164);ctx.bezierCurveTo(135,138,153,123,181,101);
  ctx.bezierCurveTo(171,138,177,164,197,181);
  ctx.moveTo(198,100);ctx.bezierCurveTo(200,132,226,151,246,167);
  ctx.moveTo(219,103);ctx.bezierCurveTo(238,120,267,128,275,158);ctx.stroke();
  const closed = expression === 'blink' || expression === 'privacy' || expression === 'happy';
  for (const right of [false,true]) {
    const x=right?239:156;
    if (closed) curve(x-19,207,x,expression==='happy'?184:218,x+19,207);
    else {
      ctx.beginPath();ctx.ellipse(x,207,21,26,0,0,Math.PI*2);ctx.stroke();
      const shift=gazeX+(right?-1:1)*crossEye*9;
      ctx.beginPath();ctx.ellipse(x+shift,207+gazeY,7,11,0,0,Math.PI*2);ctx.stroke();
    }
    if(expression==='angry') curve(x-19,right?183:174,x,181,x+19,right?174:183);
    else curve(x-18,174,x,169,x+18,175);
  }
  curve(198,233,196,237,200,238);
  if(expression==='angry') {
    ctx.beginPath();ctx.moveTo(183,271);ctx.lineTo(190,268);ctx.lineTo(197,271);
    ctx.lineTo(204,268);ctx.lineTo(211,271);ctx.stroke();
  } else if(expression==='happy') {
    ctx.beginPath();ctx.moveTo(178,257);ctx.quadraticCurveTo(198,251,219,257);
    ctx.bezierCurveTo(215,287,184,287,178,257);ctx.stroke();
  } else curve(184,262,198,275,213,261);
  if(expression==='shy') for(const x of [135,258]) for(let i=0;i<3;i++) {
    ctx.beginPath();ctx.moveTo(x+i*5,236);ctx.lineTo(x-3+i*5,243);ctx.stroke();
  }
  ctx.restore();
}
