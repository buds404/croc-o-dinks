import '@fontsource/lilita-one/latin-400.css';
import '@fontsource/baloo-2/latin-500.css';
import '@fontsource/baloo-2/latin-700.css';
import './style.css';
import * as THREE from 'three';
import { buildWorld } from './scene/world.js';
import { buildCrowd } from './scene/crowd.js';
import { buildBallView } from './scene/ball.js';
import { ROSTER, buildCharacter, getCharacter, disposeCharacter } from './scene/characters.js';
import { Match, SMASH } from './game/match.js';
import { SIDE, clamp, lerp } from './game/constants.js';
import { Sound } from './audio.js';
import { Input } from './input.js';
import { Screens } from './ui/screens.js';
import { makePortraits } from './scene/portraits.js';
import { CROWD_LEVELS, hasSavedSettings, loadSettings, saveSettings } from './settings.js';
import { lineFor, playerLines } from './game/talk.js';

performance.mark('cod:js');

// The loading screen lives in index.html so it shows before any JavaScript arrives.
const boot = document.getElementById('boot');
function bootProgress(fraction, label) {
  boot?.style.setProperty('--p', String(fraction));
  const l = boot?.querySelector('.boot-label');
  if (l && label) l.textContent = label;
}
// Lets the browser paint the loading screen between the heavy steps.
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

bootProgress(0.3, 'Building the bayou...');
await nextFrame();

const canvas = document.getElementById('scene');
const touchLayer = document.getElementById('touch');
const uiRoot = document.getElementById('ui');

// Phones and tablets get the lighter setup (lower resolution cap, smaller shadow map)
// whatever their core count: fill rate, not the CPU, is what makes them stutter.
const touchDevice = matchMedia('(pointer: coarse)').matches;
const lowPower = touchDevice && (navigator.hardwareConcurrency || 4) <= 4;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const quality = { ratio: Math.min(window.devicePixelRatio || 1, lowPower ? 1.25 : touchDevice ? 1.5 : 2), slow: 0, avg: 1 / 60, settle: 3, shadows: true };
renderer.setPixelRatio(quality.ratio);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
const world = buildWorld(scene, { quality: touchDevice ? 'medium' : 'high' });
bootProgress(0.55, 'Filling the stands...');
await nextFrame();
const crowd = buildCrowd(scene);
const ballView = buildBallView(scene);
performance.mark('cod:world');
bootProgress(0.75, 'Waking up the crocs...');
await nextFrame();

// Ring at the human player's feet that lights up when the ball is in reach.
const reachRing = new THREE.Mesh(
  new THREE.RingGeometry(0.86, 0.95, 40),
  new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }),
);
reachRing.rotation.x = -Math.PI / 2;
reachRing.renderOrder = 2;
reachRing.visible = false;
scene.add(reachRing);

// Timing ring: closes in on the reach ring as the ball arrives. Swing when they meet.
const timingRing = new THREE.Mesh(
  new THREE.RingGeometry(0.9, 0.95, 48),
  new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }),
);
timingRing.rotation.x = -Math.PI / 2;
timingRing.renderOrder = 2;
timingRing.visible = false;
scene.add(timingRing);

// Glowing auras under players while a timed power (Zoomies, The Wall) is running.
const auras = [0, 1].map(() => {
  const m = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 1.05, 40),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }),
  );
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = 2;
  m.visible = false;
  scene.add(m);
  return m;
});

const sound = new Sound();
// Portraits are drawn after the game is on screen; see ensurePortraits().
const portraits = {};
const screens = new Screens(uiRoot, { sound, portraits });

const prefs = loadPrefs();
const config = loadSettings();
// First visit with reduced motion asked for in the system settings: no camera shake.
if (reducedMotion && !hasSavedSettings()) config.shake = false;
const app = {
  mode: 'title',
  match: null,
  rigs: null,
  paused: false,
  pauseEl: null,
  howtoEl: null,
  settings: prefs,
  config,
  settingsEl: null,
  bubbles: [],
  tauntMenu: null,
  lastTaunt: -10,
  orbit: 0,
  shake: 0,
  hitStop: 0,
  needsRender: true,
  hits: 0,
  camPos: new THREE.Vector3(0, 6, 14),
  camLook: new THREE.Vector3(0, 0, -1),
};

