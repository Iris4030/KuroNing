import type { BoyClockAnchor } from './boyClockLayout';
export interface WaterBounds { left: number; top: number; right: number; bottom: number }
export interface WaterPlacement { x: number; y: number; width: number; height: number;
  actionsX: number; actionsY: number; actionsWidth: number; actionsHeight: number }

/** Reserve both button slots even while the cup is empty, so becoming full
 * never jumps the cup into the character or across the keyboard. */
export function positionWaterReminder(viewport: WaterBounds, anchor: BoyClockAnchor,
  clockVisible: boolean, decorations: ReadonlyArray<WaterBounds> = []): WaterPlacement | null {
  const scale = anchor.scale;
  if (!Number.isFinite(scale) || scale <= 0) return null;
  const gap = 6 * scale, pad = 5 * scale, clearance = 2 * scale, aw = 52 * scale, ah = 50 * scale;
  const obstacles = [...(anchor.obstacles ?? []), ...decorations];
  if (clockVisible) obstacles.push({ left: anchor.x - clearance, top: anchor.y - clearance,
    right: anchor.x + anchor.size + clearance, bottom: anchor.y + anchor.size + clearance });
  const fits = (x: number,y: number,w: number,h: number) => x >= viewport.left + pad && y >= viewport.top + pad &&
    x+w <= viewport.right-pad && y+h <= viewport.bottom-pad && !obstacles.some(b =>
      x < b.right+clearance && x+w > b.left-clearance && y < b.bottom+clearance && y+h > b.top-clearance);
  // Cup, button panel and spacing all share the character's actual scale.
  // Changing pose or clock visibility must not impose a different minimum size.
  const width = 52 * scale;
  const height = width*616/680;
  const centerX = anchor.x+(anchor.size-width)/2;
  const candidates = [
    ...(anchor.peek==='none'&&anchor.mouse?[{x:anchor.mouse.left-width-gap,y:anchor.mouse.bottom-height}]:[]),
    {x:centerX,y:anchor.y+anchor.size+gap},
    {x:centerX,y:anchor.y-height-gap},
    ...obstacles.filter(b=>centerX<b.right+clearance&&centerX+width>b.left-clearance)
      .sort((a,b)=>b.top-a.top).map(b=>({x:centerX,y:b.top-height-gap})),
    {x:anchor.x-width-gap,y:anchor.y},
    {x:anchor.x+anchor.size+gap,y:anchor.y},
    {x:centerX,y:anchor.y+anchor.size+gap},
  ];
  if(anchor.peek!=='none') {
    const y=anchor.y+anchor.size-height;
    const flower=decorations[0];
    const x=flower?(anchor.peek==='left'?flower.right+gap:flower.left-width-gap)
      :!clockVisible?anchor.x+(anchor.size-width)/2
      :anchor.peek==='left'?anchor.x+anchor.size+gap:anchor.x-width-gap;
    candidates.unshift({x,y});
  }
  // A new clock decoration should shift the cup nearby, rather than forcing
  // the fallback to the opposite edge of the screen during a side peek.
  for(const b of decorations) {
    candidates.push({x:b.right+gap,y:anchor.y},{x:b.left-width-gap,y:anchor.y});
  }
  // Edge columns provide a nearby safe fallback during narrow/rotated poses.
  for(let y=viewport.bottom-pad-height;y>=viewport.top+pad;y-=16 * scale) {
    candidates.push({x:viewport.right-pad-width,y},{x:viewport.left+pad,y});
  }
  for(const p of candidates) {
    const {x,y}=p;
    if(!fits(x,y,width,height)) continue;
    const controls = [
      {x:x+(width-aw)/2,y:y-ah-gap},
      {x:x-aw-gap,y}, {x:x+width+gap,y},
      {x:x+(width-aw)/2,y:y+height+gap},
    ];
    if(anchor.peek==='right') controls.unshift(controls[1]);
    if(anchor.peek==='left') controls.unshift(controls[2]);
    for(const c of controls) if(fits(c.x,c.y,aw,ah)) return {x,y,width,height,
      actionsX:c.x-x,actionsY:c.y-y,actionsWidth:aw,actionsHeight:ah};
  }
  return null;
}
