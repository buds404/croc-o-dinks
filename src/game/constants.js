// Court geometry in meters. x = across the court, y = up, z = along the court.
// The net sits at z = 0. The human player defends z > 0, the opponent z < 0.
export const COURT = {
  HALF_W: 3.048, // 20 ft wide
  HALF_L: 6.706, // 44 ft long
  KITCHEN: 2.134, // 7 ft non-volley zone on each side of the net
  NET_CENTER: 0.864, // 34 in
  NET_POST: 0.914, // 36 in
  POST_X: 3.353, // posts sit 1 ft outside the sideline
};

export const BALL = {
  RADIUS: 0.037,
  GRAVITY: 9.8,
  BOUNCE: 0.6, // vertical restitution on the court
  SOFT_BOUNCE: 0.5, // first bounce of a Kitchen Magic dink
  FRICTION: 0.8, // horizontal speed kept after a bounce
  DRAG: 0.12, // gentle linear air drag (per second)
};

export const RULES = {
  TARGET_SCORE: 11,
  WIN_BY: 2,
};

export const SIDE = { HOME: 1, AWAY: -1 };

/** Height of the net top at a given x (it sags towards the middle). */
export function netHeightAt(x) {
  const t = Math.min(1, Math.abs(x) / COURT.POST_X);
  return COURT.NET_CENTER + (COURT.NET_POST - COURT.NET_CENTER) * t * t;
}

/** Which side of the net a z coordinate is on. */
export function sideOfZ(z) {
  return z >= 0 ? SIDE.HOME : SIDE.AWAY;
}

/** Lines are in: a ball touching any line counts as in. */
export function isInCourt(x, z) {
  return Math.abs(x) <= COURT.HALF_W + BALL.RADIUS && Math.abs(z) <= COURT.HALF_L + BALL.RADIUS;
}

export function inKitchen(z) {
  return Math.abs(z) < COURT.KITCHEN;
}

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const rand = (a, b) => a + Math.random() * (b - a);
