import { Pix, RAMPS, type Ramp } from '../pixel/pix.js';

// Procedural pixel art for the gun turret. Presentation only (render/). Pure: no three, no DOM.
// Authored facing RIGHT. The root never flips: only the barrel aims.
// Frame bottom edge = ground line = group origin (hitbox bottom-centre).
// Layers are separate sprites so the dome can tilt and the barrel can aim (see turret-mesh.ts):
//   bags    40x32  sandbag ring, root-anchored
//   dome    40x32  riveted olive dome, anchored at its base pivot (frame row TURRET_DOME_PIVOT_Y)
//   glow    40x32  lamp and vision-slit overlay, same anchor as dome
//   barrel  22x10  twin cannon with muzzle brake, anchored at the breech (x 4, axis row 5)
//   flash   14x14  muzzle star, centred

export const TURRET_FW = 40;
export const TURRET_FH = 32;
/** Dome base pivot, frame row boundary. The dome tilts about it. */
export const TURRET_DOME_PIVOT_Y = 22;
/** Breech pivot (dome centre), frame boundary coords. The barrel aims about it. */
export const TURRET_BREECH = { x: 20, y: 11.5 } as const;
export const BARREL_FW = 22;
export const BARREL_FH = 10;
/** Breech anchor inside the barrel frame, boundary coords. Axis is row 5. */
export const BARREL_BREECH = { x: 4, y: 5 } as const;
export const FLASH_SIZE = 14;
/** Muzzle flash centre, px from the breech along the barrel. */
export const FLASH_REACH_PX = 17.5;

const OL = 0x120c14;
const OLIVE = RAMPS.olivePaint;
const SAND_A: Ramp = [0x3a2e3e, 0x6a5840, 0x8e7a4e, 0xb09a64, 0xd0bc86];
const SAND_B: Ramp = [0x342a3a, 0x5e4c3a, 0x7e6c46, 0x9e8858, 0xbca270];
const SAND_C: Ramp = [0x3e3446, 0x6e5c44, 0x968456, 0xb8a06a, 0xd8c492];
const SAND_SEAM: Ramp = [OL, 0x2a2430, 0x4a3e3c, 0x6a5a48, 0x8a7458];
const GUNM = RAMPS.gunmetal;
const STEEL = RAMPS.steel;
const RUST = RAMPS.rust;
const FIRE = RAMPS.fire;
const SCORCH: Ramp = [OL, 0x1c1e34, 0x22263a, 0x34343f, 0x4a4a52];
const LAMP_OFF: Ramp = [OL, 0x3a0a1e, 0x5a1424, 0x7a1a2a, 0x8a2430];
const HAZ_YELLOW = 0xf0c020;
const SLIT = 0x3a1a1c;
const RIVET_HI = 0xbcc470;
const RIVET_LO = 0x22263a;
const HALO_RED = 0xff3a2a;

// ---- helpers ----------------------------------------------------------------

function rivet(p: Pix, x: number, y: number): void {
  p.px(x, y, RIVET_HI);
  p.px(x, y + 1, RIVET_LO);
}

/** Alpha-blended filled ellipse (pixel centres inside rx, ry). Used for blur and halos. */
function ellipseAlpha(p: Pix, cx: number, cy: number, rx: number, ry: number, color: number, alpha: number): void {
  for (let y = Math.floor(cy - ry) - 1; y <= Math.ceil(cy + ry) + 1; y++) {
    for (let x = Math.floor(cx - rx) - 1; x <= Math.ceil(cx + rx) + 1; x++) {
      const nx = (x + 0.5 - cx) / rx;
      const ny = (y + 0.5 - cy) / ry;
      if (nx * nx + ny * ny <= 1) p.px(x, y, color, alpha);
    }
  }
}

/** Four-point star with a hot core. Used for muzzle flashes. */
export function starFlash(p: Pix, cx: number, cy: number, r: number): void {
  const k = r * 0.3;
  p.poly(
    [[cx, cy - r], [cx + k, cy - k], [cx + r, cy], [cx + k, cy + k], [cx, cy + r], [cx - k, cy + k], [cx - r, cy], [cx - k, cy - k]],
    FIRE,
    { shade: 2 },
  );
  p.poly(
    [[cx, cy - r * 0.55], [cx + k * 0.7, cy - k * 0.7], [cx + r * 0.55, cy], [cx + k * 0.7, cy + k * 0.7], [cx, cy + r * 0.55], [cx - k * 0.7, cy + k * 0.7], [cx - r * 0.55, cy], [cx - k * 0.7, cy - k * 0.7]],
    FIRE,
    { shade: 4 },
  );
  p.ellipse(cx, cy, r * 0.18, r * 0.18, [0xfff4a0], { dither: false });
}