const input = new Input(touchLayer, {
  onShot: (intent) => {
    if (!app.match || app.paused || app.mode !== 'playing') return;
    sound.unlock();
    if (intent.swipe) screens.swipeTrail(intent.swipe);
    app.match.humanShot(intent);
  },
  onMove: (dir) => app.match && app.mode === 'playing' && app.match.setManualMove(dir),
  onPause: () => {
    if (app.settingsEl && !app.howtoEl) {
      closeSettings();
      return;
    }
    if (app.howtoEl) {
      const firstTime = !localStorage.getItem('cod:seenHowTo');
      closeHowTo();
      if (firstTime && app.mode === 'playing' && !app.pauseEl) resume();
      return;
    }
    if (app.mode !== 'playing') {
      if (app.howtoEl) closeHowTo();
      return;
    }
    if (app.paused) resume();
    else pause();
  },
  onTaunt: () => toggleTaunt(),
  onPower: () => humanPower(),
  onTauntPick: (i) => {
    if (!app.tauntMenu) return false;
    const lines = playerLines(app.awayDef.species);
    if (lines[i]) pickTaunt(lines[i].text);
    return true;
  },
  onMute: () => {
    sound.unlock();
    sound.setMuted(!sound.muted);
    uiRoot.querySelectorAll('.icon-btn[aria-label="Toggle sound"]').forEach((b) => b.repaint?.());
  },
});

function applyConfig() {
  const c = app.config;
  sound.setVolume(c.volume / 100);
  // Crowd noise follows the Crowd level, never fully silent unless Crowd sounds is off.
  sound.setCrowd(c.crowdSounds ? Math.max(0.2, CROWD_LEVELS[c.crowd]) : 0);
  sound.setUmpire(c.umpire);
  crowd.setLiveliness(CROWD_LEVELS[c.crowd]);
  input.manual = c.movement === 'manual';
  if (app.match && !app.match.home.ai) app.match.assist = c.movement === 'auto';
  app.settings.difficulty = c.difficulty;
}
applyConfig();

// ------------------------------------------------------------------ powers

function humanPower() {
  if (!app.match || app.paused || app.mode !== 'playing') return;
  sound.unlock();
  app.match.usePower(SIDE.HOME);
}

function buzz(ms) {
  if (app.config.haptics && navigator.vibrate) navigator.vibrate(ms);
}

// ------------------------------------------------------------------ trash talk

function toggleTaunt() {
  if (app.mode !== 'playing' || app.paused || !app.config.talk) return;
  if (app.tauntMenu) {
    closeTaunt();
    return;
  }
  sound.ui();
  app.tauntMenu = screens.tauntMenu(playerLines(app.awayDef.species), pickTaunt);
}

function closeTaunt() {
  app.tauntMenu?.remove();
  app.tauntMenu = null;
}

function pickTaunt(text) {
  closeTaunt();
  const now = performance.now() / 1000;
  if (now - app.lastTaunt < 2.5) return; // no spamming
  app.lastTaunt = now;
  say(SIDE.HOME, text);
  sound.ribbit(0, 0.08);
  // The opponent always has something to say back.
  setTimeout(() => app.mode === 'playing' && say(SIDE.AWAY, lineFor(app.awayDef.id, 'reply')), 1100);
}

/** Shows a speech bubble over a player for a couple of seconds. */
function say(side, text) {
  if (!app.config.talk || app.mode !== 'playing') return;
  for (const b of app.bubbles.filter((b) => b.side === side)) b.until = 0;
  const el = screens.bubble(text, side === SIDE.HOME ? 'home' : 'away');
  if (el) app.bubbles.push({ el, side, until: performance.now() + 2600 });
}

function updateBubbles() {
  const now = performance.now();
  const m = app.match;
  app.bubbles = app.bubbles.filter((b) => {
    if (now > b.until || !m) {
      b.el.classList.add('fade');
      setTimeout(() => b.el.remove(), 300);
      return false;
    }
    const p = b.side === SIDE.HOME ? m.home : m.away;
    const def = b.side === SIDE.HOME ? app.homeDef : app.awayDef;
    const pos = project(p.x, 2.05 * (def.scale || 1), p.z);
    // Keep the bubble on screen; the tail still points at the speaker.
    // Measure once: reading layout every frame forces the browser to recalculate it.
    if (!b.w) b.w = b.el.offsetWidth;
    const half = b.w / 2;
    const x = Math.max(half + 8, Math.min(window.innerWidth - half - 8, pos.x));
    b.el.style.left = `${x}px`;
    b.el.style.top = `${pos.y}px`;
    b.el.style.setProperty('--tail', `${Math.max(16, Math.min(b.w - 16, half + pos.x - x))}px`);
    return true;
  });
}

