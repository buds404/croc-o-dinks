import { BALL, COURT, SIDE, clamp, inKitchen, isInCourt, rand, sideOfZ } from './constants.js';
import { predictPath, solveShot, stepBall } from './physics.js';
import { Rules } from './rules.js';
import { ENERGY, WIGGLE, powerFor } from './powers.js';

export const DIFFICULTY = {
  rookie: { label: 'Rookie', reaction: 0.34, speed: 0.85, error: 0.6, smart: 0.35, readsOut: 0.35, pace: 0.8 },
  pro: { label: 'Pro', reaction: 0.22, speed: 0.95, error: 0.4, smart: 0.65, readsOut: 0.75, pace: 0.9 },
  king: { label: 'Swamp King', reaction: 0.12, speed: 1.05, error: 0.27, smart: 0.92, readsOut: 0.95, pace: 1 },
};

const STEP = 1 / 120;
const ARM_WINDOW = 1.0; // how long a swipe stays "armed" waiting for the ball
const HUMAN_REACH_BONUS = 0.4; // a forgiving hitbox for the person playing
const WINDUP_TIME = 0.38; // start the backswing this long before contact
// Timing: how long before contact the swing was pressed. A tight sweet spot right at
// contact is "perfect"; a bit earlier is "good"; holding a swing for ages is "early".
export const TIMING = { PERFECT: 0.16, GOOD: 0.38 };
// Smash: any drive (or smart shot) at a ball above this height becomes an overhead smash.
export const SMASH = { HEIGHT: 1.2 };
const TIMING_QUALITY = { perfect: 1, good: 0.85, early: 0.62, late: 0.6 };
const HIT_MIN_Y = 0.06;
const HIT_MAX_Y = 2.3;

/** Turns a 1-5 stat into gameplay numbers. */
function derive(stats) {
  return {
    speed: 4.9 + (stats.speed - 3) * 0.45, // top footspeed, m/s
    reach: 1.0 + (stats.reach - 3) * 0.1,
    pace: 10.8 + (stats.power - 3) * 1.2, // horizontal speed of a drive, m/s (kept readable)
    accuracy: 1.15 - (stats.control - 3) * 0.17, // error multiplier
    touch: 1 + (stats.control - 3) * 0.08,
  };
}

class Player {
  constructor(side, def, { ai = null } = {}) {
    this.side = side;
    this.def = def;
    this.s = derive(def.stats);
    this.ai = ai;
    this.x = 0;
    this.z = side * 6.2;
    this.vx = 0;
    this.vz = 0;
    this.target = { x: 0, z: this.z };
    this.plan = null; // { x, z, volley }
    this.planAt = 0;
    this.armed = null; // human shot waiting for the ball
    this.manual = null; // { x, z } direction from keys or joystick
    this.lastManual = -10;
    this.letGo = false;
    this.facing = side === SIDE.HOME ? Math.PI : 0;
    this.energy = 0; // 0..1, power ready at 1
    this.power = powerFor(def.id);
    this.boost = null; // active timed power: { until, speed, reach }
    this.powerShot = null; // armed shot power: 'rocket' | 'feather' | 'wiggle'
    this.eta = null; // seconds until an incoming ball reaches this player's line
  }

  get powerReady() {
    return this.energy >= 1 && !this.powerShot;
  }

  get inKitchen() {
    return inKitchen(this.z + this.side * 0.12);
  }
}

/**
 * One singles game: ball physics, rules, both players' movement and shots,
 * and the AI. Rendering and sound listen to the events it emits.
 */
export class Match {
  constructor({ home, away, difficulty = 'pro', target = 11, firstServer = SIDE.HOME, demo = false, assist = false }) {
    this.assist = assist; // auto-follow for the human player
    this.diff = DIFFICULTY[difficulty] || DIFFICULTY.pro;
    this.rules = new Rules({ target, firstServer });
    this.home = new Player(SIDE.HOME, home, { ai: demo ? this.diff : null });
    this.away = new Player(SIDE.AWAY, away, { ai: this.diff });
    this.players = [this.home, this.away];
    this.ball = { p: { x: 0, y: 1, z: 5 }, v: { x: 0, y: 0, z: 0 }, netHit: false, resting: false };
    this.state = 'idle';
    this.time = 0;
    this.stateT = 0;
    this.listeners = new Set();
    this.lastBounce = null;
    this.lastHitTime = 0;
    this.pathAt = 0;
    this.path = null;
    this.stats = { rally: 0, longestRally: 0, homeWinners: 0, awayWinners: 0, homeErrors: 0, awayErrors: 0, dinks: 0, drives: 0, homePerfect: 0, powers: 0, smashes: 0 };
    this.acc = 0;
  }

