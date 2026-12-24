import { Pix, RAMPS, type Ramp } from '../pixel/pix.js';
import { starFlash } from './turret-frames.js';

// Procedural pixel art for the gunship drone. Presentation only (render/). Pure: no three, no DOM.
// Authored facing RIGHT. Frames are DRONE_FW x DRONE_FH. Frame bottom edge = hitbox bottom = group origin.
// Layers (separate sprites, all anchored at the hull centre so the hull can bank and bob):
//   hull    44x28  gunmetal hull, ducts, accent panels, skids, underslung gun, camera housing
//   rotors  44x28  4-frame blur of the two ducted rotors
//   lights  44x28  red camera lens, telegraph charge, muzzle flash
//   nav     44x28  blinking nav light

export const DRONE_FW = 44;
export const DRONE_FH = 28;
/** Hull centre, frame boundary row. Sprites anchor here. */
export const DRONE_HULL_Y = 15;
/** Duct centres (boundary coords) and muzzle position. */
export const DRONE_DUCT_L = { x: 8, y: 12 } as const;
export const DRONE_DUCT_R = { x: 36, y: 12 } as const;
const DUCT_R = 4.8;
const DUCT_HOLE_R = 3.6;
const BLADE_R = 3.6;
export const DRONE_MUZZLE = { x: 20, y: 23.0 } as const;
export const DRONE_EYE = { x: 27.4, y: 16.6 } as const;
export const DRONE_NAV = { x: 22, y: 7.4 } as const;

const OL = 0x120c14;
const GUNM = RAMPS.gunmetal;
const DARK: Ramp = [OL, 0x1c1e34, 0x22263a, 0x30344e, 0x3a3e5a];
const ACCENT: Ramp = RAMPS.rust;
const LENS: Ramp = RAMPS.redGlow;
const FIRE = RAMPS.fire;
const RIVET_HI = 0xbcc470;
const RIVET_LO = 0x22263a;
const HALO_RED = 0xff3a2a;
const BLADE = 0xb0b8c4;
const BLUR = 0x7a8294;
const DISC = 0x161828;

function rivet(p: Pix, x: number, y: number): void {
  p.px(x, y, RIVET_HI);
  p.px(x, y + 1, RIVET_LO);
}

/** Alpha-blended filled ellipse. Used for blur discs and halos. */
function ellipseAlpha(p: Pix, cx: number, cy: number, rx: number, ry: number, color: number, alpha: number): void {
  for (let y = Math.floor(cy - ry) - 1; y <= Math.ceil(cy + ry) + 1; y++) {
    for (let x = Math.floor(cx - rx) - 1; x <= Math.ceil(cx + rx) + 1; x++) {
      const nx = (x + 0.5 - cx) / rx;
      const ny = (y + 0.5 - cy) / ry;
      if (nx * nx + ny * ny <= 1) p.px(x, y, color, alpha);
    }
  }
}

/** Duct: a tube ring around a transparent hole. The outline pass later rims the hole. */
function duct(p: Pix, cx: number, cy: number): void {
  p.ellipse(cx, cy, DUCT_R, DUCT_R, GUNM);
  // clear the hole; the outline pass rims it
  for (let y = Math.floor(cy - DUCT_HOLE_R) - 1; y <= Math.ceil(cy + DUCT_HOLE_R) + 1; y++) {
    for (let x = Math.floor(cx - DUCT_HOLE_R) - 1; x <= Math.ceil(cx + DUCT_HOLE_R) + 1; x++) {
      const nx = (x + 0.5 - cx) / DUCT_HOLE_R;
      const ny = (y + 0.5 - cy) / DUCT_HOLE_R;
      if (nx * nx + ny * ny <= 1) p.data[(y * p.w + x) * 4 + 3] = 0;
    }
  }
  // lit upper lip
  p.px(Math.round(cx - 2), Math.round(cy - 3), GUNM[4]);
  p.px(Math.round(cx - 1), Math.round(cy - 3), GUNM[4]);
  p.px(Math.round(cx), Math.round(cy - 3), GUNM[3]);
}

// ---- hull ---------------------------------------------------------------------