function openSettings() {
  sound.ui();
  app.settingsEl?.remove();
  app.settingsEl = screens.settings({
    values: app.config,
    onChange: (next) => {
      app.config = next;
      saveSettings(next);
      applyConfig();
    },
    onClose: closeSettings,
    onHowTo: () => openHowTo(),
  });
}

function closeSettings() {
  sound.ui();
  app.settingsEl?.remove();
  app.settingsEl = null;
}

window.addEventListener('pointerdown', () => sound.unlock(), { capture: true });
window.addEventListener('keydown', () => sound.unlock(), { capture: true });
document.addEventListener('visibilitychange', () => {
  if (document.hidden && app.mode === 'playing' && !app.paused) pause();
});

// ------------------------------------------------------------------ flow

function loadPrefs() {
  const fallback = { character: 'chompy', difficulty: 'pro', length: 11 };
  try {
    const p = JSON.parse(localStorage.getItem('cod:prefs') || '{}');
    return {
      character: ROSTER.some((c) => c.id === p.character) ? p.character : fallback.character,
      difficulty: ['rookie', 'pro', 'king'].includes(p.difficulty) ? p.difficulty : fallback.difficulty,
      length: p.length === 7 ? 7 : 11,
    };
  } catch {
    return fallback;
  }
}

function savePrefs() {
  localStorage.setItem('cod:prefs', JSON.stringify(app.settings));
}

function showTitle() {
  closeTaunt();
  app.bubbles = [];
  app.mode = 'title';
  app.paused = false;
  document.body.classList.remove('playing');
  input.enabled = false;
  startDemo();
  screens.title({
    onPlay: () => {
      sound.ui();
      showSelect();
    },
    onHowTo: () => openHowTo(),
    onSettings: () => openSettings(),
  });
}

function openHowTo() {
  sound.ui();
  app.howtoEl = screens.howTo({ onClose: closeHowTo });
}

function closeHowTo() {
  sound.ui();
  app.howtoEl?.remove();
  app.howtoEl = null;
  localStorage.setItem('cod:seenHowTo', '1');
}

function showSelect() {
  ensurePortraits();
  app.mode = 'select';
  screens.select({
    initial: app.settings,
    onBack: () => {
      sound.ui();
      showTitle();
    },
    onStart: (choice) => {
      sound.ui();
      app.settings = choice;
      app.config = { ...app.config, difficulty: choice.difficulty };
      saveSettings(app.config);
      savePrefs();
      startGame();
    },
  });
}

function pickOpponent(me) {
  const rivals = ROSTER.filter((c) => c.species !== me.species);
  return rivals[Math.floor(Math.random() * rivals.length)];
}

function startDemo() {
  const crocs = ROSTER.filter((c) => c.species === 'croc');
  const gators = ROSTER.filter((c) => c.species === 'gator');
  const a = crocs[Math.floor(Math.random() * crocs.length)];
  const b = gators[Math.floor(Math.random() * gators.length)];
  setupMatch(a, b, { difficulty: 'pro', length: 11, demo: true });
  crowd.setBase(0.15);
}

function startGame() {
  ensurePortraits();
  const me = getCharacter(app.settings.character);
  const opp = pickOpponent(me);
  closeTaunt();
  app.bubbles = [];
  setupMatch(me, opp, { ...app.settings, demo: false });
  app.mode = 'playing';
  app.paused = false;
  app.hits = 0;
  document.body.classList.add('playing');
  input.enabled = true;
  screens.showHud({
    home: me,
    away: opp,
    onPause: pause,
    stickHint: touchFirst && app.config.movement === 'manual',
    onTaunt: app.config.talk ? () => toggleTaunt() : null,
    onPower: () => humanPower(),
  });
  screens.updateScore(app.match.rules.score, app.match.rules.server, app.match.rules.call());
  crowd.setBase(0.1);
  // A quick intro, then the first serve.
  screens.callout(`${me.species === 'croc' ? 'Crocs' : 'Gators'} vs ${opp.species === 'croc' ? 'Crocs' : 'Gators'}!`, 'good', 'First to ' + app.settings.length);
  sound.cheer(0.4);
  app.match.start();
  if (!localStorage.getItem('cod:seenHowTo')) {
    pause();
    app.pauseEl?.remove();
    app.pauseEl = null;
    app.howtoEl = screens.howTo({
      onClose: () => {
        closeHowTo();
        resume();
      },
    });
  }
}

