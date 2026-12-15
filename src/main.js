import '@fontsource/lilita-one/latin-400.css';
import '@fontsource/baloo-2/latin-500.css';
import '@fontsource/baloo-2/latin-700.css';
import './style.css';
import * as THREE from 'three';
import { buildWorld } from './scene/world.js';
import { buildCrowd } from './scene/crowd.js';
import { buildBallView } from './scene/ball.js';
import { ROSTER, buildCharacter, getCharacter } from './scene/characters.js';
import { Match } from './game/match.js';
import { SIDE, clamp, lerp } from './game/constants.js';
import { Sound } from './audio.js';
import { Input } from './input.js';
import { Screens } from './ui/screens.js';
import { makePortraits } from './scene/portraits.js';

const canvas = document.getElementById('scene');
const touchLayer = document.getElementById('touch');
const uiRoot = document.getElementById('ui');

const lowPower = (navigator.hardwareConcurrency || 4) <= 4 && matchMedia('(pointer: coarse)').matches;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowPower ? 1.5 : 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
const world = buildWorld(scene, { quality: lowPower ? 'medium' : 'high' });
const crowd = buildCrowd(scene);
const ballView = buildBallView(scene);

// Ring at the human player's feet that lights up when the ball is in reach.
const reachRing = new THREE.Mesh(
  new THREE.RingGeometry(0.86, 0.95, 40),
  new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false }),
);
reachRing.rotation.x = -Math.PI / 2;
reachRing.visible = false;
scene.add(reachRing);

const sound = new Sound();
const portraits = makePortraits(ROSTER);
const screens = new Screens(uiRoot, { sound, portraits });

const prefs = loadPrefs();
const app = {
  mode: 'title',
  match: null,
  rigs: null,
  paused: false,
  pauseEl: null,
  howtoEl: null,
  settings: prefs,
  orbit: 0,
  shake: 0,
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
  onMute: () => {
    sound.unlock();
    sound.setMuted(!sound.muted);
    uiRoot.querySelectorAll('.icon-btn[aria-label="Toggle sound"]').forEach((b) => b.repaint?.());
  },
});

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
  crowd.setBase(0.25);
}

function startGame() {
  const me = getCharacter(app.settings.character);
  const opp = pickOpponent(me);
  setupMatch(me, opp, { ...app.settings, demo: false });
  app.mode = 'playing';
  app.paused = false;
  app.hits = 0;
  document.body.classList.add('playing');
  input.enabled = true;
  screens.showHud({ home: me, away: opp, onPause: pause });
  screens.updateScore(app.match.rules.score, app.match.rules.server, app.match.rules.call());
  crowd.setBase(0.3);
  // A quick intro, then the first serve.
  screens.callout(`${me.species === 'croc' ? 'Crocs' : 'Gators'} vs ${opp.species === 'croc' ? 'Crocs' : 'Gators'}!`, 'good', 'First to ' + app.settings.length);
  sound.cheer(0.6);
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
  if (app.rigs) for (const r of app.rigs) scene.remove(r.root);
  const firstServer = demo ? (Math.random() < 0.5 ? SIDE.HOME : SIDE.AWAY) : SIDE.HOME;
  app.match = new Match({ home, away, difficulty, target: length, firstServer, demo });
  app.homeDef = home;
  app.awayDef = away;
  const rh = buildCharacter(home);
  const ra = buildCharacter(away);
  rh.root.traverse((o) => o.isMesh && (o.castShadow = o.castShadow));
  scene.add(rh.root, ra.root);
  app.rigs = [rh, ra];
  app.match.on(onMatchEvent);
  if (demo) app.match.start();
  ballView.clearTrail();
}

