export interface ReminderRect { left: number; top: number; right: number; bottom: number }

/** Fit the entire measured reminder, including padding, inside the pet window. */
export function positionClockReminder(viewport: ReminderRect, clock: ReminderRect,
  width: number, height: number, peek: 'left' | 'right' | 'none', obstacles: readonly ReminderRect[] = []) {
  const pad=8,gap=8;
  width=Math.min(width,Math.max(1,viewport.right-viewport.left-pad*2));
  height=Math.min(height,Math.max(1,viewport.bottom-viewport.top-pad*2));
  // Prefer the compact callout directly above the timer. This matches the
  // approved desktop placement; side positions remain fallbacks when the
  // viewport edge does not leave enough room above it.
  const above = {x:Math.max(viewport.left+pad,Math.min(viewport.right-pad-width,clock.right-width)),
    y:Math.max(viewport.top+pad,Math.min(viewport.bottom-pad-height,clock.top-height-gap))};
  if (above.y + height <= clock.top - gap && above.x + width > clock.left && above.x < clock.right) {
    return {...above,width,height};
  }
  const candidates=[
    {x:peek==='right'?clock.left-width-gap:clock.right+gap,y:clock.top},
    {x:clock.left-width-gap,y:clock.top},
    {x:clock.left,y:clock.bottom+gap},
    ...obstacles.flatMap(b=>[
      {x:b.right+gap,y:clock.top},{x:b.left-width-gap,y:clock.top},
      {x:clock.left,y:b.bottom+gap},{x:clock.left,y:b.top-height-gap},
    ]),
  ].map(p=>({x:Math.max(viewport.left+pad,Math.min(viewport.right-pad-width,p.x)),
    y:Math.max(viewport.top+pad,Math.min(viewport.bottom-pad-height,p.y))}));
  const overlap=(p:{x:number;y:number})=>[clock,...obstacles].reduce((sum,b)=>sum+
    Math.max(0,Math.min(p.x+width,b.right)-Math.max(p.x,b.left))*
    Math.max(0,Math.min(p.y+height,b.bottom)-Math.max(p.y,b.top)),0);
  candidates.sort((a,b)=>overlap(a)-overlap(b));
  return {...candidates[0],width,height};
}