function setupMatch(home, away, { difficulty, length, demo }) {
  if (app.rigs) for (const r of app.rigs) { scene.remove(r.root); disposeCharacter(r); }
  const firstServer = demo ? (Math.random() < 0.5 ? SIDE.HOME : SIDE.AWAY) : SIDE.HOME;
  app.match = new Match({ home, away, difficulty, target: length, firstServer, demo, assist: app.config.movement === 'auto' });
  app.homeDef = home;
  app.awayDef = away;
  const rh = buildCharacter(home);
  const ra = buildCharacter(away);
  rh.root.traverse((o) => o.isMesh && (o.castShadow = o.castShadow));
  scene.add(rh.root, ra.root);
  app.rigs = [rh, ra];
  // Give the near player its own fadeable materials now, not mid-rally.
  if (!demo) rh.setFade(0.99);
  app.match.on(onMatchEvent);
  warmUp();
  if (demo) app.match.start();
  ballView.clearTrail();
}

function pause() {
  if (app.mode !== 'playing' || app.paused) return;
  closeTaunt();
  app.paused = true;
  app.needsRender = true;
  input.enabled = false;
  app.match?.setManualMove(null);
  app.pauseEl = screens.pause({
    onResume: resume,
    onRestart: () => {
      app.pauseEl?.remove();
      startGame();
    },
    onQuit: () => showTitle(),
    onHowTo: () => openHowTo(),
    onSettings: () => openSettings(),
  });
}

function resume() {
  app.pauseEl?.remove();
  app.pauseEl = null;
  app.paused = false;
  input.enabled = app.mode === 'playing';
  sound.ui();
}

// ------------------------------------------------------------------ match events

const FAULT_TEXT = {
  out: 'Out!',
  net: 'Net!',
  kitchen: 'Kitchen fault!',
  'two-bounce': 'Let it bounce!',
  'serve-kitchen': 'Short serve!',
  'serve-out': 'Serve out!',
};

