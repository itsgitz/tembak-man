// Mid-boss sprite frames. Pure pixel code: no three, no DOM.
// Frame 55x45 px (about 3.4 x 2.8 units), authored facing RIGHT, bottom-centre on the ground line.
// Two original designs: celeng (armoured wild boar with a back mortar) and bajaj (armoured three-wheeler with a roof gun).

import { Pix, RAMPS, type Ramp } from '../pixel/pix.js';
import type { MidBossKind } from '../../mid-bosses.js';

export const MID_BOSS_FW = 55;
export const MID_BOSS_FH = 45;
/** Ground baseline row (y grows down). */
const GROUND = 43;
const OL = 0x120c14;

const HIDE: Ramp = [0x2a1614, 0x42221c, 0x5e3022, 0x7e442c, 0xa05c3a];
const HIDE_DK: Ramp = [0x160c0e, 0x261412, 0x3a1e18, 0x502c20, 0x663c28];
const HIDE_DMG: Ramp = [0x201214, 0x361c18, 0x4e2a20, 0x6a3e2a, 0x865436];
const PLATE: Ramp = RAMPS.steel;
const PLATE_DK: Ramp = [0x141824, 0x252b3e, 0x39445a, 0x505e7a, 0x6c7e9e];
const RUST: Ramp = RAMPS.rust;
const TUSK: Ramp = RAMPS.bone;
const TUBE: Ramp = RAMPS.gunmetal;
const DUST: Ramp = RAMPS.sand;
const FIRE: Ramp = RAMPS.fire;
const RED: Ramp = RAMPS.redGlow;
const SMOKE: Ramp = [0x1a1c26, 0x30343e, 0x4c5260, 0x7a8090, 0xb0b6c0];

const ORANGE: Ramp = [0x4a1608, 0x8a2c0a, 0xc84e10, 0xf07e1c, 0xffb84a];
const ORANGE_DMG: Ramp = [0x321008, 0x621e08, 0x92340c, 0xb85418, 0xd88438];
const BLUE: Ramp = [0x0a2240, 0x103c68, 0x186098, 0x2e8cc8, 0x7ac4f0];
const BLUE_DMG: Ramp = [0x081a30, 0x0c2e50, 0x124a76, 0x226e9c, 0x5ca4c8];
const TYRE: Ramp = [OL, 0x14161c, 0x22262e, 0x363c48];
const GLASS: Ramp = [0x0a1424, 0x10243c, 0x183a5c, 0x2a5a86, 0x5a94bc];
const LAMP: Ramp = [0x5a3a12, 0xb07a22, 0xf0c040, 0xfff0a0];
const LAMP_HOT: Ramp = [0xffe080, 0xfff4c0, 0xffffff, 0xffffff, 0xffffff];
const TAIL: Ramp = [0x4a0a0e, 0x8a1218, 0xd02424, 0xff5a40];
const WHITE = 0xf4f0e0;

interface CelengPose {
  step: number; // leg swing px
  headDx: number;
  headDy: number;
  tubeAngle: number; // radians above horizontal
  spark: number; // 0..3
  dust: number; // 0..3
  breath: number; // 0..2
  flash: number; // 0..2
  smoke: number; // 0..2
  scrape: number; // front hoof lift px
}

const CELENG_IDLE: CelengPose = {
  step: 0, headDx: 0, headDy: 0, tubeAngle: 0.95, spark: 0, dust: 0, breath: 0, flash: 0, smoke: 0, scrape: 0,
};

function celengLeg(p: Pix, hipX: number, footX: number, ramp: Ramp, lift = 0): void {
  const hipY = 32;
  const footY = GROUND - lift;
  p.capsule(hipX, hipY, footX, footY - 2.5, 4.0, 3.0, ramp);
  // hoof: dark block at the foot, slightly forward
  p.ellipse(footX + 1.4, footY - 1.2, 3.6, 2.4, [OL, 0x1e1618, 0x30241e, 0x4a382c]);
  p.rect(Math.round(footX - 1), Math.round(footY - 1), 5, 2, 0x1c1414);
}

