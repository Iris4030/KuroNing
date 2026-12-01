/** Human skins share one input/interaction contract; appearance stays separate. */
export type BoySkinId = 'dafeiyu' | 'pink-boy';

export function isBoySkin(id: string | null | undefined): id is BoySkinId {
  return id === 'dafeiyu' || id === 'pink-boy';
}