function onMatchEvent(type, d) {
  const m = app.match;
  const playing = app.mode === 'playing';
  switch (type) {
    case 'hit': {
      sound.paddle(clamp(d.speed / 20, 0.2, 1));
      const hitter = d.side === SIDE.HOME ? m.home : m.away;
      const powerColor = d.special ? hitter.power.color : null;
      ballView.puff(d.x, d.y, d.z, powerColor ?? 0xffffff, false);
      ballView.setPower(powerColor);
      const smash = d.kind === 'smash';
      if ((d.speed > 17 || smash || d.special === 'rocket') && app.config.shake) app.shake = smash ? 0.18 : 0.12;
      // A hair of hit-stop sells perfect contact, smashes and power shots.
      if (playing && (d.special || smash || (d.human && d.timing === 'perfect'))) app.hitStop = d.special || smash ? 0.08 : 0.05;
      if (playing && d.human) buzz(d.timing === 'perfect' || d.special || smash ? 24 : 10);
      if (smash) {
        crowd.cheer(0.7);
        if (playing) sound.cheer(0.35);
      }
      if (playing && d.human) {
        app.hits++;
        const pos = project(m.home.x, 1.9, m.home.z);
        const label = d.kind === 'serve' ? null : d.timing === 'perfect' ? 'Perfect!' : d.timing === 'good' ? 'Good' : d.timing === 'early' ? 'Early!' : d.timing === 'late' ? 'Late!' : null;
        const shotName = { dink: 'Dink', drive: 'Drive!', lob: 'Lob', serve: 'Serve', smash: 'SMASH!' }[d.kind];
        if (label) screens.popup(label, pos.x, pos.y - 30, d.timing);
        if (shotName && d.kind !== 'serve') screens.popup(shotName, pos.x, pos.y + 4, smash ? 'smash' : '');
      }
      if (playing) updateHint();
      break;
    }
    case 'power': {
      const who = d.side === SIDE.HOME ? app.homeDef : app.awayDef;
      const rig = app.rigs[d.side === SIDE.HOME ? 0 : 1];
      rig.setMood('cheer', 0.5);
      if (playing) {
        sound.cheer(0.35);
        screens.callout(`${d.power.name}!`, d.human ? 'good power' : 'bad power', d.human ? d.power.blurb : `${who.name} powers up`);
        if (d.human) buzz(30);
      }
      break;
    }
    case 'energy-full':
      if (playing && d.side === SIDE.HOME) {
        sound.ui();
        const pos = project(m.home.x, 2.2, m.home.z);
        screens.popup('Power ready!', pos.x, pos.y, 'perfect');
      }
      break;
    case 'fever':
      crowd.cheer(0.8);
      if (playing) {
        sound.cheer(0.5);
        screens.callout('Rally fever!', 'fever', `${d.rally} shots: energy boost`);
      }
      break;
    case 'whiff':
      if (playing) {
        const pos = project(m.home.x, 1.9, m.home.z);
        screens.popup('Whiff!', pos.x, pos.y, 'late');
      }
      break;
    case 'bounce':
      if (d.speed > 0.8) {
        sound.bounce(d.speed);
        ballView.puff(d.x, 0, d.z, 0xffffff, true);
      }
      break;
    case 'net':
      sound.net();
      break;
    case 'fault': {
      sound.whistle();
      const winner = d.winner;
      const loserRig = app.rigs[winner === SIDE.HOME ? 1 : 0];
      const winnerRig = app.rigs[winner === SIDE.HOME ? 0 : 1];
      winnerRig.setMood('cheer', 1.6);
      loserRig.setMood('sad', 1.4);
      const big = d.rally >= 8;
      crowd.cheer(big ? 1 : 0.5);
      if (playing) {
        const humanWon = winner === SIDE.HOME;
        if (humanWon) sound.cheer(big ? 0.9 : 0.5);
        else sound.groan();
        const pointOrSide = winner === m.rules.server ? 'Point!' : 'Side out!';
        let text;
        if (d.kind === 'double-bounce') text = humanWon ? (big ? 'What a rally!' : 'Winner!') : 'Missed it!';
        else text = FAULT_TEXT[d.kind] || 'Fault!';
        screens.callout(text, humanWon ? 'good' : 'bad', `${pointOrSide}${big ? `  ${d.rally}-shot rally` : ''}`);
        // Now and then the opponent has an opinion about the point.
        if (Math.random() < (humanWon ? (big ? 0.5 : 0.2) : 0.35)) {
          setTimeout(() => say(SIDE.AWAY, lineFor(app.awayDef.id, humanWon ? 'lost' : 'won')), 900);
        }
        screens.setHint(null);
      }
      break;
    }
    case 'point':
      if (playing) screens.updateScore(d.score, d.server, d.call);
      app.sideOut = d.sideOut;
      break;
    case 'serve-ready':
      ballView.clearTrail();
      ballView.setPower(null);
      if (playing) {
        updateHint();
        sound.say(umpireCall(m));
      }
      break;
    case 'game-over':
      if (!playing) {
        // The title demo just keeps going.
        setTimeout(() => app.mode === 'title' && startDemo(), 1500);
        return;
      }
      input.enabled = false;
      sound.say(`Game. ${d.winner === SIDE.HOME ? 'You win' : `${app.awayDef.species === 'croc' ? 'Crocs' : 'Gators'} win`}, ${Math.max(d.score[SIDE.HOME], d.score[SIDE.AWAY])} to ${Math.min(d.score[SIDE.HOME], d.score[SIDE.AWAY])}.`);
      setTimeout(() => {
        if (app.mode !== 'playing') return;
        const won = d.winner === SIDE.HOME;
        if (won) sound.win();
        else sound.lose();
        app.mode = 'results';
        document.body.classList.remove('playing');
        app.rigs[won ? 0 : 1].setMood('cheer', 99);
        app.rigs[won ? 1 : 0].setMood('sad', 99);
        crowd.setBase(won ? 0.8 : 0.3);
        screens.results({
          won,
          home: app.homeDef,
          away: app.awayDef,
          score: d.score,
          stats: d.stats,
          onAgain: () => {
            sound.ui();
            startGame();
          },
          onChange: () => {
            sound.ui();
            showSelect();
          },
          onMenu: () => {
            sound.ui();
            showTitle();
          },
        });
      }, 1400);
      break;
    default:
  }
}

const touchFirst = matchMedia('(pointer: coarse)').matches;

