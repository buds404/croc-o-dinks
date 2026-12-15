import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../src/game/match.js';
import { ROSTER_STATS } from './fixtures.js';

test('two AIs play complete, legal games at every level', () => {
  for (const difficulty of ['rookie', 'pro', 'king']) {
    for (let g = 0; g < 3; g++) {
      const m = new Match({ home: ROSTER_STATS[0], away: ROSTER_STATS[2], difficulty, demo: true });
      const faults = {};
      let over = null;
      m.on((type, d) => {
        if (type === 'fault') faults[d.kind] = (faults[d.kind] || 0) + 1;
        if (type === 'game-over') over = d;
      });
      m.start();
      for (let i = 0; i < 60 * 60 * 60 && !over; i++) m.update(1 / 60);
      assert.ok(over, `${difficulty}: game finished`);
      const [a, b] = [over.score[1], over.score[-1]];
      assert.ok(Math.max(a, b) >= 11 && Math.abs(a - b) >= 2, `${difficulty}: final score ${a}-${b}`);
      assert.ok(!faults['two-bounce'] && !faults.kitchen, `${difficulty}: AI never breaks volley rules`);
    }
  }
});

test('a human tap returns the ball', () => {
  const m = new Match({ home: ROSTER_STATS[0], away: ROSTER_STATS[1], difficulty: 'rookie' });
  let humanHits = 0;
  m.on((type, d) => type === 'hit' && d.human && humanHits++);
  m.start();
  for (let i = 0; i < 60 * 20; i++) {
    if (m.state === 'serve' && m.rules.server === 1 && m.stateT > 0.5) m.humanShot({ kind: 'auto', aim: null });
    if (m.state === 'rally' && m.rules.rally.lastHitter === -1 && !m.home.armed && m.canReach(m.home)) {
      m.humanShot({ kind: 'auto', aim: null });
    }
    m.update(1 / 60);
  }
  assert.ok(humanHits >= 3, `human hit ${humanHits} times`);
});