function hullFrame(): Pix {
  const p = new Pix(DRONE_FW, DRONE_FH);

  // pylons from hull to ducts
  p.capsule(14, 14, DRONE_DUCT_L.x + 3, DRONE_DUCT_L.y + 1, 1.1, 1.1, DARK);
  p.capsule(30, 14, DRONE_DUCT_R.x - 3, DRONE_DUCT_R.y + 1, 1.1, 1.1, DARK);
  duct(p, DRONE_DUCT_L.x, DRONE_DUCT_L.y);
  duct(p, DRONE_DUCT_R.x, DRONE_DUCT_R.y);

  // rounded gunmetal hull and cowl ridge
  p.capsule(13, DRONE_HULL_Y, 31, DRONE_HULL_Y, 4.6, 4.2, GUNM);
  p.ellipse(22, 11.2, 6.4, 3.4, GUNM);
  // pointed nose wedge: the drone faces right
  p.poly([[31, 12.4], [38.4, DRONE_HULL_Y], [31, 18.2]], GUNM);
  p.line(32, 15, 37, 15, OL);

  // orange accent panels with seams
  p.poly([[25.5, 12.6], [30.6, 13.4], [30.6, 17.6], [25.5, 17.8]], ACCENT);
  p.poly([[13.4, 13.4], [18.5, 12.6], [18.5, 17.8], [13.4, 17.6]], ACCENT);
  p.line(18, 12, 18, 18, OL);
  p.line(25, 12, 25, 18, OL);
  p.line(14, 18, 30, 18, OL);
  rivet(p, 16, 15);
  rivet(p, 21, 14);
  rivet(p, 33, 15);

  // camera housing: dark ring around the lens
  p.ellipse(DRONE_EYE.x, DRONE_EYE.y, 3.6, 3.4, DARK);

  // underslung gun: mount, then a barrel pointing down
  p.ellipse(20, 19.6, 2.6, 2.0, GUNM);
  p.capsule(20, 20.6, DRONE_MUZZLE.x, DRONE_MUZZLE.y, 1.1, 0.9, DARK);

  // landing skids and struts
  p.capsule(9, 25, 35, 25, 0.9, 0.9, DARK);
  p.capsule(15, 19, 11, 25, 0.7, 0.7, GUNM);
  p.capsule(29, 19, 33, 25, 0.7, 0.7, GUNM);

  return p.outline();
}

// ---- rotors (blur) ---------------------------------------------------------------

function rotorFrame(phase: number): Pix {
  const p = new Pix(DRONE_FW, DRONE_FH);
  const c = Math.cos(phase);
  const s = Math.sin(phase);
  for (const d of [DRONE_DUCT_L, DRONE_DUCT_R]) {
    // dark blur disc inside the duct, then a faint lighter band, then bright blades
    ellipseAlpha(p, d.x, d.y, DUCT_HOLE_R, DUCT_HOLE_R, DISC, 200);
    ellipseAlpha(p, d.x, d.y, DUCT_HOLE_R - 1, DUCT_HOLE_R - 1, BLUR, 70);
    // two blades, opposite each other, sweeping through the phase
    p.line(
      Math.round(d.x - BLADE_R * c),
      Math.round(d.y - BLADE_R * s),
      Math.round(d.x + BLADE_R * c),
      Math.round(d.y + BLADE_R * s),
      BLADE,
    );
  }
  return p;
}

// ---- lights -----------------------------------------------------------------------

function lensGlint(p: Pix): void {
  p.px(DRONE_EYE.x - 1.4, DRONE_EYE.y - 1.2, 0xfff4f0);
  p.px(DRONE_EYE.x - 0.6, DRONE_EYE.y - 1.6, 0xffd0a0);
}