function drawCeleng(q: CelengPose, dmg: boolean): Pix {
  const p = new Pix(MID_BOSS_FW, MID_BOSS_FH);
  const hide = dmg ? HIDE_DMG : HIDE;
  const bob = Math.round(q.breath);
  const bodyY = bob;
  const s = q.step;

  // dust behind the rear hoof
  if (q.dust > 0) {
    const d = q.dust;
    p.ellipse(9 - d * 0.5, GROUND - 1, 2.5 + d * 0.5, 2 + d * 0.4, DUST);
    p.ellipse(13 - d * 0.6, GROUND - 2, 2 + d * 0.3, 1.5 + d * 0.3, DUST);
  }

  // far legs (darker)
  celengLeg(p, 33, 31 - s, HIDE_DK, s > 0 ? s : 0);
  celengLeg(p, 17, 15 + s, HIDE_DK, s < 0 ? -s : 0);

  // tail: curled tuft at the rear
  p.capsule(12, 25 + bodyY, 7, 21 + bodyY, 2.0, 1.4, hide);
  p.ellipse(6, 20 + bodyY, 2.6, 2.4, HIDE_DK);
  p.px(6, 17 + bodyY, hide[4]);

  // body: heavy barrel torso, fuller at the shoulders
  p.ellipse(27, 27 + bodyY, 17, 11, hide);
  p.poly(
    [[34, 17 + bodyY], [40, 20 + bodyY], [44, 27 + bodyY], [38, 30 + bodyY], [30, 25 + bodyY]],
    hide,
  );
  // dark belly and bristly back mane
  p.poly([[13, 31 + bodyY], [39, 32 + bodyY], [36, 36 + bodyY], [16, 36 + bodyY]], hide, { shade: 1 });
  for (let x = 13; x <= 36; x += 4) {
    const h = 2.5 + ((x * 3) % 3);
    p.poly([[x, 18 + bodyY], [x + 1.5, 18 + bodyY - h], [x + 3, 18 + bodyY]], hide, { shade: 0 });
  }

  // charge speed streaks behind the boar
  if (q.headDy >= 5) {
    p.rect(2, 18, 6, 1, 0xf0dc98);
    p.rect(2, 22, 7, 1, 0xc8ad6a);
    p.rect(3, 26, 5, 1, 0xf0dc98);
    p.rect(2, 30, 6, 1, 0xc8ad6a);
  }

  // steel armour plates bolted on the flank (damaged: one torn corner, cracks and rust)
  if (!dmg) {
    p.poly([[13, 20 + bodyY], [33, 18 + bodyY], [36, 25 + bodyY], [30, 31 + bodyY], [14, 30 + bodyY]], PLATE);
    p.line(14, 21 + bodyY, 32, 19 + bodyY, PLATE[4]);
    p.line(15, 29 + bodyY, 29, 30 + bodyY, PLATE_DK[1]);
    p.line(23, 19 + bodyY, 24, 30 + bodyY, PLATE_DK[2]);
    for (const [rx, ry] of [[16, 22], [28, 21], [17, 28], [27, 29]]) {
      p.px(rx, ry + bodyY, PLATE[4]);
      p.px(rx + 1, ry + 1 + bodyY, PLATE_DK[1]);
    }
    // shoulder plate near the head
    p.poly([[35, 19 + bodyY], [41, 22 + bodyY], [39, 29 + bodyY], [34, 27 + bodyY]], PLATE_DK);
    p.line(35, 20 + bodyY, 40, 23 + bodyY, PLATE[3]);
    p.px(37, 23 + bodyY, PLATE[4]);
    p.px(38, 26 + bodyY, PLATE_DK[0]);
  } else {
    // damaged: plate cracked, a corner gone, rust showing
    p.poly([[13, 21 + bodyY], [31, 18 + bodyY], [34, 24 + bodyY], [27, 28 + bodyY], [14, 30 + bodyY]], PLATE_DK);
    p.poly([[30, 29 + bodyY], [36, 25 + bodyY], [33, 32 + bodyY]], RUST);
    p.line(15, 22 + bodyY, 29, 19 + bodyY, PLATE[3]);
    p.line(20, 20 + bodyY, 22, 29 + bodyY, OL);
    p.line(22, 29 + bodyY, 27, 27 + bodyY, OL);
    p.ellipse(18, 25 + bodyY, 2.4, 1.8, RUST);
    p.ellipse(29, 23 + bodyY, 2, 1.5, [OL, 0x1a1020, 0x2e2436, 0x3e3040]);
    p.poly([[35, 21 + bodyY], [40, 23 + bodyY], [38, 28 + bodyY], [34, 27 + bodyY]], RUST);
    p.px(36, 24 + bodyY, RUST[3]);
    p.px(37, 23 + bodyY, RUST[4]);
    p.line(31, 20 + bodyY, 35, 17 + bodyY, OL);
  }

  // near legs
  celengLeg(p, 36, 38 + s, hide, q.scrape > 0 && s > 0 ? q.scrape : (s < 0 ? -s : 0));
  celengLeg(p, 20, 19 - s, hide, s > 0 ? s : 0);

  // head: skull, snout, ear, tusk and angry eye; lowered and forward on the charge wind-up
  const hx = 39 + q.headDx;
  const hy = 26 + mathRound(bodyY * 0.5) + q.headDy;
  p.ellipse(hx, hy, 7.6, 7.2, hide);
  // ear
  p.poly([[hx - 4, hy - 6], [hx - 2, hy - 11], [hx + 1, hy - 6]], HIDE_DK);
  p.px(hx - 2, hy - 8, hide[4]);
  // snout: squared off, with a dark nose disc
  p.capsule(hx + 4, hy + 2.5, hx + 8.0, hy + 3.5, 4.2, 3.4, hide);
  p.ellipse(hx + 9.4, hy + 3.6, 2.0, 2.6, [0x2a1618, 0x3c1e1c, 0x502a22]);
  p.px(Math.round(hx + 9.2), Math.round(hy + 2), 0x6a3a2c);
  // mouth line
  p.line(hx + 4, hy + 6, hx + 8.4, hy + 6.4, OL);
  // tusks: one big near tusk curving up, one smaller behind
  p.capsule(hx + 6.4, hy + 6, hx + 9.2, hy - 2, 1.8, 0.7, TUSK);
  p.px(Math.round(hx + 9.2), Math.round(hy - 3), TUSK[4]);
  p.capsule(hx + 2.6, hy + 6, hx + 4.4, hy + 1, 1.3, 0.5, TUSK);
  p.px(Math.round(hx + 4.4), Math.round(hy), TUSK[3]);
  // eye: glowing ember under a heavy steel brow
  p.rect(Math.round(hx + 1), Math.round(hy - 3), 4, 2, PLATE_DK[1]);
  p.px(Math.round(hx + 2), Math.round(hy - 1), dmg ? 0xff4020 : 0xffb020);
  p.px(Math.round(hx + 3), Math.round(hy - 1), 0xfff0a0);
  p.px(Math.round(hx + 2), Math.round(hy - 2), 0x7a1a10);

  // mortars on the back: a short steel tube angled up, with a base ring
  const mx = 25;
  const my = 18 + bodyY;
  p.ellipse(mx, my + 1, 6.2, 2.8, TUBE);
  p.ellipse(mx, my, 4.6, 1.8, PLATE_DK);
  p.rect(mx - 1, my - 2, 3, 3, PLATE[3]);
  const dx = Math.cos(q.tubeAngle) * 10;
  const dy = -Math.sin(q.tubeAngle) * 10;
  p.capsule(mx - 1, my - 1, mx - 1 + dx, my - 1 + dy, 2.8, 2.2, TUBE);
  p.line(mx, my, mx + dx, my + dy, PLATE[2]);
  const tx = mx - 1 + dx;
  const ty = my - 1 + dy;
  p.ellipse(tx, ty, 2.4, 2.2, [OL, 0x14161e, 0x242a36, 0x3a4452]);
  p.ellipse(tx, ty, 1.5, 1.4, [OL, 0x0e0c12]);
  if (q.spark > 0) {
    const sr = 1.0 + q.spark * 0.8;
    p.ellipse(tx, ty - 1, sr + 1.2, sr + 1.0, RED);
    p.ellipse(tx, ty - 1, sr, sr * 0.85, FIRE);
    p.ellipse(tx, ty - 1, sr * 0.45, sr * 0.4, [0xfff4a0]);
    p.px(Math.round(tx + 2), Math.round(ty - 3), 0xffd040);
    p.px(Math.round(tx - 2), Math.round(ty - 2), 0xffa020);
  }
  if (q.flash > 0) {
    // mortar fires: burst of flame and smoke at the tube mouth
    if (q.flash === 1) {
      p.ellipse(tx + 2, ty - 2, 5.5, 4.5, RED);
      p.ellipse(tx + 2, ty - 2, 3.8, 3.0, FIRE);
      p.ellipse(tx + 3, ty - 2, 1.6, 1.3, [0xfff4a0]);
      p.px(Math.round(tx + 6), Math.round(ty - 6), 0xffd040);
    } else {
      p.ellipse(tx + 2, ty - 3, 4.0, 3.4, SMOKE);
      p.ellipse(tx + 4, ty - 5, 2.8, 2.2, SMOKE);
      p.ellipse(tx - 1, ty - 2, 2.4, 2.0, [0x4c5260, 0x7a8090]);
    }
  }

  // dust kicked up by the scraping front hoof (drawn in front of the head)
  if (q.dust > 0) {
    const d = q.dust;
    p.ellipse(45 + d * 0.6, GROUND - 1 - q.scrape * 0.4, 2.0 + d * 0.35, 1.7 + d * 0.3, DUST);
    p.ellipse(48 + d * 0.4, GROUND - 3 - d, 1.4 + d * 0.25, 1.3 + d * 0.25, DUST);
  }

  // recover: panting open mouth, hanging tongue, sweat and big breath clouds
  if (q.smoke > 0) {
    const s = q.smoke;
    // open mouth gap and tongue lolling out
    p.rect(Math.round(hx + 4), Math.round(hy + 5), 5, 2, 0x2a0c14);
    p.capsule(hx + 7, hy + 7, hx + 9, hy + 10, 1.2, 0.9, [0x7a1830, 0xa8283a, 0xd04850]);
    p.px(Math.round(hx + 9), Math.round(hy + 10), 0xf08088);
    // breath puffs drifting up from the snout
    p.ellipse(hx + 7, hy + 5, 2.2 + s * 0.5, 1.8 + s * 0.4, SMOKE);
    p.ellipse(hx + 8, hy - 3 - s, 1.9 + s * 0.4, 1.5 + s * 0.3, [0x4c5260, 0x7a8090, 0xb0b6c0]);
    p.ellipse(hx + 6, hy - 7 - s, 1.3 + s * 0.3, 1.1 + s * 0.25, [0x7a8090, 0xb0b6c0]);
    // sweat drops and a bright tired eye
    p.px(Math.round(hx - 3), Math.round(hy - 8), 0x8ed0f6);
    p.px(Math.round(hx - 3), Math.round(hy - 7), 0x2e8cc8);
    p.px(Math.round(hx - 4), Math.round(hy - 6), 0x186098);
    p.px(Math.round(hx + 2), Math.round(hy - 1), 0xb0b0c0);
  }

  // scrape lines under the front hoof on the charge wind-up
  if (q.scrape > 0) {
    p.line(40, GROUND, 46, GROUND - q.scrape, 0x8a6a3a);
    p.px(42, GROUND - 1, 0xc8a060);
  }

  if (dmg) {
    // scorch marks and a broken plate edge stay in the palette
    p.ellipse(15, 35 + bodyY, 3, 1.8, [OL, 0x1a1020, 0x2e2436, 0x3e3040]);
  }
  return p.outline(OL);
}