// ---- sandbag ring -----------------------------------------------------------

/** One sandbag: dark seam underneath, then the bag. Each bag takes its own shade. */
function sandbag(p: Pix, cx: number, cy: number, rx: number, ry: number, ramp: Ramp): void {
  p.ellipse(cx, cy + 0.9, rx + 0.1, ry, SAND_SEAM, { dither: false });
  p.ellipse(cx, cy, rx, ry, ramp);
  p.px(Math.round(cx), Math.round(cy - ry + 0.7), ramp[4]); // tie-off highlight
}

const BAG_RAMPS: Ramp[] = [SAND_A, SAND_B, SAND_C];

function bagsFrame(): Pix {
  const p = new Pix(TURRET_FW, TURRET_FH);
  // back row, above the mid row
  const back: [number, number][] = [[6.2, 21.2], [12.6, 20.8], [19.0, 20.8], [25.4, 20.8], [31.8, 21.2]];
  // mid row, sagging
  const mid: [number, number][] = [[3.6, 25.0], [9.8, 24.7], [16.0, 24.6], [22.2, 24.6], [28.4, 24.7], [34.6, 25.0]];
  // front row, widest and lowest
  const front: [number, number][] = [[3.2, 28.4], [8.8, 28.7], [14.4, 28.8], [20.0, 28.8], [25.6, 28.8], [31.2, 28.7], [36.8, 28.4]];
  let i = 0;
  for (const [x, y] of back) sandbag(p, x, y, 3.3, 2.5, BAG_RAMPS[i++ % 3]);
  for (const [x, y] of mid) sandbag(p, x, y, 3.2, 2.6, BAG_RAMPS[i++ % 3]);
  for (const [x, y] of front) sandbag(p, x, y, 3.2, 2.6, BAG_RAMPS[i++ % 3]);
  // mud and grime, speckled with dirt ramp colours only
  p.noise(21, 0.05, RAMPS.dirt);
  // one tear
  p.line(15, 28, 15, 30, SAND_SEAM[1]);
  return p.outline();
}

// ---- dome -------------------------------------------------------------------

function hazardBand(p: Pix, x0: number, y0: number, x1: number, y1: number): void {
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (p.get(x, y)[3] === 0) continue;
      const stripe = (Math.floor((x + y) / 2) & 1) === 0;
      p.px(x, y, stripe ? HAZ_YELLOW : OL);
    }
  }
}

function domeFrame(): Pix {
  const p = new Pix(TURRET_FW, TURRET_FH);
  // main olive dome
  p.ellipse(20, 14.8, 10.4, 8.8, OLIVE);
  // lower skirt, one shade darker
  p.poly([[9.8, 19.6], [30.2, 19.6], [31.2, 23.4], [8.8, 23.4]], OLIVE, { shade: 1 });
  // hatch on top, right of centre
  p.ellipse(11, 10.4, 2.4, 1.6, GUNM);
  p.ellipse(11, 10.2, 1.8, 1.0, OLIVE);
  p.px(11, 9, RIVET_HI);
  // vision slit, dark, lit later by glow.ts
  p.rect(11, 15, 18, 1, OL);
  p.rect(12, 16, 16, 1, SLIT);
  // hazard stripe across the lower dome
  hazardBand(p, 11, 17, 29, 19);
  // riveted rim along the upper arc
  for (let i = 0; i < 7; i++) {
    const a = Math.PI * (1.08 + (i * 0.84) / 6);
    rivet(p, Math.round(20 + 9.0 * Math.cos(a)), Math.round(14.8 + 7.6 * Math.sin(a)));
  }
  // skirt bolts
  rivet(p, 11, 21);
  rivet(p, 29, 21);
  // rust runs and grime
  p.line(10, 14, 10, 18, RUST[2]);
  p.line(30, 13, 31, 17, RUST[1]);
  p.line(15, 7, 15, 9, RUST[1]);
  p.noise(31, 0.03, RUST);
  return p.outline();
}

function domeScorched(): Pix {
  const p = domeFrame();
  p.mapColors((c) => {
    const r = Math.round(((c >> 16) & 255) * 0.42);
    const g = Math.round(((c >> 8) & 255) * 0.42);
    const b = Math.round((c & 255) * 0.42);
    return (r << 16) | (g << 8) | b;
  });
  p.noise(7, 0.16, SCORCH);
  // blown rivets and a soot streak down the face
  p.line(14, 10, 16, 18, SCORCH[1]);
  p.line(24, 12, 26, 17, SCORCH[1]);
  return p;
}