function lightsFrame(state: 'idle' | 'tele0' | 'tele1' | 'fire0' | 'fire1' | 'fire2'): Pix {
  const p = new Pix(DRONE_FW, DRONE_FH);
  if (state === 'idle') {
    p.ellipse(DRONE_EYE.x, DRONE_EYE.y, 2.4, 2.4, LENS);
    lensGlint(p);
    return p;
  }
  if (state.startsWith('tele')) {
    if (state === 'tele1') ellipseAlpha(p, DRONE_EYE.x, DRONE_EYE.y, 4.2, 4.2, HALO_RED, 80);
    p.ellipse(DRONE_EYE.x, DRONE_EYE.y, 2.8, 2.8, FIRE);
    lensGlint(p);
    // gun charge ring around the muzzle
    ellipseAlpha(p, DRONE_MUZZLE.x, DRONE_MUZZLE.y + 0.6, 1.8, 1.2, HALO_RED, state === 'tele1' ? 200 : 110);
    p.px(DRONE_MUZZLE.x, DRONE_MUZZLE.y, FIRE[4]);
    return p;
  }
  // muzzle flash: star just below the barrel
  p.ellipse(DRONE_EYE.x, DRONE_EYE.y, 2.4, 2.4, LENS);
  lensGlint(p);
  const r = state === 'fire0' ? 2.2 : state === 'fire1' ? 3.0 : 3.6;
  starFlash(p, DRONE_MUZZLE.x, DRONE_MUZZLE.y + 1.9, r);
  return p;
}

function navFrame(on: boolean): Pix {
  const p = new Pix(DRONE_FW, DRONE_FH);
  if (!on) return p;
  ellipseAlpha(p, DRONE_NAV.x, DRONE_NAV.y, 2.4, 2.4, HALO_RED, 90);
  p.px(DRONE_NAV.x, DRONE_NAV.y, 0xff8a8a);
  p.px(DRONE_NAV.x, DRONE_NAV.y + 1, 0xff3a3a);
  return p;
}

// ---- public frame sets (one per sprite sheet) ---------------------------------------

export function buildDroneHullFrames(): Record<string, Pix[]> {
  const idle = hullFrame();
  return { idle: [idle], hit: [idle.clone().tint(0xffffff, 0.85)] };
}

export function buildDroneRotorFrames(): Record<string, Pix[]> {
  // four phases at 45 degrees: a blur cycle
  const phases = [0, Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4];
  const spin = phases.map((ph) => rotorFrame(ph));
  return {
    spin,
    spinH: spin.map((f) => f.clone().tint(0xffffff, 0.85)),
  };
}

export function buildDroneLightFrames(): Record<string, Pix[]> {
  const idle = lightsFrame('idle');
  const tele = [lightsFrame('tele0'), lightsFrame('tele1')];
  const fire = [lightsFrame('fire0'), lightsFrame('fire1'), lightsFrame('fire2')];
  return {
    idle: [idle],
    tele,
    fire,
    idleH: [idle.clone().tint(0xffffff, 0.85)],
    teleH: tele.map((f) => f.clone().tint(0xffffff, 0.85)),
    fireH: fire.map((f) => f.clone().tint(0xffffff, 0.85)),
  };
}

export function buildDroneNavFrames(): Record<string, Pix[]> {
  return { blink: [navFrame(true), navFrame(false)] };
}

// ---- composite (contact sheets) -----------------------------------------------------

/** Assembles one drone frame in runtime layer order. Bank is not applied here. */
export function composeDrone(opts: {
  rotor?: number;
  light: 'idle' | 'tele0' | 'tele1' | 'fire0' | 'fire1' | 'fire2';
  nav?: boolean;
  hit?: boolean;
}): Pix {
  const out = new Pix(DRONE_FW, DRONE_FH);
  const hull = hullFrame();
  const rotor = rotorFrame([0, Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4][(opts.rotor ?? 0) & 3]);
  const lights = lightsFrame(opts.light);
  const nav = navFrame(opts.nav ?? true);
  if (opts.hit) {
    hull.tint(0xffffff, 0.85);
    lights.tint(0xffffff, 0.85);
  }
  out.blit(hull, 0, 0);
  out.blit(rotor, 0, 0);
  out.blit(lights, 0, 0);
  out.blit(nav, 0, 0);
  return out;
}

/** Assembled drone for contact sheets: idle, four rotor phases, telegraph, fire, hit. */
export function buildDroneCompositeFrames(): Record<string, Pix[]> {
  return {
    idle: [composeDrone({ light: 'idle' })],
    spin: [0, 1, 2, 3].map((rotor) => composeDrone({ rotor, light: 'idle' })),
    tele: [composeDrone({ light: 'tele0' }), composeDrone({ light: 'tele1', nav: false })],
    fire: [composeDrone({ light: 'fire0' }), composeDrone({ light: 'fire1' }), composeDrone({ light: 'fire2' })],
    hit: [composeDrone({ light: 'idle', hit: true })],
  };
}
