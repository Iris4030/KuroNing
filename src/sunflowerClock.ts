import morning from './assets/sunflower/morning.png';
import daytime from './assets/sunflower/daytime.png';
import noon from './assets/sunflower/noon.png';
import afternoon from './assets/sunflower/afternoon.png';
import lateEvening from './assets/sunflower/late-evening.png';
import night from './assets/sunflower/night.png';
import type { BoyClockAnchor } from './boyClockLayout';
import { SUNFLOWER_CLOCK_HEIGHT_RATIO } from './boyAccessoryLayout';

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
export function positionSunflower(clock: Bounds, viewport: Bounds, anchor: BoyClockAnchor, aspect: number) {
  const height=anchor.size*SUNFLOWER_CLOCK_HEIGHT_RATIO,width=height*aspect,gap=6*anchor.scale;
  if (anchor.peek !== 'none') return {
    x:anchor.peek==='left'?clock.right+gap:clock.left-gap-width,
    y:clock.bottom-height,width,height,
  };
  // User's red box: above the keyboard's right corner, left of the timer.
  // The display size fits the box, with no timer/flower overlap. Only the normal
  // pose needs a fallback at tiny scales; peeking always follows the shared row.
  const x=clock.left-anchor.size*.75-width/2;
  const fit=(p:{x:number;y:number})=>({
    x:Math.max(viewport.left,Math.min(viewport.right-width,p.x)),
    y:Math.max(viewport.top,Math.min(viewport.bottom-height,p.y)),
  });
  const candidates=[
    {x,y:clock.top-anchor.size*.14-height},
    {x,y:clock.bottom+gap},
    {x:clock.left-gap-width,y:clock.bottom-height},
    {x:clock.right+gap,y:clock.bottom-height},
  ].map(fit);
  const score=(p:{x:number;y:number})=>[clock,...(anchor.obstacles??[]).slice(0,2)].reduce((sum,b)=>sum+
    Math.max(0,Math.min(p.x+width,b.right)-Math.max(p.x,b.left))*
    Math.max(0,Math.min(p.y+height,b.bottom)-Math.max(p.y,b.top)),0);
  const best=candidates.reduce((best,p)=>score(p)+.01<score(best)?p:best);
  return {...best,width,height};
}