function mathRound(v: number): number {
  return v < 0 ? -Math.round(-v) : Math.round(v);
}

interface BajajPose {
  wheelStep: number; // 0..3 rotation step
  bodyDx: number;
  bodyDy: number;
  headlight: number; // 0 off, 1 on, 2 bright, 3 flash
  gunLift: number; // 0..2 px
  gunGlow: number; // 0..3
  flash: number; // 0..2 muzzle flash
  smoke: number; // 0..3
  lean: number; // speed lines / tilt
}

const BAJAJ_IDLE: BajajPose = {
  wheelStep: 0, bodyDx: 0, bodyDy: 0, headlight: 1, gunLift: 0, gunGlow: 0, flash: 0, smoke: 0, lean: 0,
};

function wheel(p: Pix, cx: number, cy: number, r: number, step: number, far = false): void {
  p.ellipse(cx, cy, r, r, far ? [OL, 0x101218, 0x1a1e26, 0x282e38] : TYRE);
  p.ellipse(cx, cy, r * 0.58, r * 0.58, PLATE_DK);
  p.ellipse(cx, cy, r * 0.42, r * 0.42, PLATE);
  const a0 = (step * Math.PI) / 4;
  for (let k = 0; k < 4; k++) {
    const a = a0 + (k * Math.PI) / 2;
    const sx0 = Math.round(cx + Math.cos(a) * r * 0.18);
    const sy0 = Math.round(cy + Math.sin(a) * r * 0.18);
    const sx1 = Math.round(cx + Math.cos(a) * r * 0.72);
    const sy1 = Math.round(cy + Math.sin(a) * r * 0.72);
    p.line(sx0, sy0, sx1, sy1, OL);
    p.line(sx0 + 1, sy0, sx1 + 1, sy1, PLATE[4]);
    p.line(sx0, sy0 + 1, sx1, sy1 + 1, PLATE[2]);
  }
  p.ellipse(cx, cy, r * 0.22, r * 0.22, [OL, 0x2a3044, 0x7a8294]);
  p.px(Math.round(cx), Math.round(cy), 0xe6ecf2);
  // tread notches and bright rim lugs that turn with the wheel
  for (let k = 0; k < 8; k++) {
    const a = a0 + (k * Math.PI) / 4;
    const tx = Math.round(cx + Math.cos(a) * (r - 1.1));
    const ty = Math.round(cy + Math.sin(a) * (r - 1.1));
    p.rect(tx, ty, 2, 2, 0x0a0c12);
    if (k % 2 === 0) p.px(Math.round(cx + Math.cos(a) * (r - 0.4)), Math.round(cy + Math.sin(a) * (r - 0.4)), PLATE[3]);
  }
}

