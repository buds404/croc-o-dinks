import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, loadSettings } from '../src/settings.js';
import { PLAYER_LINES, VOICES, lineFor, playerLines } from '../src/game/talk.js';
import { ROSTER_IDS } from './fixtures.js';

function withStorage(value, fn) {
  const store = { 'cod:settings': value };
  globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => (store[k] = v) };
  try {
    return fn();
  } finally {
    delete globalThis.localStorage;
  }
}

test('settings default to manual movement and a calm crowd', () => {
  const s = withStorage(null, loadSettings);
  assert.deepEqual(s, DEFAULTS);
  assert.equal(s.movement, 'manual');
  assert.equal(s.crowd, 'calm');
});

test('bad or tampered settings fall back to safe defaults', () => {
  const s = withStorage(JSON.stringify({ volume: 900, crowd: '<script>', movement: 'teleport', umpire: 'yes', talk: false }), loadSettings);
  assert.equal(s.volume, 100);
  assert.equal(s.crowd, DEFAULTS.crowd);
  assert.equal(s.movement, DEFAULTS.movement);
  assert.equal(s.umpire, DEFAULTS.umpire);
  assert.equal(s.talk, false);
  assert.deepEqual(withStorage('not json', loadSettings), DEFAULTS);
});

test('every character can trash talk, and quick-chat fits the menu', () => {
  for (const id of ROSTER_IDS) {
    for (const mood of ['reply', 'won', 'lost']) {
      assert.ok(VOICES[id][mood].length > 0, `${id} ${mood}`);
      assert.equal(typeof lineFor(id, mood), 'string');
    }
  }
  for (const species of ['croc', 'gator']) {
    const lines = playerLines(species);
    assert.equal(lines.length, 6);
    assert.ok(lines.every((l) => !l.vs || l.vs === species));
  }
  assert.ok(PLAYER_LINES.every((l) => l.text.length <= 30));
});
