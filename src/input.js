/**
 * Touch, mouse and keyboard all produce the same shot intents:
 *   tap / click / Space         -> smart shot (the game picks dink, drive or drop)
 *   swipe up, gently / J        -> dink
 *   swipe up, fast / K          -> drive
 *   swipe down / L              -> lob
 * Swipe sideways (or hold left/right) to aim. WASD or arrows move on desktop;
 * otherwise your player runs to the ball automatically.
 */
export class Input {
  constructor(surface, { onShot, onMove, onPause, onMute }) {
    this.surface = surface;
    this.onShot = onShot;
    this.onMove = onMove;
    this.onPause = onPause;
    this.onMute = onMute;
    this.enabled = false;
    this.keys = new Set();
    this.down = null;
    this.trail = [];

    surface.addEventListener('pointerdown', (e) => this.pointerDown(e));
    surface.addEventListener('pointermove', (e) => this.pointerMove(e));
    surface.addEventListener('pointerup', (e) => this.pointerUp(e));
    surface.addEventListener('pointercancel', () => (this.down = null));
    surface.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => this.keyDown(e));
    window.addEventListener('keyup', (e) => this.keyUp(e));
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.emitMove();
    });
  }

  pointerDown(e) {
    if (!this.enabled || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    this.surface.setPointerCapture?.(e.pointerId);
    this.down = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId, fired: false };
  }

  pointerMove(e) {
    const d = this.down;
    if (!d || d.id !== e.pointerId || d.fired) return;
    // Fire long swipes before the finger lifts, so fast players are not held back.
    const H = Math.min(window.innerWidth, window.innerHeight);
    const dy = e.clientY - d.y;
    if (Math.abs(dy) > H * 0.3) this.finish(e, true);
  }

  pointerUp(e) {
    const d = this.down;
    if (!d || d.id !== e.pointerId) return;
    if (!d.fired) this.finish(e, false);
    this.down = null;
  }

  finish(e, early) {
    const d = this.down;
    d.fired = true;
    const H = Math.min(window.innerWidth, window.innerHeight);
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    const dt = Math.max(16, performance.now() - d.t) / 1000;
    const len = Math.hypot(dx, dy) / H;
    if (len < 0.045 && !early) {
      this.shot({ kind: 'auto', aim: null, power: 0.6, source: 'tap' }, e);
      return;
    }
    const aim = clamp(dx / (H * 0.35), -1, 1);
    const speed = len / dt; // screen-heights per second
    let kind;
    if (dy > H * 0.05 && dy > Math.abs(dx) * 0.6) kind = 'lob';
    else if (speed > 2.4 || len > 0.3) kind = 'drive';
    else kind = 'dink';
    const power = clamp((speed - 0.8) / 3, 0.2, 1);
    this.shot({ kind, aim: Math.abs(aim) < 0.12 ? 0 : aim, power, source: 'swipe', swipe: { x0: d.x, y0: d.y, x1: e.clientX, y1: e.clientY } }, e);
  }

  shot(intent) {
    this.onShot?.(intent);
  }

  heldAim() {
    const l = this.keys.has('ArrowLeft') || this.keys.has('KeyA');
    const r = this.keys.has('ArrowRight') || this.keys.has('KeyD');
    if (l && !r) return -0.85;
    if (r && !l) return 0.85;
    return null;
  }

  keyDown(e) {
    if (e.repeat) return;
    const code = e.code;
    if (code === 'Escape' || code === 'KeyP') {
      this.onPause?.();
      return;
    }
    if (code === 'KeyM') {
      this.onMute?.();
      return;
    }
    if (!this.enabled) return;
    const shots = {
      Space: 'auto',
      Enter: 'auto',
      KeyJ: 'dink',
      KeyZ: 'dink',
      KeyK: 'drive',
      KeyX: 'drive',
      KeyL: 'lob',
      KeyC: 'lob',
    };
    if (shots[code]) {
      e.preventDefault();
      const kind = shots[code];
      const aim = this.heldAim();
      this.shot({ kind, aim: kind === 'auto' && aim === null ? null : aim ?? 0, power: kind === 'drive' ? 0.85 : 0.6, source: 'key' });
      return;
    }
    if (MOVE_KEYS.has(code)) {
      e.preventDefault();
      this.keys.add(code);
      this.emitMove();
    }
  }

  keyUp(e) {
    if (MOVE_KEYS.has(e.code)) {
      this.keys.delete(e.code);
      this.emitMove();
    }
  }

  emitMove() {
    const k = this.keys;
    const x = (k.has('ArrowRight') || k.has('KeyD') ? 1 : 0) - (k.has('ArrowLeft') || k.has('KeyA') ? 1 : 0);
    const z = (k.has('ArrowDown') || k.has('KeyS') ? 1 : 0) - (k.has('ArrowUp') || k.has('KeyW') ? 1 : 0);
    this.onMove?.(x || z ? { x, z } : null);
  }
}

const MOVE_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD']);

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}
