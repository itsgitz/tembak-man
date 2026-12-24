import { Pix, PX_PER_UNIT, RAMPS, rng } from '../pixel/pix.js';
import { smokeCloud } from './fx-frames.js';

// Procedural pixel art for the boss war tank. Presentation only (render/).
// Authored facing RIGHT. Frames are BOSS_FW x BOSS_FH px, bottom-centre = group origin (ground line).
// Tank coords: x = px from frame centre (+ right), y = px above the ground line.
// Layers are separate sprites so each can animate on its own (see boss-mesh.ts).

export const BOSS_FW = 128;
export const BOSS_FH = 96;
export const BOSS_FLASH_PX = 40;
/** Main cannon muzzle, tank px. */
export const BOSS_MUZZLE_PX = { x: 61, y: 36 };
/** Turret pivot height, tank px. Turret rotates/pops about this point. */
export const BOSS_TURRET_PX = 40;
/** Cannon centreline height, tank px. */
export const BOSS_CANNON_PX = 36;

const OL = 0x120c14;
const RIVET_HI = 0xbcc470;
const RIVET_LO = 0x22263a;
const SCORCH: readonly number[] = [OL, 0x1c1e34, 0x22263a, 0x3a3a48];
const DARK_OLIVE: readonly number[] = [0x1c1e34, 0x22263a, 0x3a4632, 0x5e6e3a];
const SMOKE: readonly number[] = [OL, 0x1c1e34, 0x30344e, 0x4c5470, 0x7a8294];
const HUB: readonly number[] = [OL, 0x22263a, 0x3a4632];
const SEAM = 0x22263a; // darker olive-slate, 1px plate seams
const DOME_RIM: readonly number[] = [OL, 0x30344e, 0x4c5470, 0x7a8294];
const WHEEL_RAMP: readonly number[] = [OL, 0x1c1e34, 0x30344e, 0x4c5470, 0x6a7088];
const HALO_HOT: readonly number[] = [0x4a0a2a, 0x9a1430, 0xd8302a, 0xff6a3a, 0xffd0a0];

// ---- tank-space helpers ----------------------------------------------------

const X = (x: number) => BOSS_FW / 2 + x;
const Y = (y: number) => BOSS_FH - y;

function poly(p: Pix, pts: readonly (readonly [number, number])[], ramp: readonly number[], shade?: number): void {
  const px: [number, number][] = pts.map(([x, y]) => [X(x), Y(y)]);
  p.poly(px, ramp, shade === undefined ? {} : { shade });
}
function box(p: Pix, x: number, y: number, w: number, h: number, ramp: readonly number[]): void {
  p.box(X(x), Y(y + h), w, h, ramp);
}
function fill(p: Pix, x: number, y: number, w: number, h: number, color: number): void {
  p.rect(X(x), Y(y + h), w, h, color);
}
function ell(p: Pix, x: number, y: number, rx: number, ry: number, ramp: readonly number[]): void {
  p.ellipse(X(x), Y(y), rx, ry, ramp);
}
function cap(p: Pix, x0: number, y0: number, x1: number, y1: number, r0: number, r1: number, ramp: readonly number[]): void {
  p.capsule(X(x0), Y(y0), X(x1), Y(y1), r0, r1, ramp);
}
function lin(p: Pix, x0: number, y0: number, x1: number, y1: number, color: number): void {
  p.line(X(x0), Y(y0), X(x1), Y(y1), color);
}
function dot(p: Pix, x: number, y: number, color: number): void {
  p.px(X(x), Y(y), color);
}
function rivet(p: Pix, x: number, y: number): void {
  dot(p, x, y, RIVET_HI);
  dot(p, x, y - 1, RIVET_LO);
}
/** Clear alpha inside an ellipse (a real hole through the plate). */
function hole(p: Pix, x: number, y: number, rx: number, ry: number): void {
  const px = X(x);
  const py = Y(y);
  for (let yy = Math.floor(py - ry) - 1; yy <= Math.ceil(py + ry) + 1; yy++) {
    for (let xx = Math.floor(px - rx) - 1; xx <= Math.ceil(px + rx) + 1; xx++) {
      if (xx < 0 || yy < 0 || xx >= p.w || yy >= p.h) continue;
      const nx = (xx + 0.5 - px) / rx;
      const ny = (yy + 0.5 - py) / ry;
      if (nx * nx + ny * ny <= 1) p.data[(yy * p.w + xx) * 4 + 3] = 0;
    }
  }
}
/** Torn hole with exposed glowing insides. */
function breach(p: Pix, x: number, y: number, rx: number, ry: number): void {
  hole(p, x, y, rx, ry);
  ell(p, x, y, Math.max(1, rx - 0.7), Math.max(1, ry - 0.6), RAMPS.fire);
}
function flame(p: Pix, tx: number, ty: number, w0: number, h0: number): void {
  const w = w0 * 1.3;
  const h = h0 * 1.3;
  poly(p, [[tx - w, ty], [tx - w * 0.4, ty + h * 0.6], [tx, ty + h], [tx + w * 0.4, ty + h * 0.5], [tx + w, ty]], RAMPS.redGlow, 1);
  poly(p, [[tx - w * 0.6, ty], [tx, ty + h * 0.7], [tx + w * 0.6, ty]], RAMPS.fire, 2);
  poly(p, [[tx - w * 0.3, ty], [tx, ty + h * 0.4], [tx + w * 0.3, ty]], RAMPS.fire, 4);
}
function scaleColour(c: number, f: number): number {
  const r = Math.round(((c >> 16) & 255) * f);
  const g = Math.round(((c >> 8) & 255) * f);
  const b = Math.round((c & 255) * f);
  return (r << 16) | (g << 8) | b;
}

