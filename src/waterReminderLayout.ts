import type { BoyClockAnchor } from './boyClockLayout';
export interface WaterBounds { left: number; top: number; right: number; bottom: number }
export interface WaterPlacement { x: number; y: number; width: number; height: number;
  actionsX: number; actionsY: number; actionsWidth: number; actionsHeight: number }

/** Reserve both button slots even while the cup is full, so becoming empty
 * never jumps the cup into the character or across the keyboard. */
export function positionWaterReminder(viewport: WaterBounds, anchor: BoyClockAnchor,
  clockVisible: boolean): WaterPlacement | null {
  const gap = 6, pad = 5, aw = 52, ah = 50;
  const obstacles = [...(anchor.obstacles ?? [])];
  if (clockVisible) obstacles.push({ left: anchor.x - 2, top: anchor.y - 2,
    right: anchor.x + anchor.size + 2, bottom: anchor.y + anchor.size + 2 });
  const fits = (x: number,y: number,w: number,h: number) => x >= viewport.left + pad && y >= viewport.top + pad &&
    x+w <= viewport.right-pad && y+h <= viewport.bottom-pad && !obstacles.some(b =>
      x < b.right+2 && x+w > b.left-2 && y < b.bottom+2 && y+h > b.top-2);
  const initial = Math.max(30,Math.min(60,anchor.size*1.30));
  for (const width of [initial, Math.min(initial,42), 30]) {
    const height = width*616/680;
    const centerX = anchor.x+(anchor.size-width)/2;
    const candidates = [
      {x:centerX,y:anchor.y-height-gap},
      ...obstacles.filter(b=>centerX<b.right+2&&centerX+width>b.left-2)
        .sort((a,b)=>b.top-a.top).map(b=>({x:centerX,y:b.top-height-gap})),
      {x:anchor.x-width-gap,y:anchor.y},
      {x:anchor.x+anchor.size+gap,y:anchor.y},
      {x:centerX,y:anchor.y+anchor.size+gap},
    ];
    if(anchor.peek==='left') candidates.unshift({x:anchor.x+anchor.size+gap,y:anchor.y});
    if(anchor.peek==='right') candidates.unshift({x:anchor.x-width-gap,y:anchor.y});
    // Edge columns provide a nearby safe fallback during narrow/rotated poses.
    for(let y=viewport.bottom-pad-height;y>=viewport.top+pad;y-=16) {
      candidates.push({x:viewport.right-pad-width,y},{x:viewport.left+pad,y});
    }
    for(const p of candidates) {
      const x=Math.round(p.x*2)/2,y=Math.round(p.y*2)/2;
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
  }
  return null;
}