/** Clears an area to transparent (a real hole in a damaged sprite). */
function clearRect(p: Pix, x: number, y: number, w: number, h: number): void {
  for (let yy = Math.max(0, y); yy < Math.min(p.h, y + h); yy++) {
    for (let xx = Math.max(0, x); xx < Math.min(p.w, x + w); xx++) {
      if (xx >= p.w || yy >= p.h) continue;
      p.data[(yy * p.w + xx) * 4 + 3] = 0;
    }
  }
}

function drawBajaj(q: BajajPose, dmg: boolean): Pix {
  const p = new Pix(MID_BOSS_FW, MID_BOSS_FH);
  const orange = dmg ? ORANGE_DMG : ORANGE;
  const blue = dmg ? BLUE_DMG : BLUE;
  const bx = q.bodyDx;
  const by = q.bodyDy;

  // speed lines behind when charging
  if (q.lean > 0) {
    for (let i = 0; i < q.lean; i++) {
      const y = 18 + i * 8;
      p.rect(2 + (i % 2), y, 6 - i, 1, 0xffc060);
      p.rect(2 + (i % 2), y + 1, 4, 1, 0x9a340c);
    }
  }

  // exhaust smoke behind the cabin
  if (q.smoke > 0) {
    const s = q.smoke;
    p.ellipse(9 - s * 0.4, 26 - s * 1.5, 2.0 + s * 0.4, 1.7 + s * 0.35, SMOKE);
    p.ellipse(7 - s * 0.3, 21 - s * 1.5, 1.6 + s * 0.3, 1.4 + s * 0.25, [0x4c5260, 0x7a8090, 0xb0b6c0]);
    p.ellipse(10, 22 - s * 0.8, 1.4 + s * 0.2, 1.2 + s * 0.2, [0x30343e, 0x4c5260]);
  }

  // far wheels (rear pair peeks out behind the body)
  wheel(p, 17 + bx, GROUND - 5, 5.2, q.wheelStep, true);

  // body shell: orange auto-rickshaw, blue roof and lower skirt
  const ox = (x: number) => x + bx;
  const oy = (y: number) => y + by;
  // lower blue chassis
  p.poly(
    [[ox(10), oy(29)], [ox(44), oy(29)], [ox(48), oy(32)], [ox(42), oy(35)], [ox(9), oy(35)], [ox(7), oy(32)]],
    blue,
  );
  // orange cabin and bonnet
  p.poly(
    [[ox(9), oy(21)], [ox(12), oy(14)], [ox(30), oy(13)], [ox(36), oy(14)], [ox(44), oy(22)],
      [ox(48), oy(25)], [ox(48), oy(30)], [ox(9), oy(30)]],
    orange,
  );
  // curved blue roof canopy
  p.poly(
    [[ox(10), oy(15)], [ox(14), oy(10)], [ox(32), oy(9)], [ox(37), oy(12)], [ox(35), oy(14)], [ox(13), oy(15)]],
    blue,
  );
  p.line(ox(14), oy(10), ox(32), oy(9), blue[4]);
  p.line(ox(13), oy(15), ox(36), oy(14), blue[1]);
  // orange divider stripe and door seam
  p.line(ox(10), oy(22), ox(44), oy(22), orange[4]);
  p.line(ox(28), oy(15), ox(29), oy(30), orange[0]);
  p.line(ox(30), oy(15), ox(31), oy(30), orange[3]);
  // lower blue stripe and step
  p.rect(ox(10), oy(31), 33, 2, blue[2]);
  p.rect(ox(11), oy(33), 5, 2, PLATE_DK[2]);
  // windscreen
  p.poly([[ox(33), oy(16)], [ox(40), oy(17)], [ox(43), oy(22)], [ox(34), oy(22)]], GLASS);
  p.line(ox(34), oy(17), ox(40), oy(17), GLASS[4]);
  p.line(ox(36), oy(18), ox(39), oy(21), GLASS[3]);
  // rear window
  p.poly([[ox(14), oy(17)], [ox(22), oy(16)], [ox(22), oy(21)], [ox(14), oy(21)]], GLASS);
  p.line(ox(15), oy(18), ox(21), oy(17), GLASS[3]);
  // side mirror
  p.rect(ox(44), oy(19), 2, 3, PLATE_DK[2]);
  p.px(ox(46), oy(19), PLATE[4]);
  // rear tail lamp and bumper
  p.rect(ox(8), oy(26), 2, 3, dmg ? RUST[2] : TAIL[2]);
  p.px(ox(8), oy(26), dmg ? RUST[3] : TAIL[4] ?? 0xff5a40);
  p.rect(ox(46), oy(30), 4, 2, PLATE_DK[2]);

  // headlight at the nose (flashes during the charge wind-up)
  if (q.headlight > 0) {
    const lampRamp = q.headlight >= 2 ? LAMP_HOT : LAMP;
    p.ellipse(ox(47.5), oy(26), 3.0, 3.4, lampRamp);
    p.ellipse(ox(47.5), oy(26), 1.6, 1.9, q.headlight >= 2 ? [WHITE] : [0xfff4c0]);
    if (q.headlight >= 2) {
      // bright beam ahead of the vehicle
      const beamEnd = Math.min(52, ox(54));
      p.poly(
        [[ox(50), oy(23)], [beamEnd, oy(20)], [beamEnd, oy(32)], [ox(50), oy(29)]],
        [0xfff4c0, 0xffe080, 0xffb840, 0xff8a20],
        { shade: q.headlight >= 3 ? 3 : 2 },
      );
      p.rect(ox(50), oy(25), Math.max(0, beamEnd - Math.round(ox(50)) + 1), 2, 0xffe080);
    }
  } else {
    p.ellipse(ox(47.5), oy(26), 2.6, 3.0, [OL, 0x2a2418, 0x4a3c20, 0x6a5a2a]);
  }

  // roof gun mount (rises and glows on the burst wind-up)
  const gy = 8 - q.gunLift + by;
  const gx = 25 + bx;
  p.rect(gx - 4, gy + 2, 9, 4, PLATE_DK[2]);
  p.rect(gx - 3, gy + 1, 7, 2, PLATE[3]);
  p.capsule(gx + 2, gy, gx + 12, gy, 2.0, 1.6, TUBE);
  p.line(gx + 2, gy - 1, gx + 11, gy - 1, PLATE[3]);
  p.ellipse(gx + 12, gy, 1.9, 1.7, PLATE_DK);
  p.px(gx + 12, gy, 0x0e1016);
  // gun shield
  p.rect(gx - 2, gy - 3, 4, 5, PLATE_DK[2]);
  p.px(gx - 1, gy - 2, PLATE[4]);
  if (q.gunGlow > 0) {
    const gr = 0.8 + q.gunGlow * 0.6;
    p.ellipse(gx + 13, gy, gr + 1.2, gr + 1.0, RED);
    p.ellipse(gx + 13, gy, gr, gr * 0.85, FIRE);
    p.ellipse(gx + 13, gy, gr * 0.45, gr * 0.4, [0xfff4a0]);
    p.px(Math.round(gx + 15), Math.round(gy - 2), 0xffd040);
  }
  if (q.flash > 0) {
    if (q.flash === 1) {
      const fx = gx + 14;
      p.poly([[fx - 2, gy], [fx + 5, gy - 4], [fx + 3, gy], [fx + 6, gy + 3], [fx, gy + 2]], FIRE);
      p.poly([[fx, gy], [fx + 3, gy - 1.5], [fx + 2, gy], [fx + 3, gy + 1.5]], [0xfff4a0]);
      p.ellipse(fx + 2, gy, 1.6, 1.6, RED);
    } else {
      p.ellipse(gx + 12, gy, 3.0, 2.6, SMOKE);
      p.ellipse(gx + 14, gy - 1, 2.0, 1.5, [0x4c5260, 0x7a8090]);
    }
  }

  // near wheels (big rear wheel and front wheel)
  wheel(p, 18 + bx, GROUND - 5, 6.6, q.wheelStep);
  wheel(p, 42 + bx, GROUND - 4.5, 5.0, q.wheelStep);
  // mudguards
  p.capsule(12 + bx, GROUND - 11, 23 + bx, GROUND - 12, 1.8, 1.6, orange);
  p.capsule(37 + bx, GROUND - 10, 46 + bx, GROUND - 10, 1.6, 1.4, blue);

  if (dmg) {
    // damage: bent roof torn open, peeled paint, cracked screen, scorch and rust
    clearRect(p, ox(29), oy(10), 4, 3);
    p.line(ox(28), oy(14), ox(34), oy(12), PLATE[4]);
    p.line(ox(30), oy(15), ox(34), oy(14), OL);
    p.ellipse(ox(20), oy(24), 5.0, 2.8, RUST);
    p.ellipse(ox(21), oy(23), 2.4, 1.2, [RUST[3], RUST[4]]);
    p.ellipse(ox(38), oy(26), 4.0, 2.6, [OL, 0x1a1020, 0x2e2436, 0x3e3040]);
    p.line(ox(33), oy(22), ox(39), oy(17), OL);
    p.line(ox(34), oy(22), ox(40), oy(18), 0xfff0a0);
    p.line(ox(35), oy(22), ox(41), oy(19), OL);
    p.line(ox(14), oy(13), ox(19), oy(12), PLATE[4]);
    p.line(ox(20), oy(12), ox(21), oy(15), OL);
    p.ellipse(ox(43), oy(33), 3.4, 1.8, RUST);
    p.px(ox(44), oy(32), RUST[4]);
    p.px(ox(12), oy(25), ORANGE[4]);
    p.px(ox(13), oy(26), ORANGE[4]);
    p.line(ox(10), oy(12), ox(13), oy(11), OL);
  }
  return p.outline(OL);
}