// ---- layers ------------------------------------------------------------------

function hullBase(dmg: number): Pix {
  const p = new Pix(BOSS_FW, BOSS_FH);
  const O = RAMPS.olivePaint;

  // main hull with sloped bow
  poly(p, [[-48, 20], [54, 20], [54, 22], [38, 36], [-48, 36]], O);
  poly(p, [[30, 36], [38, 36], [54, 22], [50, 22], [34, 33]], O, 4); // lit bow plate
  for (const x of [-36, -8, 20]) lin(p, x, 23, x, 35, OL);
  for (let i = 0; i < 4; i++) lin(p, -26 + i * 2, 25, -26 + i * 2, 33, OL); // side vents
  lin(p, 36, 24, 52, 21, OL);
  lin(p, -48, 30, 36, 30, OL);
  for (const x of [-44, -36, -28, -20, -12, -4, 4, 12]) rivet(p, x, 33);
  for (const x of [-44, -28, -12, 4, 20]) rivet(p, x, 25);

  // side skirt over the tracks
  box(p, -54, 14, 108, 8, O);
  lin(p, -54, 14, 54, 14, OL);
  for (const x of [-42, -18, 6, 30, 46]) lin(p, x, 15, x, 21, OL);
  for (const x of [-48, -30, -6, 18, 40]) rivet(p, x, 19);
  for (let i = 0; i < 4; i++) fill(p, -58, 24 + i * 3, 6, 2, 0x30344e); // spare track links

  // exhaust stacks
  cap(p, -42, 36, -42, 50, 3, 3, RAMPS.gunmetal);
  cap(p, -34, 36, -34, 50, 3, 3, RAMPS.gunmetal);
  ell(p, -42, 50, 3, 1.5, [OL, OL]);
  ell(p, -34, 50, 3, 1.5, [OL, OL]);

  // stowage crates on the front deck
  box(p, 26, 36, 8, 6, RAMPS.wood);
  box(p, 28, 42, 6, 4, RAMPS.wood);
  lin(p, 26, 39, 33, 39, OL);

  if (dmg >= 2) {
    p.noise(11, 0.05, RAMPS.rust);
    ell(p, -20, 31, 4, 2, DARK_OLIVE);
    ell(p, 14, 27, 3, 1.6, DARK_OLIVE);
    ell(p, -28, 37, 5, 2, SCORCH);
    ell(p, 8, 38, 4, 2, SCORCH);
  }
  if (dmg >= 3) {
    p.noise(13, 0.12, RAMPS.rust);
    breach(p, -22, 29, 3, 2);
    breach(p, -4, 28, 4, 2.5);
    breach(p, 23, 31, 2.5, 2);
    breach(p, -46, 31, 2.5, 2);
    hole(p, 46, 26, 2, 2);
  }

  // open shark mouth on the sloped bow, below the cannon
  poly(p, [[36, 30], [54, 22], [54, 14], [38, 20]], RAMPS.redGlow, 1);
  poly(p, [[40, 26], [53, 21], [53, 17], [42, 21]], RAMPS.redGlow, 0);
  for (let i = 0; i < 6; i++) {
    const bx = 37 + i * 2.9;
    const by = 30 - i * 1.5;
    poly(p, [[bx, by + 0.5], [bx + 2, by + 0.5], [bx + 1, by - 3.2]], RAMPS.bone, 4);
  }
  for (let i = 0; i < 5; i++) {
    const bx = 39 + i * 3;
    const by = 20 - i * 1.2;
    poly(p, [[bx, by - 0.5], [bx + 2, by - 0.5], [bx + 1, by + 2.8]], RAMPS.bone, 4);
  }
  return p.outline();
}

