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
  aspect: number, _previousSlot?: string): SunflowerPlacement {
  const scale=anchor.scale, height=anchor.size*SUNFLOWER_CLOCK_HEIGHT_RATIO;
  const width=height*aspect, pad=8*scale;
  const keyboard=anchor.keyboardBounds, body=anchor.obstacles?.[2];
  const waterSpace=spaceForWaterBesideSunflower(scale);
  const clamp=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,value));
  const preferredY=keyboard?keyboard.top-height+16*scale:clock.top-height-6*scale;
  const y=clamp(preferredY,viewport.top+pad+Math.max(0,waterSpace.aboveBottom-height),
    viewport.bottom-pad-height);
  const preferredX=body?body.right+20*scale:(keyboard?.right??clock.left)-width;
  const maxX=Math.min(viewport.right-pad-width-waterSpace.right,clock.left-width-7*scale);
  const x=clamp(preferredX,viewport.left+pad,maxX);
  return {x,y,width,height,right:x+width,bottom:y+height,slot:'body-keyboard-right'};
}