/** What the umpire says before each serve: "Side out. 4, 2. Game point." */
function umpireCall(m) {
  const r = m.rules;
  const a = r.score[r.server];
  const b = r.score[r.receiver];
  const parts = [];
  if (app.sideOut) parts.push('Side out.');
  app.sideOut = false;
  parts.push(`${a}, ${b}.`);
  if (a >= r.target - 1 && a > b) parts.push('Game point.');
  return parts.join(' ');
}

function updateHint() {
  const m = app.match;
  if (!m || app.mode !== 'playing') return;
  if (m.state === 'serve') {
    if (m.rules.server === SIDE.HOME) {
      screens.setHint(touchFirst ? ['Swipe up to serve'] : [{ key: 'Space' }, ' or click to serve']);
    } else screens.setHint(['Get ready...']);
    return;
  }
  if (app.hits < 4) {
    const manual = app.config.movement === 'manual';
    if (touchFirst) screens.setHint([manual ? 'Drag on the left to move, tap or swipe on the right to hit' : 'Tap or swipe when the ball reaches you']);
    else screens.setHint([...(manual ? [{ key: 'WASD' }, ' move  ', { key: 'Space' }] : [{ key: 'Space' }]), '/', { key: 'J' }, { key: 'K' }, { key: 'L' }, ' or click to hit']);
  } else screens.setHint(null);
}

// ------------------------------------------------------------------ rendering

/**
 * Compiles shaders for everything in the scene, hidden things included (the landing
 * marker, timing ring, trails, auras). Otherwise each one compiles the first time it
 * appears, which is exactly the mid-rally stutter you feel on a phone.
 */
function warmUp() {
  const hidden = [];
  scene.traverse((o) => {
    if (!o.visible) {
      hidden.push(o);
      o.visible = true;
    }
  });
  let ready;
  try {
    ready = Promise.resolve(renderer.compileAsync(scene, camera)).catch(() => {});
  } catch {
    ready = Promise.resolve();
  }
  // compile() walks the scene synchronously, so visibility can be restored right away.
  for (const o of hidden) o.visible = false;
  return ready;
}

const tmp = new THREE.Vector3();
function project(x, y, z) {
  tmp.set(x, y, z).project(camera);
  return { x: (tmp.x * 0.5 + 0.5) * window.innerWidth, y: (-tmp.y * 0.5 + 0.5) * window.innerHeight };
}

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // Portrait phones need a wider view to keep the whole court in frame.
  camera.fov = camera.aspect >= 1.2 ? 46 : camera.aspect >= 0.8 ? 56 : 66;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', () => {
  resize();
  app.needsRender = true;
});
resize();

function syncRig(rig, p, ball, dt) {
  rig.root.position.set(p.x, 0, p.z);
  const base = p.side === SIDE.HOME ? Math.PI : 0;
  const toBall = clamp((ball.p.x - p.x) * 0.25 * -p.side, -0.5, 0.5);
  const target = base + toBall;
  rig.root.rotation.y = lerp(rig.root.rotation.y, target, Math.min(1, dt * 12));
  rig.speed = p.moving || 0;
  // Velocity in the model's frame: models face +z and the home player is turned around.
  const flip = p.side === SIDE.HOME ? -1 : 1;
  rig.move.x = (p.vx || 0) * flip;
  rig.move.z = (p.vz || 0) * flip;
  // Hold a backswing while the ball approaches; swing through on the contact frame.
  const serving = app.match.state === 'serve' && app.match.rules.server === p.side && app.match.stateT > 0.3;
  if (p.windup) rig.prepare(p.windup.side, p.windup.kind);
  else if (serving) rig.prepare(1, 'serve');
  else rig.relax();
  if (p.rigSwing) {
    const s = p.rigSwing;
    // Models face +z; the home player is turned around, so flip x into the model's frame.
    const localX = (s.dx || 0) * (p.side === SIDE.HOME ? -1 : 1);
    rig.strike(s.side, s.kind === 'whiff' ? 'drive' : s.kind, localX);
    p.rigSwing = null;
  }
  rig.update(dt);
}

const camDesired = new THREE.Vector3();
const camLookDesired = new THREE.Vector3();

