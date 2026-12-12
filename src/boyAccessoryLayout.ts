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
    // Side peeks hide the flower. Keep the timer against the stage edge below
    // the character's body, matching the approved preview even near the dock.
    const pad=8*anchor.scale;
    const body=anchor.obstacles?.[2];
    x=anchor.peek==='left'?viewport.left+pad:viewport.right-pad-anchor.size;
    y=Math.max(viewport.top+pad,Math.min(viewport.bottom-pad-anchor.size,
      (body?.bottom??y)+3*anchor.scale));
  }
  // CountdownClock uses half-pixel positions. Quantize once so water and flower
  // receive exactly the same movement rather than separate rounded offsets.
  return {...anchor,x:Math.round(x*2)/2,y:Math.round(y*2)/2};
}
