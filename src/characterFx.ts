/** Original comic anger mark, shared by the cat and boy renderers. */
export function drawAngerMark(
  ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, alpha: number,
): void {
  ctx.save();ctx.translate(x, y);ctx.rotate(-0.14);ctx.scale(scale, scale);
  ctx.globalAlpha = Math.min(1, alpha);ctx.lineCap = 'round';
  const vein = (color: string, width: number) => {
    ctx.strokeStyle = color;ctx.lineWidth = width;
    const r = 5.2, off = 6.0;
    for (const [cx, cy, start] of [[-off, -off, 0.05], [off, -off, 0.55], [off, off, 1.05], [-off, off, 1.55]]) {
      ctx.beginPath();ctx.arc(cx, cy, r, start * Math.PI, (start + 0.4) * Math.PI);ctx.stroke();
    }
  };
  vein('#fbfaf3', 5.2);vein('#e2483d', 2.6);ctx.restore();
}
