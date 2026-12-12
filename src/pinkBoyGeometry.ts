/** Approved 1080 × 1456 composition. Rendering, input targets and reference
 * exports share this registration; PNG margins are part of the coordinate space. */
export const PINK_BOY = {
  image: { width: 1080, height: 1456 },
  landmarks: { x: 90.68, y: 144.10, width: 813.61, height: 1059.85 },
  pivot: { x: 489.5, y: 1080 },
  shoulders: { left: { x: 318.83, y: 869.62 }, right: { x: 660.11, y: 869.65 } },
  idleHands: { left: { x: 414.82, y: 1124.79 }, right: { x: 567.12, y: 1126.07 } },
  keyboard: { x: 540, y: 1205.2, width: 741.2, height: 221, angle: 3.4 * Math.PI / 180 },
  mouse: { x: 117.04, y: 1120.54 },
  pixelsPerUnit: 3.4,
  mouseTilt: -0.06,
  sleeve: { root: 16, mid: 18, cuff: 12, featherInner: 8, featherOuter: 18,
    colors: ['#f5b0b4', '#e9a4ac', '#db94a0'], outline: '#8a626c', lineWidth: 1.1 },
} as const;

export function pinkBoyScene(
  is108: boolean,
  kbCenterX = is108 ? 290 : 234,
  kbCenterY = is108 ? 356 : 353,
  fixedArtworkSize = false,
) {
  const scale = (is108 && !fixedArtworkSize ? 280 / 267 : 1) / PINK_BOY.pixelsPerUnit;
  const origin = { x: kbCenterX - PINK_BOY.keyboard.x * scale, y: kbCenterY - PINK_BOY.keyboard.y * scale };
  const point = (p: { x: number; y: number }) => ({ x: origin.x + p.x * scale, y: origin.y + p.y * scale });
  return { scale, origin, point, pivot: point(PINK_BOY.pivot),
    keyboard: { x: kbCenterX, y: kbCenterY,
      width: is108 ? 280 : PINK_BOY.keyboard.width * scale,
      height: is108 ? 82 : PINK_BOY.keyboard.height * scale,
      angle: is108 ? 2.4 * Math.PI / 180 : PINK_BOY.keyboard.angle },
    mouse: is108 ? { x: 125, y: 332 } : point(PINK_BOY.mouse),
  };
}
