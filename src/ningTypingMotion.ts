/** Local Ning comparison: a continuous palm path with an exact key endpoint.
 * Coordinates are the keyboard's logical plane, before its live bounce offset.
 * This does not change key mapping, shoulder registration or sleeve artwork. */
export interface NingTypingStroke {
  startedAt: number;
  duration: number;
  fromX: number;
  fromY: number;
  velocityX: number;
  velocityY: number;
  targetX: number;
  targetY: number;
  lift: number;
  carriedLift: number;
  initialBend: number;
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

// A monotone Hermite segment cannot fling the palm past its key, including
// when the next key reverses direction before the previous stroke has ended.
function tangent(velocity: number, distance: number, duration: number): number {
  const direction = Math.sign(distance);
  return direction * clamp(velocity * direction, 0, 3 * Math.abs(distance) / duration);
}

export function createNingTypingStroke(
  now: number, x: number, y: number, velocityX: number, velocityY: number,
  targetX: number, targetY: number, initialBend: number,
  liftMultiplier = 1,
  previousLift = 0,
): NingTypingStroke {
  const distance = Math.hypot(targetX - x, targetY - y);
  const liftScale = Number.isFinite(liftMultiplier) ? clamp(liftMultiplier, 1, 1.75) : 1;
  // A higher arc gets more time, keeping its vertical acceleration comparable
  // to the approved continuous version. Horizontal endpoints stay unchanged.
  const duration = clamp(85 + distance * 0.22, 85, 125) * Math.sqrt(liftScale);
  const desiredLift = clamp(12 + distance * 0.06, 12, 20) * liftScale;
  const carriedLift = liftScale > 1 ? clamp(previousLift, 0, 20 * liftScale) : 0;
  return {
    startedAt: now, duration, fromX: x, fromY: y, targetX, targetY,
    velocityX: tangent(velocityX, targetX - x, duration / 1000),
    velocityY: tangent(velocityY, targetY - y, duration / 1000),
    // The higher-lift trial shares its height budget with the unfinished arc.
    // Rapid new keys cannot keep adding another full lift to an already raised hand.
    lift: Math.max(0, desiredLift - carriedLift),
    carriedLift,
    initialBend: clamp(initialBend, 0, 0.24),
  };
}

export function sampleNingTypingStroke(stroke: NingTypingStroke, now: number) {
  const age = Math.max(0, now - stroke.startedAt);
  const t = clamp(age / stroke.duration, 0, 1);
  const seconds = stroke.duration / 1000;
  const t2 = t * t, t3 = t2 * t;
  const h0 = 2 * t3 - 3 * t2 + 1, h1 = t3 - 2 * t2 + t;
  const h2 = -2 * t3 + 3 * t2;
  const d0 = 6 * t2 - 6 * t, d1 = 3 * t2 - 4 * t + 1, d2 = -d0;
  // A single arc starts and ends at zero height and zero vertical speed.
  // New keys start at the current drawn palm, so there is no -44 -> 0 snap.
  const arc = 16 * t2 * (1 - t) ** 2;
  const arcDerivative = 32 * t * (1 - t) * (1 - 2 * t);
  const contact = age >= stroke.duration;
  const pressAge = Math.max(0, age - stroke.duration);
  return {
    x: contact ? stroke.targetX
      : h0 * stroke.fromX + h1 * seconds * stroke.velocityX + h2 * stroke.targetX,
    y: contact ? stroke.targetY
      : h0 * stroke.fromY + h1 * seconds * stroke.velocityY + h2 * stroke.targetY - stroke.lift * arc,
    velocityX: contact ? 0
      : (d0 * stroke.fromX + d1 * seconds * stroke.velocityX + d2 * stroke.targetX) / seconds,
    velocityY: contact ? 0
      : (d0 * stroke.fromY + d1 * seconds * stroke.velocityY + d2 * stroke.targetY - stroke.lift * arcDerivative) / seconds,
    liftOffset: contact ? 0 : stroke.carriedLift * h0 + stroke.lift * arc,
    // Modest elbow movement accompanies the same arc; it is not a second
    // large bend layered over an already raised wrist.
    elbowBend: stroke.initialBend * (1 - h2) + 0.18 * arc,
    press: contact ? Math.max(0, 1 - pressAge / 130) ** 2 : 0,
  };
}