function updateCamera(dt) {
  const m = app.match;
  const aspect = camera.aspect;
  if (app.mode === 'title' || app.mode === 'select') {
    app.orbit += dt * 0.06;
    const r = 15.5;
    const a = Math.sin(app.orbit) * 0.75;
    app.camPos.set(Math.sin(a) * r, 6.5, Math.cos(a) * r);
    app.camLook.set(0, 0.6, -0.5);
    camera.position.lerp(app.camPos, Math.min(1, dt * 2));
  } else {
    const hx = m.home.x;
    const portrait = aspect < 0.8;
    // Higher and a touch further back than before, so your own player hides less of the court.
    const back = portrait ? 7.8 : aspect < 1.2 ? 7.4 : 6.9;
    const up = portrait ? 6.8 : 6.1;
    camDesired.set(hx * 0.3 + m.ball.p.x * 0.08, up, Math.max(m.home.z, 5.4) + back);
    app.camPos.lerp(camDesired, Math.min(1, dt * 3));
    camLookDesired.set(hx * 0.18 + m.ball.p.x * 0.1, 0, portrait ? -1.7 : -2.3);
    app.camLook.lerp(camLookDesired, Math.min(1, dt * 3));
    camera.position.copy(app.camPos);
  }
  if (app.shake > 0) {
    app.shake -= dt;
    camera.position.x += (Math.random() - 0.5) * app.shake * 0.6;
    camera.position.y += (Math.random() - 0.5) * app.shake * 0.6;
  }
  camera.lookAt(app.camLook);
}

let last = performance.now();
let elapsed = 0;
function frame(now) {
  const raw = (now - last) / 1000;
  const dt = Math.min(0.05, raw);
  last = now;
  elapsed += dt;
  const m = app.match;
  const frozen = app.paused;
  if (m && !frozen) {
    // Hit-stop: the rally freezes for a few frames on big contact; the world keeps breathing.
    const stopped = app.hitStop > 0;
    if (stopped) app.hitStop -= dt;
    else m.update(dt);
    const rdt = stopped ? 0 : dt;
    syncRig(app.rigs[0], m.home, m.ball, rdt);
    syncRig(app.rigs[1], m.away, m.ball, rdt);
    const fast = m.state === 'rally' && (Math.hypot(m.ball.v.x, m.ball.v.z) > 9 || ballView.powered);
    ballView.sync(m.ball, rdt, fast);
    crowd.watch(m.ball.p.x);
    updateMarkers(m);
    updateAuras(m, elapsed);
    updateBubbles();
    if (app.mode === 'playing') screens.updateEnergy(m.home, m.away);
  }
  if (!frozen) {
    world.update(elapsed, dt);
    crowd.update(elapsed, dt);
    ballView.update(dt, camera);
    updateCamera(dt);
    if (m) updateNearFade(m, dt);
    adaptQuality(raw);
  }
  // While paused the picture doesn't change, so don't keep the GPU busy redrawing it.
  if (!frozen || app.needsRender) {
    renderer.render(scene, camera);
    app.needsRender = false;
  }
  requestAnimationFrame(frame);
}

/**
 * Fades your own player when they stand between the camera and the ball,
 * so you can always see what's coming.
 */
function updateNearFade(m, dt) {
  const rig = app.rigs?.[0];
  if (!rig) return;
  let target = 1;
  if (app.mode === 'playing' && m.state !== 'serve') {
    const me = m.home;
    const s = app.homeDef.scale || 1;
    const feet = project(me.x, 0, me.z);
    const head = project(me.x, 2.0 * s, me.z);
    const side = project(me.x + 0.65 * s, 1, me.z);
    const mid = project(me.x, 1, me.z);
    const half = Math.abs(side.x - mid.x);
    const b = project(m.ball.p.x, m.ball.p.y, m.ball.p.z);
    const behind = m.ball.p.z < me.z - 0.2; // further from the camera than the player
    if (behind && Math.abs(b.x - feet.x) < half && b.y > head.y && b.y < feet.y) target = 0.38;
  }
  const cur = rig.fade ?? 1;
  rig.setFade(cur + (target - cur) * Math.min(1, dt * 12));
}

function updateAuras(m, t) {
  [m.home, m.away].forEach((p, i) => {
    const a = auras[i];
    const on = !!p.boost && m.time <= p.boost.until && app.mode !== 'title';
    a.visible = on;
    if (!on) return;
    a.material.color.set(p.power.color);
    a.position.set(p.x, 0.03, p.z);
    a.scale.setScalar(1 + Math.sin(t * 10) * 0.08);
    a.material.opacity = 0.35 + Math.sin(t * 10) * 0.15;
  });
}

