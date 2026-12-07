import type { BoyClockAnchor } from './boyClockLayout';

interface Bounds { left:number;top:number;right:number;bottom:number }
// The transparent crop includes stem and leaves. At 2.0× clock height the
// visible pot is approximately the same width as the timer face.
export const SUNFLOWER_CLOCK_HEIGHT_RATIO = 2.0;

/** One client-pixel anchor for the clock, flower and cup in a rendered frame. */
export function prepareBoyAccessoryAnchor(anchor: BoyClockAnchor | null, viewport: Bounds): BoyClockAnchor | null {
  if (!anchor) return null;
  let {x,y}=anchor;
  if (anchor.peek !== 'none') {
    // The row shares a bottom edge. Reserve the flower's extra height above
    // the clock before fitting the entire row vertically.
    const pad=5*anchor.scale,extra=(SUNFLOWER_CLOCK_HEIGHT_RATIO-1)*anchor.size,gap=7*anchor.scale;
    const actors=(anchor.obstacles??[]).slice(0,2); // head and shoulder companion
    const bottom=Math.max(viewport.top,...actors.map(b=>b.bottom));
    const below=Math.max(y,bottom+gap+extra);
    if (below+anchor.size<=viewport.bottom-pad) y=below;
    else {
      const top=Math.min(viewport.bottom,...actors.map(b=>b.top));
      const above=top-gap-anchor.size;
      if (above-extra>=viewport.top+pad) y=above;
      else y=Math.max(viewport.top+pad+extra,Math.min(y,viewport.bottom-pad-anchor.size));
    }
  }
  // CountdownClock uses half-pixel positions. Quantize once so water and flower
  // receive exactly the same movement rather than separate rounded offsets.
  return {...anchor,x:Math.round(x*2)/2,y:Math.round(y*2)/2};
}
