/**
 * Touch, mouse and keyboard all produce the same shot intents:
 *   tap / click / Space         -> smart shot (the game picks dink, drive or drop)
 *   swipe up, gently / J        -> dink
 *   swipe up, fast / K          -> drive
 *   swipe down / L              -> lob
 * Swipe sideways (or hold Q / E) to aim. F fires your power when the meter is full.
 * You move with WASD or the arrows on
 * desktop, or with the on-screen stick on the left of a touch screen. Auto-follow
 * movement is an option in Settings.
 */
export class Input {
  constructor(surface, { onShot, onMove, onPause, onMute, onTaunt, onTauntPick, onPower }) {
    this.onPower = onPower;
    this.onTaunt = onTaunt;
    this.onTauntPick = onTauntPick;
    this.surface = surface;
    this.onShot = onShot;
    this.onMove = onMove;
    this.onPause = onPause;
    this.onMute = onMute;
    this.enabled = false;
    this.manual = true; // touch: left side of the screen is a movement stick
    this.keys = new Set();
    this.shots = new Map(); // pointerId -> swipe in progress
    this.stick = null; // { id, x0, y0, x, z }

    // On-screen stick, shown where the thumb lands.
    this.stickEl = document.createElement('div');
    this.stickEl.className = 'stick';
    this.knobEl = document.createElement('div');
    this.knobEl.className = 'stick-knob';
    this.stickEl.append(this.knobEl);
    document.body.append(this.stickEl);

    surface.addEventListener('pointerdown', (e) => this.pointerDown(e));
    surface.addEventListener('pointermove', (e) => this.pointerMove(e));
    surface.addEventListener('pointerup', (e) => this.pointerUp(e));
    surface.addEventListener('pointercancel', (e) => this.pointerUp(e, true));
    surface.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => this.keyDown(e));
    window.addEventListener('keyup', (e) => this.keyUp(e));
    window.addEventListener('blur', () => this.reset());
  }

  reset() {
    this.keys.clear();
    this.shots.clear();
    this.releaseStick();
    this.emitMove();
  }

  /** Touch players steer with a stick on the left part of the screen. */
  stickZone(e) {
    return e.pointerType === 'touch' && this.manual && e.clientX < window.innerWidth * 0.42;
  }

  pointerDown(e) {
    if (!this.enabled || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    this.surface.setPointerCapture?.(e.pointerId);
    if (!this.stick && this.stickZone(e)) {
      this.stick = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: 0, z: 0 };
      this.stickEl.style.left = `${e.clientX}px`;
      this.stickEl.style.top = `${e.clientY}px`;
      this.knobEl.style.transform = 'translate(-50%, -50%)';
      this.stickEl.classList.add('on');
      return;
    }
    this.shots.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now(), fired: false });
  }

  pointerMove(e) {
    if (this.stick && this.stick.id === e.pointerId) {
      const R = 56;
      let dx = e.clientX - this.stick.x0;
      let dy = e.clientY - this.stick.y0;
      const len = Math.hypot(dx, dy);
      if (len > R) {
        dx *= R / len;
        dy *= R / len;
      }
      this.knobEl.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      // A small dead zone, then speed grows with how far the thumb is pushed.
      const m = len < 8 ? 0 : Math.min(1, (len - 8) / (R - 8));
      this.stick.x = len ? (dx / Math.max(len, 1)) * m : 0;
      this.stick.z = len ? (dy / Math.max(len, 1)) * m : 0;
      this.emitMove();
      return;
    }
    const d = this.shots.get(e.pointerId);
    if (!d || d.fired) return;
    // Fire long swipes before the finger lifts, so fast players are not held back.
    const H = Math.min(window.innerWidth, window.innerHeight);
    if (Math.abs(e.clientY - d.y) > H * 0.3) this.finish(d, e, true);
  }

  pointerUp(e, cancelled = false) {
    if (this.stick && this.stick.id === e.pointerId) {
      this.releaseStick();
      this.emitMove();
      return;
    }
    const d = this.shots.get(e.pointerId);
    if (!d) return;
    if (!d.fired && !cancelled) this.finish(d, e, false);
    this.shots.delete(e.pointerId);
  }

  releaseStick() {
    this.stick = null;
    this.stickEl.classList.remove('on');
  }

  finish(d, e, early) {
    d.fired = true;
    const H = Math.min(window.innerWidth, window.innerHeight);
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    const dt = Math.max(16, performance.now() - d.t) / 1000;
    const len = Math.hypot(dx, dy) / H;
    if (len < 0.045 && !early) {
      this.shot({ kind: 'auto', aim: null, power: 0.6, source: 'tap' });
      return;
    }
    const aim = clamp(dx / (H * 0.35), -1, 1);
    const speed = len / dt; // screen-heights per second
    let kind;
    if (dy > H * 0.05 && dy > Math.abs(dx) * 0.6) kind = 'lob';
    else if (speed > 2.4 || len > 0.3) kind = 'drive';
    else kind = 'dink';
    const power = clamp((speed - 0.8) / 3, 0.2, 1);
    this.shot({ kind, aim: Math.abs(aim) < 0.12 ? 0 : aim, power, source: 'swipe', swipe: { x0: d.x, y0: d.y, x1: e.clientX, y1: e.clientY } });
  }

  shot(intent) {
    this.onShot?.(intent);
  }

  /** Aim has its own keys, so you can run one way and still hit the other. */
  heldAim() {
    const l = this.keys.has('KeyQ');
    const r = this.keys.has('KeyE');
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
    if (code === 'KeyT') {
      this.onTaunt?.();
      return;
    }
    if (code === 'KeyF' || code === 'ShiftLeft' || code === 'ShiftRight') {
      this.onPower?.();
      return;
    }
    if (AIM_KEYS.has(code)) {
      this.keys.add(code);
      return;
    }
    if (/^Digit[1-6]$/.test(code) && this.onTauntPick?.(Number(code.slice(5)) - 1)) return;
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
    if (AIM_KEYS.has(e.code)) this.keys.delete(e.code);
    if (MOVE_KEYS.has(e.code)) {
      this.keys.delete(e.code);
      this.emitMove();
    }
  }

  emitMove() {
    if (this.stick && (this.stick.x || this.stick.z)) {
      this.onMove?.({ x: this.stick.x, z: this.stick.z });
      return;
    }
    const k = this.keys;
    const x = (k.has('ArrowRight') || k.has('KeyD') ? 1 : 0) - (k.has('ArrowLeft') || k.has('KeyA') ? 1 : 0);
    const z = (k.has('ArrowDown') || k.has('KeyS') ? 1 : 0) - (k.has('ArrowUp') || k.has('KeyW') ? 1 : 0);
    this.onMove?.(x || z ? { x, z } : null);
  }
}

const AIM_KEYS = new Set(['KeyQ', 'KeyE']);
const MOVE_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD']);

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}
