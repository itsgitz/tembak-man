// Boss skin contract. Each kind paints its own layers; boss-frames.ts assembles them into sheets.
// Frames are BOSS_FW x BOSS_FH px, bottom-centre = ground line (see tank-space.ts).

import type { Pix } from '../../pixel/pix.js';

export interface BossSkin {
  /** Hull idle cycle (ms per frame): engine shake for the tank, breathing for the animals. */
  idleFrameMs: number;
  hull(dmg: number): Pix;
  /** Moving legs, wheels or belt. f is the step index; the mesh plays 'roll' only while the boss moves. */
  tracks(f: number): Pix;
  turret(dmg: number): Pix;
  cannon(): Pix;
  /** Eyes layer. broken = phase 3 look (one eye destroyed). hot = telegraph glow. */
  eyes(hot: boolean, f: number, broken: boolean): Pix;
  /** Smoke and flame overlay. kind 2 = phase 2 damage, 3 = phase 3. */
  fx(kind: 2 | 3, f: number): Pix;
}
