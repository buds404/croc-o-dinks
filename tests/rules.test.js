import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Rules } from '../src/game/rules.js';
import { SIDE, COURT } from '../src/game/constants.js';

const H = SIDE.HOME;
const A = SIDE.AWAY;

test('server starts on the right and serves diagonally', () => {
  const r = new Rules();
  assert.equal(r.serveLane(), 1); // home player's right is +x
  assert.deepEqual(r.serviceBox(), { side: A, lane: -1 });
  r.onHit(H, { bounced: true });
  assert.equal(r.onBounce(-1.5, -4), null); // correct diagonal box
});

test('serve into the kitchen, the wrong box or long is a fault', () => {
  for (const [x, z, kind] of [
    [-1.5, -1.5, 'serve-kitchen'],
    [-1.5, -COURT.KITCHEN, 'serve-kitchen'],
    [1.5, -4, 'serve-out'],
    [-1.5, -7.5, 'serve-out'],
  ]) {
    const r = new Rules();
    r.onHit(H, { bounced: true });
    const f = r.onBounce(x, z);
    assert.equal(f.kind, kind, `${x},${z}`);
    assert.equal(f.faultBy, H);
  }
});

test('two-bounce rule: return and third shot may not be volleyed', () => {
  const r = new Rules();
  r.onHit(H, { bounced: true });
  const f = r.onHit(A, { bounced: false });
  assert.equal(f.kind, 'two-bounce');
  assert.equal(f.faultBy, A);

  const r2 = new Rules();
  r2.onHit(H, { bounced: true });
  r2.onBounce(-1, -4);
  assert.equal(r2.onHit(A, { bounced: true }), null);
  assert.equal(r2.onHit(H, { bounced: false }).kind, 'two-bounce');
});

test('kitchen volley is a fault, kitchen groundstroke is fine', () => {
  const r = new Rules();
  r.onHit(H, { bounced: true });
  r.onBounce(-1, -4);
  r.onHit(A, { bounced: true });
  r.onBounce(0, 3);
  r.onHit(H, { bounced: true });
  assert.equal(r.onHit(A, { bounced: true, feetInKitchen: true }), null);
  assert.equal(r.onHit(H, { bounced: false, feetInKitchen: true }).kind, 'kitchen');
});

test('only the server scores; losing the rally is a side out', () => {
  const r = new Rules();
  r.award({ winner: H });
  assert.equal(r.score[H], 1);
  assert.equal(r.serveLane(), -1); // odd score serves from the left
  const res = r.award({ winner: A });
  assert.equal(res.sideOut, true);
  assert.equal(r.server, A);
  assert.equal(r.score[A], 0);
  assert.equal(r.call(), '0-1');
});

test('game to 11, win by 2', () => {
  const r = new Rules();
  r.score[H] = 10;
  r.score[A] = 10;
  r.award({ winner: H });
  assert.equal(r.winner, null);
  r.award({ winner: H });
  assert.equal(r.winner, H);
});

test('second bounce on a side ends the rally against that side', () => {
  const r = new Rules();
  r.onHit(H, { bounced: true });
  r.onBounce(-1, -4);
  const f = r.onBounce(-1, -5);
  assert.equal(f.faultBy, A);
});

test('ball out after the serve is a fault on the hitter', () => {
  const r = new Rules();
  r.onHit(H, { bounced: true });
  r.onBounce(-1, -4);
  r.onHit(A, { bounced: true });
  const f = r.onBounce(3.5, 3);
  assert.equal(f.kind, 'out');
  assert.equal(f.faultBy, A);
});
