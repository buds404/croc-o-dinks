import { BALL, COURT, netHeightAt } from './constants.js';

const { GRAVITY: G, DRAG: K } = BALL;

/**
 * Exact flight under gravity plus linear drag, so the shot solver,
 * the simulation and the AI's predictions all agree with each other.
 */
export function flight(p, v, t, out = { p: { x: 0, y: 0, z: 0 }, v: { x: 0, y: 0, z: 0 } }) {
  const e = Math.exp(-K * t);
  const f = (1 - e) / K;
  out.p.x = p.x + v.x * f;
  out.p.z = p.z + v.z * f;
  out.p.y = p.y + (v.y + G / K) * f - (G / K) * t;
  out.v.x = v.x * e;
  out.v.z = v.z * e;
  out.v.y = (v.y + G / K) * e - G / K;
  return out;
}

/** Launch velocity that carries the ball from `from` to `to` in exactly `T` seconds. */
export function solveLaunch(from, to, T) {
  const f = (1 - Math.exp(-K * T)) / K;
  return {
    x: (to.x - from.x) / f,
    z: (to.z - from.z) / f,
    y: (to.y - from.y + (G / K) * T) / f - G / K,
  };
}

/** Height of a ball when it crosses the net plane, or null if it never does. */
export function heightAtNet(from, v) {
  if (Math.abs(v.z) < 1e-6 || Math.sign(-from.z) !== Math.sign(v.z)) return null;
  // Solve z(t) = 0: from.z + v.z * (1 - e^{-Kt}) / K = 0
  const ratio = 1 + (from.z * K) / v.z;
  if (ratio <= 0) return null;
  const t = -Math.log(ratio) / K;
  const s = flight(from, v, t);
  return { t, y: s.p.y, x: s.p.x };
}

/**
 * Solve a shot that lands at `target` (y = ball radius), clears the net by at least
 * `clearance`, and takes about `T` seconds. If the requested time is too flat to
 * clear the net, the arc is raised until it does.
 */
export function solveShot(from, target, T, clearance = 0.12) {
  const to = { x: target.x, y: BALL.RADIUS, z: target.z };
  let time = T;
  let v = solveLaunch(from, to, time);
  for (let i = 0; i < 40; i++) {
    const n = heightAtNet(from, v);
    if (!n || n.y >= netHeightAt(n.x) + clearance) break;
    time += 0.05;
    v = solveLaunch(from, to, time);
  }
  return { v, T: time };
}

/**
 * Advances the ball by dt and reports what happened along the way.
 * Events: { type: 'bounce', x, z } and { type: 'net' }.
 */
export function stepBall(ball, dt, events) {
  const prevZ = ball.p.z;
  const s = flight(ball.p, ball.v, dt);
  let { p, v } = s;

  // Wiggle power shots: a sideways wobble on top of the normal flight,
  // x(t) = A/w^2 (1 - cos wt), so the ball keeps returning to its line.
  const wg = ball.wiggle;
  if (wg) {
    const k = wg.A / (wg.W * wg.W);
    const t0 = wg.t;
    const t1 = t0 + dt;
    p.x += k * (Math.cos(wg.W * t0) - Math.cos(wg.W * t1));
    v.x += (wg.A / wg.W) * (Math.sin(wg.W * t1) - Math.sin(wg.W * t0));
    wg.t = t1;
  }

  // Net: crossing the plane below the tape stops the ball dead on the hitter's side.
  if (!ball.netHit && Math.sign(prevZ) !== Math.sign(p.z) && prevZ !== 0) {
    const t = prevZ / (prevZ - p.z);
    const yx = ball.p.y + (p.y - ball.p.y) * t;
    const xx = ball.p.x + (p.x - ball.p.x) * t;
    if (Math.abs(xx) <= COURT.POST_X && yx < netHeightAt(xx) + BALL.RADIUS * 0.5) {
      ball.netHit = true;
      p = { x: xx, y: yx, z: Math.sign(prevZ) * 0.06 };
      v = { x: v.x * 0.2, y: Math.min(0, v.y) * 0.3, z: -v.z * 0.12 };
      events.push({ type: 'net', x: xx, y: yx });
    }
  }

  if (p.y <= BALL.RADIUS && v.y < 0) {
    p.y = BALL.RADIUS;
    const speed = -v.y;
    // A "soft" ball (the Kitchen Magic power) dies on its first bounce.
    const restitution = ball.soft ? BALL.SOFT_BOUNCE : BALL.BOUNCE;
    v.y = speed > 0.6 ? speed * restitution : 0;
    ball.soft = false;
    ball.wiggle = null;
    v.x *= BALL.FRICTION;
    v.z *= BALL.FRICTION;
    if (speed > 0.6 || !ball.resting) events.push({ type: 'bounce', x: p.x, z: p.z, speed });
    if (speed <= 0.6) ball.resting = true;
  }

  ball.p = { x: p.x, y: p.y, z: p.z };
  ball.v = { x: v.x, y: v.y, z: v.z };
}

/**
 * Samples the future path of the ball, bounces included, without touching it.
 * Returns [{ t, p, v, bounces }] spaced `dt` apart.
 */
export function predictPath(ball, duration = 3, dt = 1 / 60) {
  const sim = {
    p: { ...ball.p },
    v: { ...ball.v },
    netHit: ball.netHit,
    resting: false,
    soft: !!ball.soft,
    wiggle: ball.wiggle ? { ...ball.wiggle } : null,
  };
  const out = [];
  let bounces = 0;
  const events = [];
  for (let t = dt; t <= duration; t += dt) {
    events.length = 0;
    stepBall(sim, dt, events);
    for (const e of events) {
      if (e.type === 'bounce') bounces++;
    }
    out.push({ t, p: { ...sim.p }, v: { ...sim.v }, bounces, netHit: sim.netHit });
    if (bounces >= 3 || sim.resting) break;
  }
  return out;
}