function hullFrames(dmg: number): Pix[] {
  const base = hullBase(dmg);
  // idle engine vibration: second frame drops the whole hull 1 px
  const shaken = new Pix(BOSS_FW, BOSS_FH).blit(base, 0, 1);
  return [base, shaken];
}

function tracksFrame(f: number): Pix {
  const p = new Pix(BOSS_FW, BOSS_FH);
  const spin = (f * Math.PI) / 8;
  box(p, -48, 0, 96, 16, RAMPS.gunmetal);
  ell(p, -48, 8, 8, 8, RAMPS.gunmetal);
  ell(p, 48, 8, 8, 8, RAMPS.gunmetal);

  // individual track links: dark gaps with a tooth on the top and bottom edge, moving 1 px per frame
  for (let x = -48 + (f % 4); x < 48; x += 4) {
    lin(p, x, 13, x, 3, OL);
    dot(p, x + 1, 15, 0xb4bccb);
    dot(p, x + 1, 1, 0x7a8294);
    dot(p, x + 2, 15, OL);
    dot(p, x + 2, 1, OL);
  }
  lin(p, -44, 15, 44, 15, 0x7a8294);

  // road wheel: dark tyre ring, steel disc, spokes, hub dot with highlight
  const wheel = (wx: number, r: number) => {
    ell(p, wx, 8, r, r, [OL, 0x1c1e34, 0x22263a]);
    ell(p, wx, 8, r - 1.5, r - 1.5, [0x30344e, 0x4c5470, 0x7a8294, 0xb4bccb]);
    for (const ang of [spin, spin + Math.PI / 2]) {
      lin(p, wx - Math.cos(ang) * (r - 2.5), 8 - Math.sin(ang) * (r - 2.5), wx + Math.cos(ang) * (r - 2.5), 8 + Math.sin(ang) * (r - 2.5), 0x22263a);
    }
    ell(p, wx, 8, 1.3, 1.3, [0x7a8294, 0xe6ecf2]);
  };
  for (const wx of [-32, -16, 0, 16, 32]) wheel(wx, 6);
  wheel(44, 6); // idler at the front

  // toothed drive sprocket at the rear
  ell(p, -44, 8, 8, 8, [OL, 0x30344e, 0x4c5470, 0x7a8294]);
  for (let k = 0; k < 8; k++) {
    const a = spin + (k * Math.PI) / 4;
    lin(p, -44 + Math.cos(a) * 5.5, 8 + Math.sin(a) * 5.5, -44 + Math.cos(a) * 9.5, 8 + Math.sin(a) * 9.5, 0xb4bccb);
  }
  ell(p, -44, 8, 2.5, 2.5, HUB);
  return p.outline();
}