function tintFrame(src: Pix): Pix {
  return src.clone().tint(0xffffff, 0.85);
}

function darkFrame(src: Pix): Pix {
  return src.clone().mapColors((c) => {
    const r = Math.round(((c >> 16) & 255) * 0.55);
    const g = Math.round(((c >> 8) & 255) * 0.55);
    const b = Math.round((c & 255) * 0.55);
    return (r << 16) | (g << 8) | b;
  });
}

function celengAnims(dmg: boolean): Record<string, Pix[]> {
  const build = (q: CelengPose) => drawCeleng(q, dmg);
  const moveSteps = [2.2, 0, -2.2, 0];
  const move = moveSteps.map((step, i) =>
    build({ ...CELENG_IDLE, step, breath: i % 2 === 0 ? 0 : 1 }),
  );
  const windupCharge = [0, 1, 2].map((i) =>
    build({
      ...CELENG_IDLE,
      headDx: 0.5 + i * 0.6,
      headDy: 2 + i * 1.4,
      scrape: 1 + i,
      dust: i,
      step: i > 0 ? 1.5 : 0,
    }),
  );
  const charge = [
    build({ ...CELENG_IDLE, headDx: 1.7, headDy: 5, step: 3.2, dust: 2 }),
    build({ ...CELENG_IDLE, headDx: 1.7, headDy: 5, step: -3.2, dust: 3 }),
  ];
  const windupMortar = [0, 1, 2].map((i) =>
    build({
      ...CELENG_IDLE,
      tubeAngle: 0.72 + i * 0.1,
      spark: i + 1,
      breath: i === 2 ? 1 : 0,
    }),
  );
  const fire = [
    build({ ...CELENG_IDLE, tubeAngle: 1.0, flash: 1, breath: 1 }),
    build({ ...CELENG_IDLE, tubeAngle: 0.88, flash: 2, breath: 0 }),
  ];
  const recover = [0, 1, 2].map((i) =>
    build({
      ...CELENG_IDLE,
      headDx: 0,
      headDy: 3 - i * 0.8,
      smoke: i === 0 ? 0 : i,
      breath: i === 0 ? 1 : 0,
    }),
  );
  const hit = [tintFrame(move[0])];
  return { move, windupCharge, charge, windupMortar, fire, recover, hit };
}

