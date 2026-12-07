interface Bounds { left: number; top: number; right: number; bottom: number }
export interface BoyClockAnchor {
  x: number; y: number; size: number; scale: number;
  peek: 'none' | 'left' | 'right';
  keyboardBounds?: Bounds;
  obstacles?: ReadonlyArray<Bounds>;
  mouse?: Bounds;
}

/** All coordinates are client pixels, after the same viewport/peek transform
 * used to paint the character. The DOM clock itself remains upright. */
export function positionBoyClock(viewport: Bounds, keyboard: Bounds, head: Bounds,
  scale: number, amount: number, edge: 'left' | 'right', companion?: Bounds): BoyClockAnchor {
  const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
  const gap = scale * 7, pad = 5;
  // The face follows the same client-pixel scale as the character, including
  // side peeks. A fixed minimum here made the clock loom over small characters.
  const size = 46 * scale;
  const fitX = (x: number) => clamp(x, viewport.left + pad, viewport.right - size - pad);
  const fitY = (y: number) => clamp(y, viewport.top + pad, viewport.bottom - size - pad);
  const normalX = fitX(keyboard.right + gap);
  const normalY = normalX >= keyboard.right ? (keyboard.top + keyboard.bottom - size) / 2
    : keyboard.top - size - gap;
  let x = normalX, y = normalY;
  const progress = clamp((amount - 0.04) / 0.72, 0, 1);
  const blend = progress * progress * (3 - 2 * progress);
  if (blend > 0) {
    const below = head.bottom + gap, above = head.top - size - gap;
    const peekX = edge === 'left' ? viewport.left + pad : viewport.right - size - pad;
    const peekY = below + size <= viewport.bottom - pad ? below : above;
    x += (peekX - x) * blend;y += (peekY - y) * blend;
  }
  x = fitX(x);y = fitY(y);
  // During the animated tuck, interpolation must not take the clock across the face.
  const overlapsHead = () => x < head.right + gap && x + size > head.left - gap &&
    y < head.bottom + gap && y + size > head.top - gap;
  if (overlapsHead()) {
    if (head.bottom + gap + size <= viewport.bottom - pad) y = head.bottom + gap;
    else if (head.top - gap - size >= viewport.top + pad) y = head.top - gap - size;
    else x = fitX(edge === 'left' ? head.right + gap : head.left - size - gap);
  }
  if (progress > 0 && companion && x < companion.right + gap && x + size > companion.left - gap &&
    y < companion.bottom + gap && y + size > companion.top - gap) {
    y = fitY(Math.max(head.bottom, companion.bottom) + gap);
  }
  // At the smallest desktop scales there may be less room beside the keyboard
  // than the clock needs. Keep it above the keys instead of covering them.
  if (progress === 0 && x < keyboard.right && x + size > keyboard.left &&
    y < keyboard.bottom && y + size > keyboard.top) {
    y = fitY(Math.min(keyboard.top, head.top) - size - gap);
  }
  return { x, y, size, scale, peek: progress > 0 ? edge : 'none' };
}