/** 1px darker seam between armour plates. Rivets sit at its ends (added by the caller). */
function seam(p: Pix, x0: number, y0: number, x1: number, y1: number): void {
  lin(p, x0, y0, x1, y1, SEAM);
}

function turretBase(dmg: number): Pix {
  const p = new Pix(BOSS_FW, BOSS_FH);
  const O = RAMPS.olivePaint;
  ell(p, 0, 30, 27, 6, [OL, 0x22263a, 0x3a4632]); // cast base ring
  ell(p, 0, 40, 26, 17, O); // rounded cast dome
  ell(p, -2, 47, 20, 7, [0x3a4632, 0x5e6e3a, 0x8c9a4e, 0xbcc470]); // highlight band
  // three bolted armour plates: dark seam line with a light edge just under it
  seam(p, -12, 53, -12, 31);
  seam(p, 8, 57, 8, 31);
  seam(p, -28, 45, -14, 56);
  for (const [bx, by] of [[-12, 48], [-12, 38], [8, 52], [8, 40], [-20, 52]]) rivet(p, bx, by);
  for (let i = 0; i < 6; i++) {
    const a = -1.2 + i * 0.4;
    rivet(p, Math.cos(a) * 22, 40 + Math.sin(a) * 15);
  }
  for (let i = 0; i < 4; i++) {
    const a = 2.4 + i * 0.3;
    rivet(p, Math.cos(a) * 22, 40 + Math.sin(a) * 15);
  }

  // hatch, periscope, antenna
  ell(p, -6, 56, 6, 3, DOME_RIM);
  rivet(p, -10, 56);
  rivet(p, -2, 56);
  cap(p, -14, 57, -14, 63, 1.5, 1.5, RAMPS.steel);
  lin(p, -18, 56, -21, 78, OL);
  dot(p, -21, 78, 0xff6a3a);

  // coaxial machine gun, sweeping right
  ell(p, 2, 57, 3, 2.5, RAMPS.gunmetal);
  cap(p, 4, 58, 24, 60, 1.6, 1.3, RAMPS.gunmetal);

  // cannon mantlet
  // cast mantlet: rounded, rimmed, lit from above
  ell(p, 22, 36, 8, 7, [OL, 0x22263a, 0x30344e]);
  ell(p, 22, 36, 7, 6, O);
  ell(p, 21, 38, 4, 3, [0x5e6e3a, 0x8c9a4e, 0xbcc470]);

  // rear stowage bin with strap
  box(p, -27, 34, 9, 8, RAMPS.wood);
  lin(p, -27, 38, -18, 38, OL);

  if (dmg >= 2) {
    ell(p, -14, 50, 4, 2.5, DARK_OLIVE);
    ell(p, 12, 54, 5, 2.5, SCORCH);
  }
  if (dmg >= 3) {
    p.noise(17, 0.12, RAMPS.rust);
    breach(p, -12, 46, 3, 2);
    breach(p, 14, 52, 2.5, 2);
    hole(p, -6, 56, 6, 3);
    ell(p, -6, 56, 5, 2, [OL, 0x3a1a28]);
    ell(p, -6, 55, 3, 1, RAMPS.fire);
  }
  return p.outline();
}

function cannonFrame(): Pix {
  const p = new Pix(BOSS_FW, BOSS_FH);
  box(p, 12, 32, 12, 8, RAMPS.olivePaint); // breech
  cap(p, 20, 36, 54, 36, 3.6, 3, RAMPS.gunmetal); // barrel
  lin(p, 22, 38, 52, 38, 0xb4bccb);
  cap(p, 18, 32, 30, 30, 1.5, 1.5, RAMPS.steel); // recoil cylinder
  box(p, 52, 31, 8, 10, RAMPS.gunmetal); // muzzle brake
  lin(p, 54, 31, 54, 40, OL);
  lin(p, 57, 31, 57, 40, OL);
  ell(p, 60.5, 36, 1.5, 2.5, [OL, OL]); // bore
  return p.outline();
}