// ---- lamp and vision slit (overlay) ------------------------------------------

function glowFrame(state: 'idle' | 'hot0' | 'hot1'): Pix {
  const p = new Pix(TURRET_FW, TURRET_FH);
  if (state === 'idle') {
    p.ellipse(15, 7.8, 1.6, 1.3, LAMP_OFF, { dither: false });
    return p;
  }
  if (state === 'hot1') ellipseAlpha(p, 15, 7.8, 2.8, 2.6, HALO_RED, 70);
  p.ellipse(15, 7.8, 1.6, 1.3, RAMPS.redGlow, { dither: false });
  p.px(15, 7, RAMPS.redGlow[4]);
  // slit burns
  const row = state === 'hot1' ? RAMPS.redGlow[3] : RAMPS.redGlow[2];
  p.rect(12, 16, 16, 1, row);
  if (state === 'hot1') p.rect(11, 15, 18, 1, RAMPS.redGlow[1]);
  return p;
}

// ---- barrel (twin cannon with muzzle brake) ----------------------------------

function barrelFrame(): Pix {
  const p = new Pix(BARREL_FW, BARREL_FH);
  // twin tubes
  p.capsule(4, 3.4, 17, 3.4, 1.5, 1.5, GUNM);
  p.capsule(4, 6.6, 17, 6.6, 1.5, 1.5, GUNM);
  p.line(5, 5, 17, 5, OL);
  // breech housing centred on the pivot
  p.ellipse(BARREL_BREECH.x, BARREL_BREECH.y, 3.2, 3.6, GUNM);
  // muzzle brake with two ports
  p.box(16, 1, 4, 8, STEEL);
  p.rect(17, 3, 2, 1, OL);
  p.rect(17, 6, 2, 1, OL);
  // bore
  p.rect(19, 4, 1, 2, OL);
  return p.outline();
}

// ---- muzzle flash -------------------------------------------------------------

function flashFrame(r: number): Pix {
  const p = new Pix(FLASH_SIZE, FLASH_SIZE);
  starFlash(p, FLASH_SIZE / 2, FLASH_SIZE / 2, r);
  return p;
}

// ---- public frame sets (one per sprite sheet) ----------------------------------

export function buildTurretBagsFrames(): Record<string, Pix[]> {
  const idle = bagsFrame();
  return { idle: [idle], hit: [idle.clone().tint(0xffffff, 0.85)] };
}

export function buildTurretDomeFrames(): Record<string, Pix[]> {
  const idle = domeFrame();
  return {
    idle: [idle],
    hit: [idle.clone().tint(0xffffff, 0.85)],
    scorch: [domeScorched()],
  };
}

export function buildTurretGlowFrames(): Record<string, Pix[]> {
  const idle = glowFrame('idle');
  const hot0 = glowFrame('hot0');
  const hot1 = glowFrame('hot1');
  return {
    idle: [idle],
    hot: [hot0, hot1],
    idleH: [idle.clone().tint(0xffffff, 0.85)],
    hotH: [hot0.clone().tint(0xffffff, 0.85), hot1.clone().tint(0xffffff, 0.85)],
  };
}

export function buildTurretBarrelFrames(): Record<string, Pix[]> {
  const idle = barrelFrame();
  return { idle: [idle], hit: [idle.clone().tint(0xffffff, 0.85)] };
}

export function buildTurretFlashFrames(): Record<string, Pix[]> {
  return { flash: [flashFrame(3.8), flashFrame(5.2), flashFrame(6.4)] };
}

// ---- composite (contact sheets, and a check on the aim transform) -------------

/**
 * Samples src into out with a rotation about a pivot. Mirrors what three.js does for
 * a child with scale.y = -1 under a rotated parent. Nearest-neighbour, alpha 0 skipped.
 * (ax, ay): anchor in src, boundary coords. (px, py): pivot in out, boundary coords.
 * theta: radians, CCW in y-up (the same sense as rotation.z).
 */