function bajajAnims(dmg: boolean): Record<string, Pix[]> {
  const build = (q: BajajPose) => drawBajaj(q, dmg);
  const move = [0, 1, 2, 3].map((wheelStep) =>
    build({ ...BAJAJ_IDLE, wheelStep, bodyDy: wheelStep % 2 === 0 ? 0 : 1 }),
  );
  const windupCharge = [0, 1, 2].map((i) =>
    build({
      ...BAJAJ_IDLE,
      wheelStep: i,
      bodyDx: -i,
      bodyDy: i > 0 ? 1 : 0,
      headlight: i === 0 ? 1 : i === 1 ? 2 : 3,
    }),
  );
  const charge = [
    build({ ...BAJAJ_IDLE, wheelStep: 1, bodyDx: 1, bodyDy: 0, headlight: 3, lean: 1 }),
    build({ ...BAJAJ_IDLE, wheelStep: 2, bodyDx: 1, bodyDy: 1, headlight: 3, lean: 2 }),
  ];
  const windupBurst = [0, 1, 2].map((i) =>
    build({
      ...BAJAJ_IDLE,
      wheelStep: 0,
      gunLift: i,
      gunGlow: i + 1,
      bodyDy: i === 2 ? 1 : 0,
    }),
  );
  const fire = [
    build({ ...BAJAJ_IDLE, wheelStep: 0, gunLift: 2, gunGlow: 1, flash: 1, bodyDx: -1 }),
    build({ ...BAJAJ_IDLE, wheelStep: 0, gunLift: 2, gunGlow: 0, flash: 2, bodyDx: 0 }),
  ];
  const recover = [0, 1, 2].map((i) =>
    build({
      ...BAJAJ_IDLE,
      wheelStep: i,
      smoke: i + 1,
      headlight: i === 2 ? 1 : 0,
      bodyDy: i === 0 ? 1 : 0,
      bodyDx: i === 0 ? -1 : 0,
    }),
  );
  const hit = [tintFrame(move[0])];
  return { move, windupCharge, charge, windupBurst, fire, recover, hit };
}

/** Builds the full frame set for one mid-boss kind. Damaged frames use the 'D' suffix on every anim. */
export function buildMidBossFrames(kind: MidBossKind = 'celeng'): Record<string, Pix[]> {
  const base = kind === 'celeng' ? celengAnims(false) : bajajAnims(false);
  const hurt = kind === 'celeng' ? celengAnims(true) : bajajAnims(true);
  const out: Record<string, Pix[]> = {};
  for (const name of Object.keys(base)) {
    out[name] = base[name];
    out[name + 'D'] = hurt[name];
  }
  out.dW = [darkFrame(base.move[0])];
  out.dD = [tintFrame(base.move[0])];
  return out;
}

/** One assembled frame per pose for contact sheets. */
export function buildMidBossCompositeFrames(kind: MidBossKind = 'celeng'): Record<string, Pix[]> {
  const f = buildMidBossFrames(kind);
  const names = Object.keys(f).filter((k) => k !== 'dW' && k !== 'dD');
  const out: Record<string, Pix[]> = {};
  for (const name of names) out[name] = [f[name][0]];
  return out;
}

export const MID_BOSS_DIE_MS = 900;
export const MID_BOSS_BLINK_MS = 220;
