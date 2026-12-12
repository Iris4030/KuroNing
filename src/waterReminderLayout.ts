import type { BoyClockAnchor } from './boyClockLayout';
export interface WaterBounds { left: number; top: number; right: number; bottom: number }
export interface WaterPlacement { x: number; y: number; width: number; height: number;
  actionsX: number; actionsY: number; actionsWidth: number; actionsHeight: number }

const CUP_WIDTH = 52;
const CUP_HEIGHT = CUP_WIDTH * 616 / 680;
const SUNFLOWER_CUP_GAP = 6;
const CUP_ABOVE_POT_BASE = 4;
const CUP_VISIBLE_BOTTOM = 569 / 616;

export function positionWaterBesideSunflower(flower: Pick<WaterBounds, 'right' | 'bottom'>,
  scale: number): WaterPlacement {
  return {
    x: flower.right + SUNFLOWER_CUP_GAP * scale,
    y: flower.bottom - (CUP_ABOVE_POT_BASE + CUP_HEIGHT * CUP_VISIBLE_BOTTOM) * scale,
    width: CUP_WIDTH * scale,
    height: CUP_HEIGHT * scale,
    actionsX: 0,
    actionsY: -55 * scale,
    actionsWidth: CUP_WIDTH * scale,
    actionsHeight: 50 * scale,
  };
}

export function spaceForWaterBesideSunflower(scale: number) {
  const atOrigin = positionWaterBesideSunflower({ right: 0, bottom: 0 }, scale);
  return { right: atOrigin.x + atOrigin.width, aboveBottom: -atOrigin.y - atOrigin.actionsY };
}

/** Reserve both button slots even while the cup is empty, so becoming full
 * never jumps the cup into the character or across the keyboard. */
export function positionWaterReminder(viewport: WaterBounds, anchor: BoyClockAnchor,
  clockVisible: boolean, sunflower?: Pick<WaterBounds, 'right' | 'bottom'>): WaterPlacement | null {
  const scale = anchor.scale;
  if (!Number.isFinite(scale) || scale <= 0) return null;
  if (anchor.peek === 'none' && sunflower) return positionWaterBesideSunflower(sunflower, scale);
  if (anchor.peek !== 'none') {
    // The side-peek cup and buttons use the timer as their fixed anchor. The
    // flower is hidden here, so animated head bounds must not move this row.
    const width=CUP_WIDTH*scale,height=CUP_HEIGHT*scale,size=anchor.size;
    const pad=8*scale,gap=12*scale,buttonGap=5*scale;
    const actionsWidth=52*scale,actionsHeight=50*scale;
    const wantedX=anchor.peek==='left'?anchor.x+size+gap:anchor.x-width-gap;
    const x=Math.max(viewport.left+pad,Math.min(viewport.right-pad-width,wantedX));
    const y=Math.max(viewport.top+pad,Math.min(viewport.bottom-pad-height,
      anchor.y+(size-height)/2));
    return {x,y,width,height,
      actionsX:anchor.peek==='left'?width+buttonGap:-actionsWidth-buttonGap,
      actionsY:(height-actionsHeight)/2,actionsWidth,actionsHeight};
  }
  const gap = 6 * scale, pad = 5 * scale, clearance = 2 * scale, aw = 52 * scale, ah = 50 * scale;
  const obstacles = [...(anchor.obstacles ?? [])];
  if (clockVisible) obstacles.push({ left: anchor.x - clearance, top: anchor.y - clearance,
    right: anchor.x + anchor.size + clearance, bottom: anchor.y + anchor.size + clearance });
  const fits = (x: number,y: number,w: number,h: number) => x >= viewport.left + pad && y >= viewport.top + pad &&
    x+w <= viewport.right-pad && y+h <= viewport.bottom-pad && !obstacles.some(b =>
      x < b.right+clearance && x+w > b.left-clearance && y < b.bottom+clearance && y+h > b.top-clearance);
  // Cup, button panel and spacing all share the character's actual scale.
  // Changing pose or clock visibility must not impose a different minimum size.
  const width = CUP_WIDTH * scale;
  const height = CUP_HEIGHT * scale;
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
    for(const c of controls) if(fits(c.x,c.y,aw,ah)) return {x,y,width,height,
      actionsX:c.x-x,actionsY:c.y-y,actionsWidth:aw,actionsHeight:ah};
  }
  return null;
}