  on(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit(type, data = {}) {
    for (const fn of this.listeners) fn(type, data);
  }

  player(side) {
    return side === SIDE.HOME ? this.home : this.away;
  }

  start() {
    this.setupServe();
  }

  // ---------------------------------------------------------------- serving

  setupServe() {
    const r = this.rules;
    this.state = 'serve';
    this.stateT = 0;
    this.stats.rally = 0;
    for (const p of this.players) {
      p.armed = null;
      p.plan = null;
      p.nextIntent = null;
      p.windup = null;
      p.letGo = false;
      p.vx = p.vz = 0;
    }
    const server = this.player(r.server);
    const receiver = this.player(r.receiver);
    const lane = r.serveLane();
    server.x = lane * 1.3;
    server.z = server.side * (COURT.HALF_L + 0.35);
    receiver.x = -lane * 1.3;
    receiver.z = receiver.side * (COURT.HALF_L + 0.1);
    server.target = { x: server.x, z: server.z };
    receiver.target = { x: receiver.x, z: receiver.z };
    this.holdBall(server);
    this.emit('serve-ready', { server: r.server, call: r.call(), human: r.server === SIDE.HOME });
  }

  holdBall(p) {
    // Held out in front, on the paddle-hand side.
    this.ball.p = { x: p.x + 0.3 * p.side, y: 0.75, z: p.z - p.side * 0.35 };
    this.ball.v = { x: 0, y: 0, z: 0 };
    this.ball.netHit = false;
    this.ball.resting = false;
  }

  serve(server, aimX = null, power = 0.5) {
    const r = this.rules;
    const box = r.serviceBox();
    const side = server.side;
    const ai = server.ai;
    let x;
    if (aimX === null || aimX === undefined) x = box.lane * rand(0.6, 2.4);
    else x = box.lane * clamp(1.5 + aimX * side * box.lane * 1.2, 0.35, 2.7); // aim is in the server's own left/right
    const z = -side * clamp(4.4 + power * 2.0, 3.4, 6.4);
    const err = (ai ? ai.error : 0.25) * server.s.accuracy * 0.5;
    const target = { x: x + rand(-err, err), z: z + rand(-err, err) * 0.8 };
    const from = { ...this.ball.p, y: 0.55 };
    this.ball.p = from;
    // Shot powers carry over to the serve: a rocket serve is fast, a wiggle serve wobbles.
    const special = server.powerShot === 'feather' ? null : server.powerShot;
    if (special) server.powerShot = null;
    const { v } = solveShot(from, target, (1.4 - power * 0.15) / (special === 'rocket' ? 1.35 : 1), 0.25);
    this.launch(server, v, 'serve', 1, null, special);
  }

  // ---------------------------------------------------------------- input

  /**
   * The human's shot request. intent = { kind: 'auto'|'dink'|'drive'|'lob', aim: -1..1|null, power: 0..1 }
   */
  humanShot(intent) {
    const me = this.home;
    if (this.state === 'serve' && this.rules.server === SIDE.HOME && this.stateT > 0.35) {
      this.state = 'rally';
      me.rigSwing = { side: 1, kind: 'serve' };
      this.serve(me, intent.aim, intent.power ?? 0.5);
      return;
    }
    if (this.state !== 'rally') return;
    me.armed = { ...intent, at: this.time };
    // If the ball is already on the paddle, hit right away.
    this.tryHumanHit(true);
  }

  setManualMove(dir) {
    this.home.manual = dir;
    if (dir) this.home.lastManual = this.time;
  }

  // ---------------------------------------------------------------- energy and powers

  addEnergy(p, amount) {
    const before = p.energy;
    p.energy = clamp(p.energy + amount, 0, 1);
    if (before < 1 && p.energy >= 1) this.emit('energy-full', { side: p.side });
  }

  /** Fires a player's power if their meter is full. Returns true if it fired. */
  usePower(side) {
    const p = this.player(side);
    if (!p.powerReady || (this.state !== 'rally' && this.state !== 'serve')) return false;
    const pw = p.power;
    p.energy = 0;
    if (pw.type === 'timed') p.boost = { until: this.time + pw.duration, speed: pw.speed || 1, reach: pw.reach || 1 };
    else p.powerShot = pw.shot;
    if (p === this.home) this.stats.powers++;
    this.emit('power', { side, power: pw, human: p === this.home });
    return true;
  }

  boostOf(p, key) {
    if (!p.boost) return 1;
    if (this.time > p.boost.until) {
      p.boost = null;
      return 1;
    }
    return p.boost[key] || 1;
  }

  speedOf(p) {
    return p.s.speed * (p.ai ? p.ai.speed : 1) * this.boostOf(p, 'speed');
  }

  // ---------------------------------------------------------------- loop

  update(dt) {
    this.acc += Math.min(dt, 0.1);
    while (this.acc >= STEP) {
      this.acc -= STEP;
      this.step(STEP);
    }
  }

  step(dt) {
    this.time += dt;
    this.stateT += dt;

    if (this.state === 'serve') {
      const server = this.player(this.rules.server);
      this.holdBall(server);
      if (server.ai && this.stateT > 1.1) {
        if (server.powerReady && server.power.type === 'shot' && server.power.shot !== 'feather' && Math.random() < 0.5) this.usePower(server.side);
        this.state = 'rally';
        server.rigSwing = { side: 1, kind: 'serve' };
        this.serve(server);
      }
    } else if (this.state === 'rally' || this.state === 'dead') {
      this.stepBallAndRules(dt);
    }

    if (this.state === 'rally') {
      for (const p of this.players) {
        this.think(p);
        this.updateWindup(p);
      }
      this.tryHumanHit(false);
      this.tryAiHit();
    }
    for (const p of this.players) this.move(p, dt);

    if (this.state === 'dead' && this.stateT > 2.0) this.finishPoint();
  }

  stepBallAndRules(dt) {
    const events = [];
    stepBall(this.ball, dt, events);
    for (const e of events) {
      if (e.type === 'bounce') {
        this.lastBounce = e;
        this.emit('bounce', e);
        if (this.state === 'rally') this.handleFault(this.rules.onBounce(e.x, e.z));
      } else if (e.type === 'net') {
        this.emit('net', e);
        if (this.state === 'rally') this.handleFault(this.rules.onNet());
      }
    }
    const b = this.ball.p;
    if (this.state === 'rally' && (Math.abs(b.x) > 14 || Math.abs(b.z) > 20)) {
      // Flew into the swamp without bouncing on the deck: out on the hitter.
      this.handleFault(this.rules.fault(this.rules.rally.lastHitter, 'out', 'Out!'));
    }
  }

  // ---------------------------------------------------------------- movement

  homeSpot(p) {
    const r = this.rules;
    const hits = r.rally.hits;
    const amReceiver = p.side === r.receiver;
    // Receivers rush the kitchen after the return; servers wait for the third shot.
    const forward = hits >= 3 || (amReceiver && hits >= 2);
    const z = p.side * (forward ? COURT.KITCHEN + 0.45 : COURT.HALF_L - 0.4);
    const x = clamp(this.ball.p.x * 0.45, -1.6, 1.6);
    return { x, z };
  }

  think(p) {
    const r = this.rules;
    const comingToMe = r.rally.lastHitter === -p.side;
    if (!comingToMe) {
      p.plan = null;
      p.letGo = false;
      p.target = this.homeSpot(p);
      return;
    }
    const reaction = p.ai ? p.ai.reaction : 0.1;
    if (this.time - this.lastHitTime < reaction) return;
    if (p.plan && this.time - p.planAt < 0.12) return;
    p.plan = this.planIntercept(p);
    p.planAt = this.time;
    if (p.plan) p.target = { x: p.plan.x, z: p.plan.z };
  }

  planIntercept(p) {
    const path = this.path || (this.path = predictPath(this.ball, 3.2));
    const r = this.rules;
    const volleyOk = r.volleyAllowed();
    // Will it land out? Good players let it go.
    const firstBounce = path.find((s) => s.bounces >= 1);
    const readsOut = p.ai ? p.ai.readsOut : 0.9;
    if (firstBounce && !firstBounce.netHit && !isInCourt(firstBounce.p.x, firstBounce.p.z) && this.planSeed(p) < readsOut) {
      p.letGo = true;
      return { ...this.homeSpot(p), letGo: true };
    }
    p.letGo = false;
    const fh = p.side === SIDE.HOME ? 1 : -1; // forehand side in world x
    const speed = this.speedOf(p);
    const minH = this.ball.soft ? 0.08 : 0.18;
    let best = null;
    let fallback = null;
    for (const s of path) {
      if (s.netHit || sideOfZ(s.p.z) !== p.side) continue;
      if (s.bounces >= 2) break;
      const volley = s.bounces === 0;
      if (volley && !volleyOk) continue;
      if (volley && Math.abs(s.p.z) < COURT.KITCHEN + 0.25) continue;
      const h = s.p.y;
      // Up at the net, a high ball is a smash chance, so it's worth reaching up for.
      const overhead = volley && volleyOk && Math.abs(s.p.z) < 4.6;
      if (h < minH || h > (overhead ? 2.1 : 1.6)) continue;
      const sx = s.p.x - fh * 0.42;
      const sz = s.p.z + p.side * 0.12;
      const dist = Math.hypot(sx - p.x, sz - p.z);
      const need = Math.max(0, dist - this.reachOf(p) * 0.6) / speed;
      const t = s.t - (this.time - this.pathAt);
      if (t < 0) continue;
      const prefersVolley = volley && Math.abs(p.z) < COURT.KITCHEN + 1.2 ? 0.5 : 0;
      const smashChance = overhead && h >= SMASH.HEIGHT ? 1.2 + Math.abs(h - 0.85) * 1.3 : 0;
      const score = -Math.abs(h - 0.85) * 1.3 - t * 0.35 + prefersVolley - (volley ? 0.1 : 0) + smashChance;
      if (need <= t + 0.02) {
        if (!best || score > best.score) best = { x: sx, z: sz, volley, score };
      } else if (!fallback || need - t < fallback.deficit) {
        fallback = { x: sx, z: sz, volley, deficit: need - t };
      }
    }
    return best || fallback;
  }

  /** A stable per-rally coin flip so the AI does not flicker between decisions. */
  planSeed(p) {
    const k = Math.sin((this.stats.rally + 1) * 12.9898 + p.side * 78.233 + this.rules.rally.hits * 3.1) * 43758.5453;
    return k - Math.floor(k);
  }

  move(p, dt) {
    let tx = p.target.x;
    let tz = p.target.z;
    const speed = this.speedOf(p);
    let dx;
    let dz;
    const manualActive = p.manual && (p.manual.x || p.manual.z);
    if (this.state === 'serve') {
      // Stand still behind the line while waiting to serve.
      p.vx = p.vz = 0;
      p.moving = 0;
      return;
    }
    if (manualActive) {
      dx = p.manual.x;
      dz = p.manual.z;
      // Analog sticks pass a magnitude; keys are full speed.
      const l = Math.hypot(dx, dz) || 1;
      const mag = Math.min(1, l);
      // Snappy: reach full speed in about a tenth of a second.
      const k = Math.min(1, dt * 24);
      p.vx += ((dx / l) * speed * mag - p.vx) * k;
      p.vz += ((dz / l) * speed * mag - p.vz) * k;
    } else if (p === this.home && !p.ai && (!this.assist || this.time - p.lastManual < 0.6)) {
      // Manual control: stop when the stick or keys are let go.
      const k = Math.min(1, dt * 22);
      p.vx += (0 - p.vx) * k;
      p.vz += (0 - p.vz) * k;
    } else {
      dx = tx - p.x;
      dz = tz - p.z;
      const d = Math.hypot(dx, dz);
      const want = d < 0.05 ? 0 : Math.min(speed, d * 6);
      const ax = d > 0 ? (dx / d) * want : 0;
      const az = d > 0 ? (dz / d) * want : 0;
      const k = Math.min(1, dt * 14);
      p.vx += (ax - p.vx) * k;
      p.vz += (az - p.vz) * k;
    }
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    // Stay on your own half, within the deck.
    p.x = clamp(p.x, -COURT.HALF_W - 2.2, COURT.HALF_W + 2.2);
    if (p.side === SIDE.HOME) p.z = clamp(p.z, 0.35, COURT.HALF_L + 2.6);
    else p.z = clamp(p.z, -COURT.HALF_L - 2.6, -0.35);
    p.moving = Math.hypot(p.vx, p.vz);
  }

  // ---------------------------------------------------------------- hitting

  /** Forehand (1) or backhand (-1), from where the ball is relative to the body. */
  swingSide(p) {
    const fh = p.side === SIDE.HOME ? 1 : -1; // paddle hand side, in world x
    return (this.ball.p.x - p.x) * fh >= -0.15 ? 1 : -1;
  }

  /**
   * Decides when a player should be winding up, so the animation can hold the backswing
   * and then swing through on the exact frame of contact.
   */
  updateWindup(p) {
    p.windup = null;
    p.eta = null;
    const r = this.rules;
    const b = this.ball;
    if (r.rally.lastHitter !== -p.side || b.netHit || p.letGo) return;
    // Seconds until the ball reaches the player's line.
    const dz = p.z - b.p.z;
    const eta = Math.sign(dz) === Math.sign(b.v.z) && Math.abs(b.v.z) > 0.2 ? dz / b.v.z : 9;
    p.eta = eta;
    const lateral = Math.abs(b.p.x + b.v.x * Math.max(0, eta) - p.x);
    if (eta > WINDUP_TIME || eta < -0.3 || lateral > this.reachOf(p) + 0.8) return;
    const mustBounce = r.rally.bounces[p.side] === 0 && !r.volleyAllowed();
    if (mustBounce && b.p.z * p.side > 0 && eta > 0.15) return;
    let kind = 'drive';
    if (p.ai) {
      if (!p.nextIntent) p.nextIntent = this.aiIntent(p);
      kind = p.nextIntent.kind;
    } else if (p.armed) kind = p.armed.kind;
    if (b.p.y >= SMASH.HEIGHT - 0.1 && (kind === 'drive' || kind === 'auto')) kind = 'smash';
    p.windSide = this.swingSide(p);
    p.windup = { side: p.windSide, kind };
  }

  reachOf(p) {
    return p.s.reach * this.boostOf(p, 'reach') + (p.ai ? 0 : HUMAN_REACH_BONUS);
  }

  canReach(p) {
    const b = this.ball;
    const r = this.rules;
    if (b.netHit || r.rally.lastHitter !== -p.side) return null;
    if (sideOfZ(b.p.z) !== p.side) return null;
    if (b.p.y < HIT_MIN_Y || b.p.y > HIT_MAX_Y) return null;
    const bounced = r.rally.bounces[p.side] > 0;
    if (!bounced && !r.volleyAllowed()) return null; // wait for the bounce
    const dx = b.p.x - p.x;
    const dz = (b.p.z - p.z) * -p.side; // > 0 means the ball is still in front
    const d = Math.hypot(dx, dz);
    if (d > this.reachOf(p) + (b.p.y > 1.3 ? 0.15 : 0)) return null;
    return { dx, dz, d, bounced };
  }

  tryHumanHit(fromInput) {
    const me = this.home;
    if (!me.armed || this.state !== 'rally') return;
    const age = this.time - me.armed.at;
    if (age > ARM_WINDOW) {
      me.armed = null;
      me.rigSwing = { side: me.windSide || 1, kind: 'whiff' };
      this.emit('whiff', {});
      return;
    }
    const reach = this.canReach(me);
    if (!reach) return;
    // Auto-movement never volleys from the kitchen; walking in there yourself is on you.
    const steering = this.time - me.lastManual < 0.6;
    if (!reach.bounced && me.inKitchen && !steering) return;
    // Wait for the sweet spot: ball beside us, or about to get away.
    const ripe = reach.dz < 0.3 || this.ball.p.y < 0.2 || (reach.d > this.reachOf(me) * 0.85 && reach.dz < 0.6);
    if (!ripe && !fromInput) return;
    if (!ripe && fromInput && reach.dz > 1.1) return;
    const timing = this.judgeTiming(age, reach, ripe);
    const intent = me.armed;
    me.armed = null;
    this.strike(me, intent, TIMING_QUALITY[timing], timing, reach);
  }

  /**
   * Rates a human swing. `age` is how long the swing was held before contact.
   * Swatting at a ball that is still well in front also counts as early,
   * and reaching back for one that has passed is late.
   */
  judgeTiming(age, reach, ripe) {
    if (reach.dz < -0.25) return 'late';
    if (!ripe && reach.dz > 0.55) return 'early';
    if (age <= TIMING.PERFECT) return 'perfect';
    if (age <= TIMING.GOOD) return 'good';
    return 'early';
  }

  tryAiHit() {
    for (const p of this.players) {
      if (!p.ai || p.letGo || this.state !== 'rally') continue;
      const reach = this.canReach(p);
      if (!reach) continue;
      if (!reach.bounced && p.inKitchen) continue; // never volley from the kitchen
      const ripe = reach.dz < 0.25 || this.ball.p.y < 0.22 || (reach.d > p.s.reach * 0.85 && reach.dz < 0.6);
      if (!ripe) continue;
      this.strike(p, p.nextIntent || this.aiIntent(p), 1, 'ai', reach);
      p.nextIntent = null;
    }
  }

  aiIntent(p) {
    const opp = this.player(-p.side);
    const smart = Math.random() < p.ai.smart;
    const h = this.ball.p.y;
    const myDeep = Math.abs(p.z) > 4.5;
    const oppUp = Math.abs(opp.z) < 3.6;
    let kind;
    const roll = Math.random();
    if (h > 1.15 && !myDeep) kind = 'drive';
    else if (this.rules.rally.hits === 2 && myDeep) kind = smart ? (roll < 0.65 ? 'dink' : 'drive') : roll < 0.4 ? 'dink' : 'drive';
    else if (oppUp && !myDeep) kind = roll < 0.68 ? 'dink' : roll < 0.8 ? 'lob' : 'drive';
    else if (oppUp && myDeep) kind = roll < 0.5 ? 'dink' : roll < 0.65 ? 'lob' : 'drive';
    else kind = roll < 0.25 ? 'dink' : 'drive';
    let aim = null;
    if (smart) {
      // Aim away from the opponent, from the AI's own point of view.
      const oppX = opp.x * p.side;
      aim = clamp(-Math.sign(oppX || rand(-1, 1)) * rand(0.45, 0.95), -1, 1);
    }
    return { kind, aim, power: rand(0.5, 1) };
  }

  /** Executes a shot: picks a landing spot, adds error, solves the arc. */
  strike(p, intent, quality, timing, reach) {
    const r = this.rules;
    const b = this.ball;
    const opp = this.player(-p.side);
    const side = p.side;
    const from = { ...b.p };
    const h = from.y;
    const fromDeep = Math.abs(from.z) > 4.6;
    let kind = intent.kind;
    const special = p.powerShot;
    p.powerShot = null;
    if (special === 'rocket') kind = 'drive';
    if (special === 'feather') kind = 'dink';
    const overhead = h >= SMASH.HEIGHT && !special;

    if (kind === 'auto') {
      if (overhead) kind = 'smash';
      else if (h > 1.15 && !fromDeep) kind = 'drive';
      else if (r.rally.hits === 2 && fromDeep) kind = 'dink'; // third-shot drop
      else if (Math.abs(opp.z) < 3.6) kind = 'dink';
      else kind = fromDeep ? 'drive' : 'dink';
    }

    // Aim: -1 = far left of the court from the hitter's view, +1 = far right.
    let aim = intent.aim;
    if (aim === null || aim === undefined) {
      const oppLocal = opp.x * side;
      aim = clamp(-Math.sign(oppLocal || rand(-1, 1)) * rand(0.3, 0.8), -1, 1);
    }
    const toX = (a, w) => clamp(a * w * side, -COURT.HALF_W, COURT.HALF_W);
    const dir = -side; // opponent's half
    let target;
    let T;
    let clearance = 0.12;
    const power = clamp(intent.power ?? 0.6, 0, 1);
    const pace = p.s.pace * (p.ai ? p.ai.pace : 1);
    if (kind === 'drive' && overhead) kind = 'smash';

    if (kind === 'smash') {
      // Overhead smash: hammered down steeply and fast. From the back of the court it's a gamble.
      target = { x: toX(aim, 2.85), z: dir * rand(2.8, 5.2) };
      const dist = Math.hypot(target.x - from.x, target.z - from.z);
      T = dist / (pace * 1.55 * (0.85 + power * 0.25));
      clearance = 0.04;
    } else if (special === 'feather') {
      // Kitchen Magic: tucked into a kitchen corner, away from the opponent.
      const corner = -Math.sign(opp.x * side || rand(-1, 1));
      target = { x: toX(corner * rand(0.75, 0.95), 2.75), z: dir * rand(0.8, 1.4) };
      T = 1.0 + Math.hypot(target.x - from.x, target.z - from.z) * 0.05;
      clearance = 0.08;
    } else if (kind === 'dink') {
      const depth = rand(0.7, 1.7);
      target = { x: toX(aim, 2.75), z: dir * depth };
      const dist = Math.hypot(target.x - from.x, target.z - from.z);
      T = fromDeep ? 1.45 : 0.85 + dist * 0.06;
      clearance = fromDeep ? 0.22 : 0.1;
      T /= p.s.touch;
    } else if (kind === 'lob') {
      target = { x: toX(aim, 2.3), z: dir * rand(5.4, 6.4) };
      T = 2.2;
      clearance = 1.4;
    } else {
      // Drive: deep and fast. High balls near the net get put away downwards.
      const putAway = h > 1.15 && !fromDeep;
      const depth = putAway ? rand(3.0, 5.5) : rand(4.8, 6.5) - (1 - power) * 0.8;
      target = { x: toX(aim, 2.85), z: dir * depth };
      const dist = Math.hypot(target.x - from.x, target.z - from.z);
      const rocket = special === 'rocket' ? 1.5 : 1;
      const speed = pace * (0.75 + power * 0.35) * (putAway ? 1.25 : 1) * rocket;
      T = dist / speed;
      clearance = putAway ? 0.05 : 0.09;
    }

    // Errors grow with bad timing, low control and difficult balls.
    const ai = p.ai;
    const base = ai ? ai.error : 0.3;
    const hard = (h < 0.25 ? 1.4 : 1) * (reach && reach.d > p.s.reach * 0.8 ? 1.25 : 1);
    // Long rallies build pressure, so even the best AI eventually cracks.
    const pressure = ai ? 1 + Math.max(0, this.stats.rally - 8) * 0.06 : 1;
    const sharp = special === 'rocket' || special === 'feather' ? 0.2 : 1; // power shots don't miss much
    const shotRisk = kind === 'smash' ? (fromDeep ? 1.6 : 0.9) : kind === 'drive' ? 1.15 : 0.8;
    const err = base * p.s.accuracy * (2 - quality) * hard * pressure * shotRisk * sharp;
    target.x += gauss() * err;
    target.z += gauss() * err * (kind === 'dink' ? 0.6 : 1);
    clearance -= Math.max(0, gauss()) * err * 0.25;
    if (quality < 0.7) clearance -= rand(0, 0.12);

    const sol = solveShot(from, target, T, clearance);
    const v = sol.v;
    // Mistimed shots also wobble a little off line.
    const wobble = (1 - quality) * 0.6;
    v.x += gauss() * wobble;

    const fault = r.onHit(side, { bounced: reach ? reach.bounced : true, feetInKitchen: p.inKitchen });
    p.rigSwing = { side: this.swingSide(p), kind, dx: b.p.x - p.x };
    if (kind === 'dink') this.stats.dinks += p === this.home ? 1 : 0;
    if (kind === 'drive') this.stats.drives += p === this.home ? 1 : 0;
    if (kind === 'smash') this.stats.smashes += p === this.home ? 1 : 0;
    this.launch(p, v, kind, quality, timing, special);
    if (fault) this.handleFault(fault);
  }

  launch(p, v, kind, quality, timing = null, special = null) {
    const b = this.ball;
    b.v = { ...v };
    b.netHit = false;
    b.resting = false;
    b.soft = special === 'feather';
    // Wiggle direction alternates so it isn't always the same way.
    b.wiggle = special === 'wiggle' ? { A: WIGGLE.A * (Math.random() < 0.5 ? -1 : 1), W: WIGGLE.W, t: 0 } : null;
    if (kind === 'serve') {
      this.rules.onHit(p.side, { bounced: true, feetInKitchen: false });
    }
    this.lastHitTime = this.time;
    this.path = predictPath(b, 3.2);
    this.pathAt = this.time;
    this.stats.rally++;
    const speed = Math.hypot(v.x, v.y, v.z);
    const land = this.path.find((s) => s.bounces >= 1);
    this.emit('hit', { side: p.side, kind, quality, timing, special, speed, human: p === this.home, land: land ? land.p : null, x: b.p.x, y: b.p.y, z: b.p.z });
    for (const q of this.players) {
      q.plan = null;
      q.nextIntent = null;
      q.windup = null;
    }
    if (p === this.home && timing === 'perfect') this.stats.homePerfect++;
    this.chargeEnergy(p, timing);
    this.aiMaybePower(this.player(-p.side));
  }

  chargeEnergy(p, timing) {
    const perfect = timing === 'perfect' || (timing === 'ai' && Math.random() < 0.3);
    this.addEnergy(p, ENERGY.HIT + (perfect ? ENERGY.PERFECT : 0));
    // Rally fever: long rallies charge both players in bursts.
    const n = this.stats.rally;
    if (n >= ENERGY.FEVER_AT && (n - ENERGY.FEVER_AT) % ENERGY.FEVER_EVERY === 0) {
      for (const q of this.players) this.addEnergy(q, ENERGY.FEVER);
      this.emit('fever', { rally: n });
    }
  }

  /** The AI fires its power on an incoming ball now and then, smarter AIs more often. */
  aiMaybePower(p) {
    if (!p.ai || !p.powerReady) return;
    if (Math.random() < 0.25 + p.ai.smart * 0.45) this.usePower(p.side);
  }

  // ---------------------------------------------------------------- points

  handleFault(fault) {
    if (!fault || this.state !== 'rally') return;
    this.state = 'dead';
    this.stateT = 0;
    this.lastFault = fault;
    const rally = this.stats.rally;
    this.stats.longestRally = Math.max(this.stats.longestRally, rally);
    if (fault.kind === 'double-bounce') {
      if (fault.winner === SIDE.HOME) this.stats.homeWinners++;
      else this.stats.awayWinners++;
    } else if (fault.faultBy === SIDE.HOME) this.stats.homeErrors++;
    else this.stats.awayErrors++;
    this.emit('fault', { ...fault, rally, call: this.rules.call() });
  }

  finishPoint() {
    const fault = this.lastFault;
    this.addEnergy(this.player(-fault.winner), ENERGY.LOST_POINT);
    const res = this.rules.award(fault);
    this.emit('point', { ...res, winner: fault.winner, score: { ...this.rules.score }, server: this.rules.server, call: this.rules.call() });
    if (res.gameOver) {
      this.state = 'over';
      this.emit('game-over', { winner: this.rules.winner, score: { ...this.rules.score }, stats: { ...this.stats } });
      return;
    }
    this.setupServe();
  }
}

function gauss() {
  // Box-Muller, clipped so the occasional outlier is not absurd.
  const u = 1 - Math.random();
  const v = Math.random();
  return clamp(Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v), -2.2, 2.2) * 0.5;
}

export { BALL };