function muzzleFlashFrame(f: number): Pix {
  const p = new Pix(BOSS_FLASH_PX, BOSS_FLASH_PX);
  const star = (r1: number, r2: number, n: number, ramp: readonly number[], shade: number) => {
    const pts: [number, number][] = [];
    for (let i = 0; i < n * 2; i++) {
      const r = i % 2 === 0 ? r1 : r2;
      const a = (i * Math.PI) / n + 0.3;
      pts.push([20 + Math.cos(a) * r, 20 + Math.sin(a) * r]);
    }
    p.poly(pts, ramp, { shade });
  };
  if (f === 0) {
    star(11, 5, 6, RAMPS.fire, 3);
    p.ellipse(20, 20, 4, 4, RAMPS.fire);
  } else if (f === 1) {
    p.ellipse(20, 20, 15, 13, RAMPS.redGlow);
    star(17, 7, 8, RAMPS.fire, 2);
    star(11, 4, 8, RAMPS.fire, 4);
    p.ellipse(20, 20, 3, 3, [0xfff4a0]);
  } else {
    p.ellipse(21, 22, 12, 10, SMOKE);
    p.ellipse(20, 20, 9, 8, RAMPS.redGlow);
    p.ellipse(20, 20, 4, 4, RAMPS.fire);
  }
  return p;
}

function muzzleChargeFrame(f: number): Pix {
  const p = new Pix(BOSS_FLASH_PX, BOSS_FLASH_PX);
  const r = [6, 8, 10, 8][f % 4];
  p.ellipse(20, 20, r, r, RAMPS.redGlow);
  p.ellipse(20, 20, r * 0.55, r * 0.55, RAMPS.fire);
  p.ellipse(20, 20, r * 0.25, r * 0.25, [0xfff4a0]);
  return p.outline(0x4a0a2a);
}

function eyeFrame(hot: boolean, f: number): Pix {
  const p = new Pix(BOSS_FW, BOSS_FH);
  const halo = hot ? HALO_HOT : RAMPS.redGlow;
  const core = hot ? RAMPS.bone : RAMPS.fire;
  const r = hot ? 1.2 : 1.0 + (f % 2) * 0.2;
  // slanted slit eyes on the turret face
  // two separate slits: left x 5..11, right x 20..26
  cap(p, 5, 48, 11, 45, r + 0.8, r + 0.8, halo);
  cap(p, 20, 45, 26, 48, r + 0.8, r + 0.8, halo);
  cap(p, 5, 48, 11, 45, r * 0.5, r * 0.5, core);
  cap(p, 20, 45, 26, 48, r * 0.5, r * 0.5, core);
  // headlights on the bow
  p.ellipse(X(30), Y(31), 2, 2, RAMPS.fire);
  p.ellipse(X(22), Y(30), 1.6, 1.6, RAMPS.fire);
  return p;
}

function fxFrame(kind: 2 | 3, f: number): Pix {
  const p = new Pix(BOSS_FW, BOSS_FH);
  const k = [1, 0.8, 1.2, 0.9][f % 4];
  const sway = f % 2 === 0 ? -0.8 : 0.8;
  if (kind === 2) {
    flame(p, -28, 37, 3, 4 * k);
    flame(p, 8, 38, 2.5, 3.5 * k);
    flame(p, 12, 54, 2.5, 3 * k);
    return p.outline(OL);
  }
  flame(p, -28, 37, 4, 8 * k);
  flame(p, -4, 28, 3.5, 6 * k);
  flame(p, -12, 46, 3, 6 * k);
  flame(p, 23, 31, 3, 6 * k);
  // irregular billows with holes, rising from exhaust stacks and the hatch
  const t = f / 3;
  smokeCloud(p, X(-42 + sway), Y(52), 1.1, t, 1, SMOKE);
  smokeCloud(p, X(-34 - sway), Y(54), 1, t, 2, SMOKE);
  smokeCloud(p, X(-6 + sway), Y(62), 0.85, t, 3, SMOKE);
  return p;
}

