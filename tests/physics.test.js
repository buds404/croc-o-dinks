import { test } from 'node:test';
import assert from 'node:assert/strict';
import { solveShot, flight, heightAtNet } from '../src/game/physics.js';
import { netHeightAt } from '../src/game/constants.js';

test('solved shots land on target and clear the net', () => {
  const from = { x: 1, y: 0.8, z: 6 };
  for (const [target, T] of [
    [{ x: -1, z: -1.2 }, 1.1],
    [{ x: 2, z: -6 }, 0.6],
    [{ x: 0, z: -5 }, 0.3], // too flat, must be raised
  ]) {
    const { v, T: t } = solveShot(from, target, T);
    const s = flight(from, v, t);
    assert.ok(Math.abs(s.p.x - target.x) < 1e-6);
    assert.ok(Math.abs(s.p.z - target.z) < 1e-6);
    const n = heightAtNet(from, v);
    assert.ok(n.y > netHeightAt(n.x) + 0.1, `net clearance ${n.y}`);
  }
});
