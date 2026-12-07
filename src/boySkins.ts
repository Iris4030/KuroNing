/** Human skins share one input/interaction contract; appearance stays separate. */
export type BoySkinId = 'outline-boy' | 'test-boy';

export function isBoySkin(id: string | null | undefined): id is BoySkinId {
  return id === 'outline-boy' || id === 'test-boy';
}

/** The minimal line character has no clock, water cup or tools card. */
export function hasBoyTools(id: string | null | undefined): boolean {
  return id === 'test-boy';
}
export function isPinkBoyGeometry(id: string): boolean {
  return id === 'outline-boy' || id === 'test-boy';
}
export function boySkinName(id: string): string {
  return id === 'test-boy' ? 'Ning' : id === 'outline-boy' ? '线条少年' : '经典小黑猫';
}

/** Full-canvas PSD artwork; expressions come from the supplied PNGs. */
export function isFixedArtworkBoy(id:string|null|undefined):boolean { return id==='test-boy'; }

/** Removed human skins migrate to Ning; removed cats/custom IDs use classic. */
export type CharacterId = 'black' | 'test-boy' | 'outline-boy';
export function normalizeCharacterId(id: string | null | undefined): CharacterId {
  if (id === 'test-boy' || id === 'dafeiyu' || id === 'pink-boy') return 'test-boy';
  return id === 'outline-boy' ? 'outline-boy' : 'black';
}