// ---- sheet builders (pure) ---------------------------------------------------

function darkenPix(src: Pix): Pix {
  return src.clone().mapColors((c) => scaleColour(c, 0.45));
}

/** Adds 'h' hit-flash variants for every anim, plus 'dW'/'dD' death flicker frames from a dead source. */
function withVariants(base: Record<string, Pix[]>, dead: Pix): Record<string, Pix[]> {
  const out: Record<string, Pix[]> = {};
  for (const name of Object.keys(base)) {
    out[name] = base[name];
    out[name + 'h'] = base[name].map((f) => f.clone().tint(0xffffff, 0.85));
  }
  out.dW = [dead.clone().tint(0xffffff, 0.9)];
  out.dD = [darkenPix(dead)];
  return out;
}

export function buildBossHullFrames(): Record<string, Pix[]> {
  const d3 = hullFrames(3);
  return withVariants({ d1: hullFrames(1), d2: hullFrames(2), d3 }, d3[0]);
}

export function buildBossTrackFrames(): Record<string, Pix[]> {
  const frames = [0, 1, 2, 3].map(tracksFrame);
  return withVariants({ roll: frames }, frames[0]);
}

export function buildBossTurretFrames(): Record<string, Pix[]> {
  const d3 = turretBase(3);
  return withVariants({ d1: [turretBase(1)], d2: [turretBase(2)], d3: [d3] }, d3);
}

export function buildBossCannonFrames(): Record<string, Pix[]> {
  const c = cannonFrame();
  return withVariants({ idle: [c] }, c);
}

export function buildBossMuzzleFrames(): Record<string, Pix[]> {
  return {
    flash: [0, 1, 2].map(muzzleFlashFrame),
    charge: [0, 1, 2, 3].map(muzzleChargeFrame),
  };
}

export function buildBossEyeFrames(): Record<string, Pix[]> {
  return {
    eyes: [eyeFrame(false, 0), eyeFrame(false, 1)],
    hot: [eyeFrame(true, 0), eyeFrame(true, 1)],
  };
}

export function buildBossFxFrames(): Record<string, Pix[]> {
  return {
    f2: [0, 1, 2, 3].map((f) => fxFrame(2, f)),
    f3: [0, 1, 2, 3].map((f) => fxFrame(3, f)),
  };
}

/** All layers, keyed by layer name. Each value is a sheet ready for bakeSheet(). */
export function buildBossFrames(): Record<string, Record<string, Pix[]>> {
  return {
    hull: buildBossHullFrames(),
    tracks: buildBossTrackFrames(),
    turret: buildBossTurretFrames(),
    cannon: buildBossCannonFrames(),
    muzzle: buildBossMuzzleFrames(),
    eyes: buildBossEyeFrames(),
    fx: buildBossFxFrames(),
  };
}

/** Full assembled tank per phase for contact sheets. Anims: phase1..3, and phase1hit..phase3hit. */
export function buildBossCompositeFrames(): Record<string, Pix[]> {
  const out: Record<string, Pix[]> = {};
  for (let phase = 1; phase <= 3; phase++) {
    const frame = composeTank(phase);
    out[`phase${phase}`] = [frame];
    out[`phase${phase}hit`] = [frame.clone().tint(0xffffff, 0.85)];
  }
  return out;
}

function composeTank(phase: number): Pix {
  const dmg = phase;
  const p = new Pix(BOSS_FW, BOSS_FH);
  const layers: Pix[] = [
    hullFrames(dmg)[0],
    tracksFrame(0),
    turretBase(dmg),
    cannonFrame(),
    eyeFrame(false, 0),
  ];
  if (phase >= 2) layers.push(fxFrame(phase >= 3 ? 3 : 2, 0));
  for (const layer of layers) p.blit(layer, 0, 0);
  return p;
}

// ---- death sequence (pure; shared with boss-mesh.ts dieBoss) ------------------

export const BOSS_DIE_MS = 1400;
export const BOSS_BLINK_MS = 250;

