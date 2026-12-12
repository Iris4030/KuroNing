import morning from './assets/sunflower/morning.png';
import daytime from './assets/sunflower/daytime.png';
import noon from './assets/sunflower/noon.png';
import afternoon from './assets/sunflower/afternoon.png';
import lateEvening from './assets/sunflower/late-evening.png';
import night from './assets/sunflower/night.png';
import type { BoyClockAnchor } from './boyClockLayout';
import { SUNFLOWER_CLOCK_HEIGHT_RATIO } from './boyAccessoryLayout';
import { spaceForWaterBesideSunflower } from './waterReminderLayout';

// The supplied PNGs stay intact, including their 1080 × 1080 transparent canvas.
// Visible alpha bounds normalize the differently sized day/night drawings only
// at display time, keeping their pots on the same baseline.
export const SUNFLOWER_PHASES = [
  { id: 'night', label: '夜间 · 00:00–05:00', start: 0, end: 5, src: night, bounds: [391, 330, 737, 962] },
  { id: 'morning', label: '清晨 · 05:00–10:00', start: 5, end: 10, src: morning, bounds: [414, 392, 651, 779] },
  { id: 'daytime', label: '上午 · 10:00–12:00', start: 10, end: 12, src: daytime, bounds: [431, 392, 638, 779] },
  { id: 'noon', label: '中午 · 12:00–14:00', start: 12, end: 14, src: noon, bounds: [431, 392, 638, 779] },
  { id: 'afternoon', label: '午后 · 14:00–22:00', start: 14, end: 22, src: afternoon, bounds: [431, 392, 653, 779] },
  { id: 'late-evening', label: '晚间 · 22:00–24:00', start: 22, end: 24, src: lateEvening, bounds: [430, 392, 638, 779] },
] as const;

export type SunflowerPhase = typeof SUNFLOWER_PHASES[number];
export type SunflowerPhaseId = SunflowerPhase['id'];

export function sunflowerAt(date: Date): SunflowerPhase {
  const hour = date.getHours(); // Local system time, never UTC or countdown time.
  return SUNFLOWER_PHASES.find(phase => hour >= phase.start && hour < phase.end) ?? SUNFLOWER_PHASES[0];
}

export function nextSunflowerUpdate(date: Date): number {
  const next = new Date(date);
  next.setHours(sunflowerAt(date).end, 0, 0, 0);
  // A cheap minute check also notices manual clock/time-zone changes without
  // adding canvas frames. Sleeping/hidden documents cancel this timeout.
  return Math.max(1000, Math.min(60_000, next.getTime() - date.getTime()));
}

type Bounds = { left: number; top: number; right: number; bottom: number };
export interface SunflowerPlacement {
  x: number; y: number; right: number; bottom: number; width: number; height: number; slot: string;
}

/**
 * Anchor the flower to stable keyboard/timer geometry. Moving head, dog and arm
 * bounds are deliberately excluded: scoring those every frame made the flower
 * switch sides while the character animated.
 */
export function positionSunflower(clock: Bounds, viewport: Bounds, anchor: BoyClockAnchor,
  aspect: number, previousSlot?: string): SunflowerPlacement {
  const height=anchor.size*SUNFLOWER_CLOCK_HEIGHT_RATIO,width=height*aspect,gap=Math.max(5,6*anchor.scale);
  // In a side peek the keyboard is hidden and the clock follows the peeking
  // character. Keep the flower in that visible widget cluster instead of
  // pinning it to the now-hidden keyboard's stale screen position.
  const keyboard=anchor.peek === 'none' ? anchor.keyboardBounds : undefined;
  const raw: Array<{slot:string;x:number;y:number}> = keyboard ? [
    // Preferred red-box area: immediately above the keyboard's right corner.
    {slot:'keyboard-upper-right',x:keyboard.right-width,y:keyboard.top-height-gap},
    {slot:'keyboard-upper-left',x:keyboard.left,y:keyboard.top-height-gap},
    {slot:'keyboard-right',x:keyboard.right+gap,y:keyboard.top},
    {slot:'keyboard-left',x:keyboard.left-width-gap,y:keyboard.top},
    {slot:'keyboard-lower-right',x:keyboard.right-width,y:keyboard.bottom+gap},
    {slot:'clock-left',x:clock.left-width-gap,y:clock.top},
  ] : [
    {slot:'clock-upper-left',x:clock.left-width-gap,y:clock.top-height-gap},
    {slot:'clock-upper-right',x:clock.right+gap,y:clock.top-height-gap},
    {slot:'clock-left',x:clock.left-width-gap,y:clock.top},
    {slot:'clock-right',x:clock.right+gap,y:clock.top},
  ];
  const waterSpace = keyboard ? spaceForWaterBesideSunflower(anchor.scale) : { right: 0, aboveBottom: 0 };
  const fit=(p:{slot:string;x:number;y:number})=>({
    ...p,x:Math.max(viewport.left,Math.min(viewport.right-width-waterSpace.right,p.x)),
    y:Math.max(viewport.top+Math.max(0,waterSpace.aboveBottom-height),Math.min(viewport.bottom-height-gap,p.y)),
  });
  const candidates=raw.map(fit);
  // Include the stable character bounds supplied by the stage so the pot does
  // not cover the face, dog, torso or mouse in dense layouts. The keyboard is
  // included explicitly even when the caller omits it from `obstacles`.
  const obstacles=[clock,...(keyboard ? [keyboard] : [])];
  const overlap=(p:{x:number;y:number})=>obstacles.reduce((sum,b)=>sum+
    Math.max(0,Math.min(p.x+width,b.right)-Math.max(p.x,b.left))*
    Math.max(0,Math.min(p.y+height,b.bottom)-Math.max(p.y,b.top)),0);
  const best=candidates.reduce((current,candidate)=>overlap(candidate)<overlap(current)?candidate:current);
  // Keep the previous slot through small coordinate changes; switch only if
  // its placement has become materially worse (for example after a layout swap).
  const previous=candidates.find(candidate=>candidate.slot===previousSlot);
  const bestOverlap=overlap(best);
  const selected=previous && (bestOverlap===0 ? overlap(previous)===0 :
    overlap(previous)<=bestOverlap+width*height*.08) ? previous : best;
  return {...selected,width,height,right:selected.x+width,bottom:selected.y+height};
}
