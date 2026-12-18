import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Match, TIMING } from '../src/game/match.js';
import { ENERGY, POWERS, powerFor } from '../src/game/powers.js';
import { predictPath, stepBall } from '../src/game/physics.js';
import { ROSTER_IDS, ROSTER_STATS } from './fixtures.js';

const char = (id, stats = { speed: 3, power: 3, control: 3, reach: 3 }) => ({ id, stats });

test('every character has a power', () => {
  for (const id of ROSTER_IDS) assert.ok(POWERS[id], `${id} has a power`);
  assert.equal(powerFor('nobody'), POWERS.sal, 'unknown ids fall back to a power');
});

test('timing: a press right at contact is perfect, holding a swing for ages is early', () => {
  const m = new Match({ home: ROSTER_STATS[0], away: ROSTER_STATS[1] });
  const near = { dz: 0.1 };
  assert.equal(m.judgeTiming(0, near, true), 'perfect');
  assert.equal(m.judgeTiming(TIMING.PERFECT - 0.01, near, true), 'perfect');
  assert.equal(m.judgeTiming(TIMING.PERFECT + 0.05, near, true), 'good');
  assert.equal(m.judgeTiming(TIMING.GOOD + 0.1, near, true), 'early');
  assert.equal(m.judgeTiming(0, { dz: 0.9 }, false), 'early', 'swatting at a ball still well in front');
  assert.equal(m.judgeTiming(0, { dz: -0.4 }, true), 'late', 'reaching back for a ball that has passed');
});

test('energy fills with shots, bursts on long rallies, and powers need a full bar', () => {
  const m = new Match({ home: char('chompy'), away: char('gabby') });
  m.start();
  assert.equal(m.usePower(1), false, 'empty bar: nothing happens');
  const events = [];
  m.on((t, d) => events.push([t, d]));
  m.stats.rally = ENERGY.FEVER_AT; // launch() counts the shot before charging
  m.chargeEnergy(m.home, 'perfect');
  assert.ok(events.some(([t]) => t === 'fever'), 'rally fever fires');
  assert.ok(Math.abs(m.home.energy - (ENERGY.HIT + ENERGY.PERFECT + ENERGY.FEVER)) < 1e-9);
  assert.ok(Math.abs(m.away.energy - ENERGY.FEVER) < 1e-9, 'fever charges both players');

  m.home.energy = 1;
  assert.ok(m.usePower(1), 'full bar: power fires');
  assert.equal(m.home.energy, 0);
  assert.ok(m.home.boost, 'Zoomies is a timed boost');
  assert.ok(m.speedOf(m.home) > m.home.s.speed, 'and makes Chompy faster');
  m.time += POWERS.chompy.duration + 0.1;
  assert.equal(m.speedOf(m.home), m.home.s.speed, 'until it runs out');
});

test('shot powers arm the next shot only', () => {
  const m = new Match({ home: char('gabby'), away: char('sal') });
  m.start();
  m.home.energy = 1;
  m.usePower(1);
  assert.equal(m.home.powerShot, 'feather');
  assert.equal(m.home.powerReady, false, 'cannot stack powers');
});

test('wiggle balls follow their predicted path, and Kitchen Magic dinks die on the bounce', () => {
  const ball = { p: { x: 0, y: 1, z: 5 }, v: { x: 0.5, y: 2, z: -9 }, netHit: false, resting: false, wiggle: { A: 15, W: 9, t: 0 } };
  const path = predictPath(ball, 1, 1 / 120);
  const sim = { ...ball, p: { ...ball.p }, v: { ...ball.v }, wiggle: { ...ball.wiggle } };
  for (let i = 0; i < 60; i++) stepBall(sim, 1 / 120, []);
  const at = path[59];
  assert.ok(Math.hypot(at.p.x - sim.p.x, at.p.z - sim.p.z) < 1e-6, 'prediction matches the flight');
  const straight = predictPath({ ...ball, wiggle: null }, 1, 1 / 120)[59];
  assert.ok(Math.abs(straight.p.x - at.p.x) > 0.05, 'and it really wiggles');

  const drop = (soft) => {
    const b = { p: { x: 0, y: 0.5, z: -1 }, v: { x: 0, y: -2, z: 0 }, netHit: false, resting: false, soft };
    let peak = 0;
    let bounced = false;
    for (let i = 0; i < 240; i++) {
      const ev = [];
      stepBall(b, 1 / 120, ev);
      if (ev.length) bounced = true;
      if (bounced) peak = Math.max(peak, b.p.y);
    }
    return peak;
  };
  assert.ok(drop(true) < drop(false) * 0.8, 'soft ball bounces lower');
});

test('AI vs AI games with powers still finish legally', () => {
  for (const [a, b] of [
    ['sal', 'gabby'],
    ['tatho', 'boudreaux'],
    ['chompy', 'gabby'],
  ]) {
    const m = new Match({ home: char(a), away: char(b), difficulty: 'king', demo: true });
    let over = null;
    let powers = 0;
    const faults = {};
    m.on((t, d) => {
      if (t === 'power') powers++;
      if (t === 'fault') faults[d.kind] = (faults[d.kind] || 0) + 1;
      if (t === 'game-over') over = d;
    });
    m.start();
    for (let i = 0; i < 60 * 60 * 60 && !over; i++) m.update(1 / 60);
    assert.ok(over, `${a} vs ${b}: game finished`);
    assert.ok(powers > 0, `${a} vs ${b}: powers were used`);
    assert.ok(!faults['two-bounce'] && !faults.kitchen, `${a} vs ${b}: no volley-rule faults`);
  }
});

test('a high ball gets smashed: fast, steep and into the court most of the time', () => {
  let inCourt = 0;
  const N = 40;
  for (let i = 0; i < N; i++) {
    const m = new Match({ home: char('sal'), away: char('gabby'), difficulty: 'pro' });
    m.start();
    m.state = 'rally';
    m.rules.rally.hits = 3; // volleys allowed
    m.rules.rally.lastHitter = -1;
    m.home.x = 0;
    m.home.z = 2.6;
    m.ball.p = { x: 0.3, y: 1.6, z: 2.4 };
    m.ball.v = { x: 0, y: -1, z: 2 };
    let hit = null;
    m.on((t, d) => t === 'hit' && (hit = d));
    m.strike(m.home, { kind: 'auto', aim: 0.5, power: 0.8 }, 1, 'perfect', { bounced: false, d: 0.3 });
    assert.equal(hit.kind, 'smash');
    assert.ok(m.ball.v.y < 0, 'hit downwards');
    assert.ok(Math.hypot(m.ball.v.x, m.ball.v.z) > 12, 'and hard');
    const land = m.path.find((s) => s.bounces >= 1);
    if (land && !land.netHit && Math.abs(land.p.x) <= 3.09 && land.p.z < 0 && land.p.z > -6.75) inCourt++;
  }
  assert.ok(inCourt / N > 0.7, `smashes in: ${inCourt}/${N}`);
});