export interface BossDeathPose {
  /** World-unit offsets of the whole boss from its base position. */
  dx: number;
  dy: number;
  /** Turret pivot offset (world units) and tilt (radians, CCW). */
  turretX: number;
  turretY: number;
  turretRot: number;
  /** Scorched flicker variant for the body sprites. */
  alt: 'dW' | 'dD';
  visible: boolean;
}

export function bossDeathPose(t: number): BossDeathPose {
  const k = Math.min(1, t / BOSS_DIE_MS);
  const shake = 0.05 + (1 - k) * 0.08;
  const pop = Math.min(1, t / 300);
  const visible = t < BOSS_DIE_MS && (t < BOSS_DIE_MS - BOSS_BLINK_MS || Math.floor(t / 50) % 2 === 0);
  return {
    dx: Math.sin(t * 0.13) * shake + Math.sin(t * 0.37) * shake * 0.5,
    dy: -0.4 * k * k + Math.sin(t * 0.21) * 0.02,
    turretX: pop * 0.35,
    turretY: pop * 0.9,
    turretRot: pop * 0.3,
    alt: Math.floor(t / 90) & 1 ? 'dW' : 'dD',
    visible,
  };
}

/** Nearest-neighbour copy of src translated by (dx, dy) px and rotated about pivot (px). */
function transformLayer(src: Pix, pivotX: number, pivotY: number, rot: number, dx: number, dy: number): Pix {
  const out = new Pix(src.w, src.h);
  const c = Math.cos(-rot);
  const sn = Math.sin(-rot);
  for (let y = 0; y < out.h; y++) {
    for (let x = 0; x < out.w; x++) {
      const ux = x + 0.5 - dx - pivotX;
      const uy = y + 0.5 - dy - pivotY;
      const sx = Math.floor(c * ux - sn * uy + pivotX);
      const sy = Math.floor(sn * ux + c * uy + pivotY);
      if (sx < 0 || sy < 0 || sx >= src.w || sy >= src.h) continue;
      const si = (sy * src.w + sx) * 4;
      if (src.data[si + 3] === 0) continue;
      const di = (y * out.w + x) * 4;
      out.data[di] = src.data[si];
      out.data[di + 1] = src.data[si + 1];
      out.data[di + 2] = src.data[si + 2];
      out.data[di + 3] = 255;
    }
  }
  return out;
}

const DEATH_STEPS_MS = [0, 150, 300, 500, 750, 1000, 1250, 1380];

function deathFrame(t: number): Pix {
  const pose = bossDeathPose(t);
  const out = new Pix(BOSS_FW, BOSS_FH);
  if (!pose.visible) return out;
  const flick = (src: Pix) => (pose.alt === 'dW' ? src.clone().tint(0xffffff, 0.45) : src.clone().mapColors((c) => scaleColour(c, 0.6)));
  const pivotX = BOSS_FW / 2;
  const pivotY = BOSS_FH - BOSS_TURRET_PX;
  const tx = pose.turretX * PX_PER_UNIT;
  const ty = -pose.turretY * PX_PER_UNIT;
  const hull = flick(hullFrames(3)[0]);
  const tracks = flick(tracksFrame(0));
  const turret = transformLayer(flick(turretBase(3)), pivotX, pivotY, -pose.turretRot, tx, ty);
  const cannon = transformLayer(flick(cannonFrame()), pivotX, pivotY, -pose.turretRot, tx, ty);
  const fx = fxFrame(3, Math.floor(t / 120));
  for (const layer of [hull, tracks, turret, cannon, fx]) out.blit(layer, 0, 0);
  // root offset (shake and sink), applied to the whole boss
  const shifted = new Pix(BOSS_FW, BOSS_FH).blit(out, Math.round(pose.dx * PX_PER_UNIT), Math.round(-pose.dy * PX_PER_UNIT));
  return shifted;
}

/** Death sequence, 8 steps across the 1.4 s die animation. Anim 'death'. */
export function buildBossDeathFrames(): Record<string, Pix[]> {
  return { death: DEATH_STEPS_MS.map(deathFrame) };
}
