// Pure floating-stick maths for the touch controls: digital output with dead zone and hysteresis,
// the ring trail, and physical -> content coordinates. No svelte, no DOM.

export interface StickOut {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
}

export interface Point {
  x: number;
  y: number;
}

export const NONE: StickOut = { left: false, right: false, up: false, down: false };

/** Below this magnitude (ring radius = 1) the stick reads as centred. */
export const DEAD_ZONE = 0.22;
/** Left and right turn on past this x. */
export const X_ON = 0.3;
/** Up turns on past this y. */
export const UP_ON = 0.5;
/** Down turns on past this -y (same distance from centre as UP_ON)... */
export const DOWN_ON = 0.5;
/**
 * ...and only when the push is more down than sideways: crouch stops the run, and a running thumb
 * often sits a little low. A held down lets go when |y| falls under this share of |x|.
 */
export const DOWN_HOLD_RATIO = 0.8;
/** A held direction stays on until it drops this far below its threshold. */
export const HYST = 0.08;

/**
 * Digital output from a knob offset. x and y are normalised to the ring radius, y positive is up.
 * Left and right are never both on: one x value cannot pass both thresholds. Up and down are never both on either.
 */
export function digitize(x: number, y: number, prev: StickOut): StickOut {
  if (Math.hypot(x, y) < DEAD_ZONE) return NONE;
  const right = prev.right ? x > X_ON - HYST : x > X_ON;
  const left = prev.left ? x < -(X_ON - HYST) : x < -X_ON;
  const up = prev.up ? y > UP_ON - HYST : y > UP_ON;
  // one y value cannot pass both thresholds, so up and down are never both on
  const ax = Math.abs(x);
  const down = prev.down ? y < -(DOWN_ON - HYST) && -y > ax * DOWN_HOLD_RATIO : y < -DOWN_ON && -y > ax;
  return { left: left && !right, right: right && !left, up, down };
}

/**
 * Map a client point into content space. On touch portrait the root turns 90 degrees clockwise,
 * so content x is the physical y and content y counts up from the physical right edge.
 */
export function toContent(clientX: number, clientY: number, rotated: boolean, innerWidth: number): Point {
  if (!rotated) return { x: clientX, y: clientY };
  return { x: clientY, y: innerWidth - clientX };
}

/**
 * Floating base: the ring follows the thumb and trails it once the thumb leaves the radius.
 * Returns the new base and the knob offset from that base, clamped to the radius.
 */
export function trackFloating(base: Point, point: Point, radius: number): { base: Point; offset: Point } {
  let b = base;
  const dx = point.x - b.x;
  const dy = point.y - b.y;
  const d = Math.hypot(dx, dy);
  if (d > radius) {
    b = { x: point.x - (dx / d) * radius, y: point.y - (dy / d) * radius };
  }
  let ox = point.x - b.x;
  let oy = point.y - b.y;
  const len = Math.hypot(ox, oy);
  if (len > radius) {
    ox = (ox * radius) / len;
    oy = (oy * radius) / len;
  }
  return { base: b, offset: { x: ox, y: oy } };
}