export function blitRotated(out: Pix, src: Pix, ax: number, ay: number, px: number, py: number, theta: number, mirror = false): void {
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  for (let Y = 0; Y < out.h; Y++) {
    for (let X = 0; X < out.w; X++) {
      const wx = X + 0.5 - px;
      const wy = -(Y + 0.5 - py);
      const lx = wx * c + wy * s;
      const ly = -wx * s + wy * c;
      const v = mirror ? -ly : ly;
      const sx = Math.floor(lx + ax);
      const sy = Math.floor(ay - v);
      if (sx < 0 || sy < 0 || sx >= src.w || sy >= src.h) continue;
      const i = (sy * src.w + sx) * 4;
      const a = src.data[i + 3];
      if (a === 0) continue;
      out.px(X, Y, (src.data[i] << 16) | (src.data[i + 1] << 8) | src.data[i + 2], a);
    }
  }
}

export interface TurretPose {
  /** World barrel angle, radians (0 = right, +PI/2 = up). */
  aim: number;
  /** Dome tilt about its base, radians (negative leans right). */
  tilt?: number;
  glow?: 'idle' | 'hot0' | 'hot1' | null;
  /** Muzzle flash frame 0..2, or -1 for none. */
  flash?: number;
  hit?: boolean;
  scorch?: boolean;
}

/** Assembles one turret frame in the same layer order as the runtime sprites. */
export function composeTurret(pose: TurretPose): Pix {
  const out = new Pix(TURRET_FW, TURRET_FH);
  const tilt = pose.tilt ?? 0;
  const hit = pose.hit ?? false;
  const dome = pose.scorch ? domeScorched() : domeFrame();
  if (hit) dome.tint(0xffffff, 0.85);
  const dpx = TURRET_BREECH.x;
  const dpy = TURRET_DOME_PIVOT_Y;

  blitRotated(out, dome, dpx, dpy, dpx, dpy, tilt);

  // bags sit above the dome, below the barrel
  const bags = bagsFrame();
  if (hit) bags.tint(0xffffff, 0.85);
  out.blit(bags, 0, 0);

  if (pose.glow) {
    const g = glowFrame(pose.glow);
    blitRotated(out, g, dpx, dpy, dpx, dpy, tilt);
  }

  // breech pivot after the dome tilt: the dome-space offset is (0, +up) in y-up, rotated by tilt
  const up = dpy - TURRET_BREECH.y;
  const bpx = dpx - up * Math.sin(tilt);
  const bpy = dpy - up * Math.cos(tilt);

  const barrel = barrelFrame();
  if (hit) barrel.tint(0xffffff, 0.85);
  const mirror = Math.cos(pose.aim) < 0;
  blitRotated(out, barrel, BARREL_BREECH.x, BARREL_BREECH.y, bpx, bpy, pose.aim, mirror);

  const flash = pose.flash ?? -1;
  if (flash >= 0) {
    const r = [3.8, 5.2, 6.4][Math.min(2, flash)];
    const fx = bpx + FLASH_REACH_PX * Math.cos(pose.aim);
    const fy = bpy - FLASH_REACH_PX * Math.sin(pose.aim);
    const star = new Pix(FLASH_SIZE, FLASH_SIZE);
    starFlash(star, FLASH_SIZE / 2, FLASH_SIZE / 2, r);
    out.blit(star, Math.round(fx - FLASH_SIZE / 2), Math.round(fy - FLASH_SIZE / 2));
  }
  return out;
}

const AIM_ROWS: [string, number][] = [
  ['aim-down-r', -0.6],
  ['aim-right', 0],
  ['aim-up-r', 0.8],
  ['aim-up', Math.PI / 2],
  ['aim-left', Math.PI],
];

/**
 * Assembled turret for contact sheets. Rows: five aim angles (down-right to left), telegraph,
 * fire (three flash frames), hit, and a death sequence (dome tilts, barrel droops, scorched).
 */
export function buildTurretCompositeFrames(): Record<string, Pix[]> {
  const out: Record<string, Pix[]> = {};
  for (const [name, aim] of AIM_ROWS) out[name] = [composeTurret({ aim })];
  out['telegraph'] = [composeTurret({ aim: 0.8, glow: 'hot0' }), composeTurret({ aim: 0.8, glow: 'hot1' })];
  out['fire'] = [0, 1, 2].map((f) => composeTurret({ aim: 0, glow: 'idle', flash: f }));
  out['hit'] = [composeTurret({ aim: 0.2, hit: true })];
  const baseAim = 0.8;
  out['die'] = [0, 0.33, 0.66, 1].map((k) => {
    const tilt = -0.35 * k;
    const rel = baseAim + (-0.5 - baseAim) * k;
    return composeTurret({ aim: tilt + rel, tilt, scorch: true, glow: null });
  });
  return out;
}
