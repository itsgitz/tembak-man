// Shared draw-order bands for every transparent sprite and mesh (presentation only).
// Sprites use depthWrite false, so Three.js sorts them only by renderOrder.
// Each actor owns one band of BAND_SPAN values. Inner layers add an offset (0..BAND_SPAN-1)
// to the band base, so layers of one actor stay in their own order.
// Bands never overlap. Background layers stay at 0, below every band.

export const BAND_SPAN = 10;

export const RENDER_BAND = {
  /** Sky and far scenery layers (not foreground). Keep at 0. */
  background: 0,
  /** Terrain and blob shadows (shadows use offset 1, above the terrain). */
  terrain: 10,
  gate: 20,
  /** Weapon crates: behind every actor, so the hero walks in front of them. */
  pickup: 30,
  /** Tied and freed prisoners: behind the enemies and the hero. */
  prisoner: 40,
  boss: 50,
  turret: 60,
  soldier: 70,
  drone: 80,
  /** Empty tank: behind the hero. */
  vehicle: 90,
  player: 100,
  /** Driven tank: in front of the hero, so only his head shows above the hatch. */
  vehicleFront: 110,
  grenade: 120,
  bullet: 130,
  /** Muzzle smoke, explosions, sparks. */
  fx: 140,
  /** Theme foreground silhouettes, drawn over everything. */
  foreground: 150,
} as const;

export type RenderBandName = keyof typeof RENDER_BAND;

/** Returns band base + inner offset. Throws when the offset leaves its band. */
export function bandOrder(band: number, inner = 0): number {
  if (!Number.isInteger(inner) || inner < 0 || inner >= BAND_SPAN) {
    throw new Error(`bandOrder: inner offset ${inner} outside 0..${BAND_SPAN - 1}`);
  }
  return band + inner;
}

/** Band ranges [base, base + BAND_SPAN) for every named band. */
export function bandRanges(): Array<{ name: RenderBandName; from: number; to: number }> {
  return (Object.keys(RENDER_BAND) as RenderBandName[])
    .map((name) => ({ name, from: RENDER_BAND[name], to: RENDER_BAND[name] + BAND_SPAN }))
    .sort((a, b) => a.from - b.from);
}