/**
 * Keeps the frame rate up on slower devices: if frames stay slow for a couple of
 * seconds, render at a lower resolution, and as a last step turn off shadows.
 */
function adaptQuality(raw) {
  if (document.hidden || raw > 0.25) return; // tab switches and hiccups aren't slowness
  if (quality.settle > 0) {
    quality.settle -= raw;
    return;
  }
  quality.avg += (raw - quality.avg) * 0.05;
  if (quality.avg > 1 / 45) quality.slow += raw;
  else quality.slow = Math.max(0, quality.slow - raw * 0.5);
  if (quality.slow < 2.5) return;
  quality.slow = 0;
  quality.settle = 2;
  quality.avg = 1 / 60;
  if (quality.ratio > 1) {
    quality.ratio = Math.max(1, quality.ratio - 0.25);
    renderer.setPixelRatio(quality.ratio);
    resize();
  } else if (quality.shadows) {
    quality.shadows = false;
    renderer.shadowMap.enabled = false;
    scene.traverse((o) => {
      if (o.material) for (const mat of [].concat(o.material)) mat.needsUpdate = true;
    });
  }
}

function updateMarkers(m) {
  const playing = app.mode === 'playing';
  reachRing.visible = playing && m.state !== 'over';
  timingRing.visible = false;
  if (!playing) {
    ballView.hideMarker();
    return;
  }
  const me = m.home;
  reachRing.position.set(me.x, 0.035, me.z);
  reachRing.scale.setScalar(m.reachOf(me) / 0.95);
  const inReach = !!m.canReach(me);
  // Orange means the ball is high enough to smash.
  const smashable = inReach && m.ball.p.y >= SMASH.HEIGHT;
  reachRing.material.color.set(smashable ? 0xff7a59 : inReach ? 0x7dff8a : 0xffffff);
  reachRing.material.opacity = inReach ? 0.85 : 0.3;
  // Timing cue: starts wide and shrinks onto the reach ring at the moment of contact.
  const eta = me.eta;
  if (m.state === 'rally' && eta !== null && eta > -0.05 && eta < 0.7 && !me.letGo) {
    const r = m.reachOf(me) / 0.95;
    timingRing.visible = true;
    timingRing.position.set(me.x, 0.04, me.z);
    timingRing.scale.setScalar(r * (1 + Math.max(0, eta) * 2.2));
    const sweet = Math.abs(eta) < 0.12;
    timingRing.material.color.set(sweet ? 0x7dff8a : 0xffd23f);
    timingRing.material.opacity = sweet ? 1 : 0.75;
  }
  // Show where the ball will land when it is coming our way.
  const incoming = m.state === 'rally' && m.rules.rally.lastHitter === SIDE.AWAY && m.rules.rally.bounces[SIDE.HOME] === 0;
  if (incoming && m.path && app.config.marker) {
    const land = m.path.find((p) => p.bounces >= 1);
    if (land && land.p.z > 0) {
      const mustBounce = !m.rules.volleyAllowed();
      ballView.showMarker(land.p.x, land.p.z, mustBounce ? 0xffd23f : 0xffffff);
    } else ballView.hideMarker();
  } else ballView.hideMarker();
}

function ensurePortraits() {
  if (Object.keys(portraits).length < ROSTER.length) makePortraits(renderer, ROSTER, 256, portraits);
}

showTitle();
performance.mark('cod:title');
bootProgress(0.9, 'Warming up...');
await nextFrame();
// Compile every shader up front (in parallel where the browser supports it), so the
// first frame doesn't stall.
try {
  resize();
  updateCamera(0);
  await warmUp();
} catch {
  // Older browsers: shaders compile on the first frame instead.
}
requestAnimationFrame((t) => {
  last = t;
  frame(t);
  performance.mark('cod:firstframe');
  bootProgress(1, 'Ready!');
  boot?.classList.add('done');
  setTimeout(() => boot?.remove(), 500);
  // Character portraits for menus, when the browser is idle.
  const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 300));
  idle(() => {
    ensurePortraits();
    performance.mark('cod:portraits');
  });
});

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

// Handy for local debugging only; never shipped in the production build.
if (import.meta.env.DEV) window.__cod = Object.assign(app, { renderer });