function pause() {
  if (app.mode !== 'playing' || app.paused) return;
  app.paused = true;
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
      ballView.puff(d.x, d.y, d.z, 0xffffff, false);
      if (d.speed > 17) app.shake = 0.12;
      if (playing && d.human) {
        app.hits++;
        const pos = project(m.home.x, 1.9, m.home.z);
        const label = d.kind === 'serve' ? null : d.timing === 'perfect' ? 'Perfect!' : d.timing === 'early' ? 'Early!' : d.timing === 'late' ? 'Late!' : null;
        const shotName = { dink: 'Dink', drive: 'Drive!', lob: 'Lob', serve: 'Serve' }[d.kind];
        if (label) screens.popup(label, pos.x, pos.y - 30, d.timing);
        if (shotName && d.kind !== 'serve') screens.popup(shotName, pos.x, pos.y + 4, '');
      }
      if (playing) updateHint();
      if (m.stats.rally > 6 && m.stats.rally % 3 === 0) crowd.cheer(0.6);
      break;
    }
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
      crowd.cheer(big ? 1.4 : 0.8);
      if (playing) {
        const humanWon = winner === SIDE.HOME;
        if (humanWon) sound.cheer(big ? 1.2 : 0.7);
        else sound.groan();
        const pointOrSide = winner === m.rules.server ? 'Point!' : 'Side out!';
        let text;
        if (d.kind === 'double-bounce') text = humanWon ? (big ? 'What a rally!' : 'Winner!') : 'Missed it!';
        else text = FAULT_TEXT[d.kind] || 'Fault!';
        screens.callout(text, humanWon ? 'good' : 'bad', `${pointOrSide}${big ? `  ${d.rally}-shot rally` : ''}`);
        screens.setHint(null);
      }
      break;
    }
    case 'point':
      if (playing) screens.updateScore(d.score, d.server, d.call);
      break;
    case 'serve-ready':
      ballView.clearTrail();
      if (playing) updateHint();
      break;
    case 'game-over':
      if (!playing) {
        // The title demo just keeps going.
        setTimeout(() => app.mode === 'title' && startDemo(), 1500);
        return;
      }
      input.enabled = false;
      setTimeout(() => {
        if (app.mode !== 'playing') return;
        const won = d.winner === SIDE.HOME;
        if (won) sound.win();
        else sound.lose();
        app.mode = 'results';
        document.body.classList.remove('playing');
        app.rigs[won ? 0 : 1].setMood('cheer', 99);
        app.rigs[won ? 1 : 0].setMood('sad', 99);
        crowd.setBase(won ? 1.2 : 0.5);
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
    screens.setHint(touchFirst ? ['Tap or swipe when the ball reaches you'] : [{ key: 'Space' }, '/', { key: 'J' }, { key: 'K' }, { key: 'L' }, ' or click as the ball arrives']);
  } else screens.setHint(null);
}

// ------------------------------------------------------------------ rendering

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
window.addEventListener('resize', resize);
resize();

function syncRig(rig, p, ball, dt) {
  rig.root.position.set(p.x, 0, p.z);
  const base = p.side === SIDE.HOME ? Math.PI : 0;
  const toBall = clamp((ball.p.x - p.x) * 0.25 * -p.side, -0.5, 0.5);
  const target = base + toBall;
  rig.root.rotation.y = lerp(rig.root.rotation.y, target, Math.min(1, dt * 8));
  rig.speed = p.moving || 0;
  if (p.rigSwing) {
    const s = p.rigSwing;
    rig.startSwing(s.side, s.kind === 'whiff' ? 'drive' : s.kind === 'serve' ? 'lob' : s.kind);
    p.rigSwing = null;
  }
  rig.update(dt);
}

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
    const back = portrait ? 7.6 : aspect < 1.2 ? 7.2 : 6.6;
    const up = portrait ? 6.2 : 5.2;
    const desired = new THREE.Vector3(hx * 0.3 + m.ball.p.x * 0.08, up, Math.max(m.home.z, 5.4) + back);
    app.camPos.lerp(desired, Math.min(1, dt * 3));
    app.camLook.lerp(new THREE.Vector3(hx * 0.18 + m.ball.p.x * 0.1, 0, portrait ? -1.4 : -1.9), Math.min(1, dt * 3));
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
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  elapsed += dt;
  const m = app.match;
  const frozen = app.paused;
  if (m && !frozen) {
    m.update(dt);
    syncRig(app.rigs[0], m.home, m.ball, dt);
    syncRig(app.rigs[1], m.away, m.ball, dt);
    const fast = m.state === 'rally' && Math.hypot(m.ball.v.x, m.ball.v.z) > 9;
    ballView.sync(m.ball, dt, fast);
    crowd.watch(m.ball.p.x);
    updateMarkers(m);
  }
  if (!frozen) {
    world.update(elapsed, dt);
    crowd.update(elapsed, dt);
    ballView.update(dt, camera);
    updateCamera(dt);
  }
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

function updateMarkers(m) {
  const playing = app.mode === 'playing';
  reachRing.visible = playing && m.state !== 'over';
  if (!playing) {
    ballView.hideMarker();
    return;
  }
  const me = m.home;
  reachRing.position.set(me.x, 0.02, me.z);
  const s = me.s.reach / 0.95;
  reachRing.scale.setScalar(s);
  const inReach = !!m.canReach(me);
  reachRing.material.color.set(inReach ? 0x7dff8a : 0xffffff);
  reachRing.material.opacity = inReach ? 0.85 : 0.3;
  // Show where the ball will land when it is coming our way.
  const incoming = m.state === 'rally' && m.rules.rally.lastHitter === SIDE.AWAY && m.rules.rally.bounces[SIDE.HOME] === 0;
  if (incoming && m.path) {
    const land = m.path.find((p) => p.bounces >= 1);
    if (land && land.p.z > 0) {
      const mustBounce = !m.rules.volleyAllowed();
      ballView.showMarker(land.p.x, land.p.z, mustBounce ? 0xffd23f : 0xffffff);
    } else ballView.hideMarker();
  } else ballView.hideMarker();
}

showTitle();
requestAnimationFrame(frame);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

// Handy for automated checks; exposes nothing sensitive.
window.__cod = app;
