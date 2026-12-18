import { h, icon, ICONS } from './dom.js';
import { ROSTER } from '../scene/characters.js';
import { DIFFICULTY } from '../game/match.js';
import { SIDE } from '../game/constants.js';
import { powerFor } from '../game/powers.js';

const isTouch = () => matchMedia('(pointer: coarse)').matches;

const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

/**
 * Makes an overlay behave as a modal dialog for keyboard and screen reader users:
 * Tab and Shift+Tab cycle inside it instead of wandering off behind it.
 */
function modal(wrap, panel, label) {
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  if (label) panel.setAttribute('aria-label', label);
  wrap.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const items = [...panel.querySelectorAll(FOCUSABLE)].filter((el) => !el.disabled && el.offsetParent !== null);
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && (document.activeElement === first || !panel.contains(document.activeElement))) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (document.activeElement === last || !panel.contains(document.activeElement))) {
      e.preventDefault();
      first.focus();
    }
  });
  return wrap;
}

/** All the HTML overlays: menus, character select, HUD, pause and results. */
export class Screens {
  constructor(root, { sound, portraits }) {
    this.root = root;
    this.sound = sound;
    this.portraits = portraits;
    this.hud = null;
  }

  clear() {
    this.root.replaceChildren();
    this.hud = null;
  }

  soundButton() {
    const b = h('button', { class: 'icon-btn', 'aria-label': 'Toggle sound', title: 'Sound (M)' });
    const paint = () => b.replaceChildren(icon(this.sound.muted ? ICONS.soundOff : ICONS.soundOn));
    paint();
    b.addEventListener('click', () => {
      this.sound.unlock();
      this.sound.setMuted(!this.sound.muted);
      paint();
    });
    b.repaint = paint;
    return b;
  }

  settingsButton(onClick) {
    return h('button', { class: 'icon-btn', 'aria-label': 'Settings', title: 'Settings', onclick: onClick }, icon(ICONS.gear));
  }

  /** Settings panel. Changes apply right away through onChange(next). */
  settings({ values, onChange, onClose, onHowTo }) {
    const v = { ...values };
    const set = (k, val) => {
      v[k] = val;
      onChange({ ...v });
      paint();
    };
    const chips = (key, items) => {
      const g = h(
        'div',
        { class: 'chips', role: 'group' },
        items.map(([val, label]) => {
          const b = h('button', { class: 'chip', 'data-k': key, 'data-v': String(val), 'aria-pressed': 'false' }, label);
          b.addEventListener('click', () => {
            this.sound.ui();
            set(key, val);
          });
          return b;
        }),
      );
      return g;
    };
    const out = h('output', {}, `${v.volume}`);
    const slider = h('input', { type: 'range', min: '0', max: '100', step: '5', value: String(v.volume), 'aria-label': 'Volume' });
    slider.addEventListener('input', () => {
      v.volume = Number(slider.value);
      out.textContent = String(v.volume);
      onChange({ ...v });
    });
    slider.addEventListener('change', () => this.sound.ui());
    const row = (label, sub, control) => [h('div', { class: 'label' }, label, sub ? h('small', {}, sub) : null), control];
    const grid = h(
      'div',
      { class: 'settings' },
      ...row('Volume', null, h('div', { class: 'range' }, slider, out)),
      ...row('Crowd sounds', 'Cheers, ribbits and groans', chips('crowdSounds', [[true, 'On'], [false, 'Off']])),
      ...row('Umpire voice', 'Calls the score out loud', chips('umpire', [[true, 'On'], [false, 'Off']])),
      ...row('Crowd', 'How much the stands bounce and cheer', chips('crowd', [['off', 'Still'], ['calm', 'Calm'], ['lively', 'Lively']])),
      ...row('Movement', 'Manual: you steer. Auto: runs to the ball', chips('movement', [['manual', 'Manual'], ['auto', 'Auto-follow']])),
      ...row('Opponent', null, chips('difficulty', Object.entries(DIFFICULTY).map(([k, d]) => [k, d.label]))),
      ...row('Trash talk', 'Quick-chat taunts, and your opponent talks back', chips('talk', [[true, 'On'], [false, 'Off']])),
      ...row('Landing guide', 'A ring shows where the ball will land', chips('marker', [[true, 'On'], [false, 'Off']])),
      ...row('Camera shake', null, chips('shake', [[true, 'On'], [false, 'Off']])),
      ...row('Vibration', 'A short buzz when you hit, on phones that support it', chips('haptics', [[true, 'On'], [false, 'Off']])),
    );
    const paint = () => {
      for (const b of grid.querySelectorAll('.chip')) {
        const on = String(v[b.dataset.k]) === b.dataset.v;
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', String(on));
      }
    };
    paint();
    const panel = h(
      'div',
      { class: 'panel settings-panel' },
      h('h2', {}, 'Settings'),
      grid,
      h(
        'div',
        { class: 'center-row' },
        h('button', { class: 'btn ghost', onclick: onHowTo }, 'Controls'),
        h('button', { class: 'btn coral', onclick: onClose }, 'Done'),
      ),
    );
    const wrap = modal(h('div', { class: 'screen dim' }, panel), panel, 'Settings');
    this.root.append(wrap);
    panel.querySelector('.chip, .btn')?.focus({ preventScroll: true });
    return wrap;
  }

  fullscreenButton() {
    if (!document.fullscreenEnabled) return null;
    return h(
      'button',
      {
        class: 'icon-btn',
        'aria-label': 'Toggle full screen',
        title: 'Full screen',
        onclick: () => {
          if (document.fullscreenElement) document.exitFullscreen();
          else document.documentElement.requestFullscreen?.().catch(() => {});
        },
      },
      icon(ICONS.full),
    );
  }

  // ------------------------------------------------------------- title

  title({ onPlay, onHowTo, onSettings }) {
    this.clear();
    const logo = h(
      'div',
      { class: 'logo' },
      h('h1', { 'aria-label': 'Croc-o-Dinks' }, 'Cr', h('span', { class: 'o', 'aria-hidden': 'true' }), 'c-o-', h('span', { class: 'dinks' }, 'Dinks')),
      h('p', {}, h('span', { class: 'versus-tag' }, h('span', { class: 'tag crocs' }, 'Crocs'), 'vs', h('span', { class: 'tag gators' }, 'Gators'))),
    );
    const menu = h(
      'div',
      { class: 'menu' },
      h('button', { class: 'btn big coral', onclick: onPlay }, 'Play'),
      h('div', { class: 'row' }, h('button', { class: 'btn ghost', onclick: onHowTo }, 'How to play')),
    );
    const corner = h('div', { class: 'corner' }, this.fullscreenButton(), this.soundButton(), this.settingsButton(onSettings));
    const note = h('div', { class: 'footer-note' }, isTouch() ? 'Tip: add to your home screen for full-screen play' : 'Best with sound on');
    this.root.append(h('div', { class: 'screen title' }, logo, menu, corner, note));
  }

  // ------------------------------------------------------------- how to play

  howTo({ onClose }) {
    const touch = isTouch();
    const panel = h(
      'div',
      { class: 'panel' },
      h('h2', {}, 'How to play'),
      h('p', { class: 'sub' }, 'Move into position, then time and pick your shot as the ball arrives.'),
      h(
        'div',
        { class: 'howto' },
        h(
          'section',
          {},
          h('h3', {}, touch ? 'Touch' : 'Mouse or touch'),
          h(
            'ul',
            {},
            h('li', {}, h('b', {}, 'Drag on the left side'), ' of a touch screen to move'),
            h('li', {}, h('b', {}, 'Tap'), ' as the ball arrives: a smart shot'),
            h('li', {}, h('b', {}, 'Gentle swipe up'), ': soft dink'),
            h('li', {}, h('b', {}, 'Fast swipe up'), ': hard drive'),
            h('li', {}, h('b', {}, 'Swipe down'), ': high lob'),
            h('li', {}, 'Swipe ', h('b', {}, 'left or right'), ' to aim'),
          ),
        ),
        h(
          'section',
          {},
          h('h3', {}, 'Keyboard'),
          h(
            'ul',
            {},
            h('li', {}, h('kbd', {}, 'W A S D'), ' or ', h('kbd', {}, 'arrows'), ': move'),
            h('li', {}, h('kbd', {}, 'Space'), ': smart shot'),
            h('li', {}, h('kbd', {}, 'J'), ' dink, ', h('kbd', {}, 'K'), ' drive, ', h('kbd', {}, 'L'), ' lob'),
            h('li', {}, 'Hold ', h('kbd', {}, 'Q'), ' or ', h('kbd', {}, 'E'), ' while hitting to aim left or right'),
            h('li', {}, h('kbd', {}, 'F'), ' fire your power when the meter is full'),
            h('li', {}, h('kbd', {}, 'T'), ' trash talk, then ', h('kbd', {}, '1'), '-', h('kbd', {}, '6'), ' to pick a line'),
            h('li', {}, h('kbd', {}, 'Esc'), ' pause, ', h('kbd', {}, 'M'), ' mute'),
          ),
        ),
        h(
          'section',
          {},
          h('h3', {}, 'Timing'),
          h(
            'ul',
            {},
            h('li', {}, 'Get the ball inside the ring around your feet. It turns green when you can hit.'),
            h('li', {}, 'A yellow ring closes in as the ball arrives. Swing as it meets your ring for a ', h('b', {}, 'Perfect'), ' shot.'),
            h('li', {}, 'Swing too early and your player holds the backswing, but the shot gets wobblier.'),
            h('li', {}, h('b', {}, 'Smash:'), ' when the ring turns orange the ball is high. Tap, drive', touch ? '' : ' or Space', ' to hammer it down overhead.'),
            h('li', {}, 'Prefer not to steer? Turn on Auto-follow in Settings.'),
          ),
        ),
        h(
          'section',
          {},
          h('h3', {}, 'Pickleball rules'),
          h(
            'ul',
            {},
            h('li', {}, 'Serve underhand, diagonally, past the kitchen.'),
            h('li', {}, h('b', {}, 'Two-bounce rule:'), ' the serve and the return must bounce before anyone volleys.'),
            h('li', {}, h('b', {}, 'Kitchen:'), ' no volleys while standing in the zone next to the net.'),
            h('li', {}, 'Only the server scores. First to 11, win by 2.'),
          ),
        ),
        h(
          'section',
          {},
          h('h3', {}, 'Energy and powers'),
          h(
            'ul',
            {},
            h('li', {}, 'Every shot fills your energy bar, perfect shots fill it faster.'),
            h('li', {}, h('b', {}, 'Rally fever:'), ' long rallies charge both players in big bursts.'),
            h('li', {}, 'When the bar glows, tap the ', h('b', {}, 'power button'), touch ? '' : [' or press ', h('kbd', {}, 'F')], ' to use your character\u2019s power.'),
          ),
        ),
      ),
      h('div', { class: 'center-row' }, h('button', { class: 'btn', onclick: onClose }, 'Got it!')),
    );
    const wrap = modal(h('div', { class: 'screen dim' }, panel), panel, 'How to play');
    this.root.append(wrap);
    panel.querySelector('button.btn')?.focus();
    return wrap;
  }

  // ------------------------------------------------------------- select

  select({ initial, onStart, onBack }) {
    this.clear();
    let picked = initial.character;
    let diff = initial.difficulty;
    let length = initial.length;
    const cards = ROSTER.map((c) => {
      const card = h(
        'button',
        { class: `card ${c.species}`, 'aria-pressed': 'false', 'aria-label': `${c.name}, ${c.title}` },
        h('img', { class: 'portrait', src: this.portraits[c.id] || '', alt: '' }),
        h('span', { class: 'badge' }, c.species === 'croc' ? 'Croc' : 'Gator'),
        h('div', { class: 'name' }, c.name),
        h('div', { class: 'role' }, c.title),
        h('div', { class: 'power-line' }, icon(ICONS.bolt), powerFor(c.id).name),
        h(
          'div',
          { class: 'stats' },
          ...['speed', 'power', 'control', 'reach'].flatMap((k) => [
            h('span', {}, k[0].toUpperCase() + k.slice(1)),
            h('span', { class: 'bar' }, h('i', { style: { width: `${c.stats[k] * 20}%` } })),
          ]),
        ),
      );
      card.addEventListener('click', () => {
        picked = c.id;
        this.sound.ui();
        paint();
      });
      return { c, card };
    });
    const chipGroup = (items, get, set) =>
      h(
        'div',
        { class: 'chips', role: 'group' },
        items.map(([value, label]) => {
          const b = h('button', { class: 'chip', 'data-v': value }, label);
          b.addEventListener('click', () => {
            set(value);
            this.sound.ui();
            paint();
          });
          return b;
        }),
      );
    const diffChips = chipGroup(Object.entries(DIFFICULTY).map(([k, v]) => [k, v.label]), () => diff, (v) => (diff = v));
    const lenChips = chipGroup([[7, 'Quick (7)'], [11, 'Full (11)']], () => length, (v) => (length = Number(v)));
    const matchup = h('div', { class: 'matchup' });
    const paint = () => {
      for (const { c, card } of cards) {
        card.classList.toggle('selected', c.id === picked);
        card.setAttribute('aria-pressed', String(c.id === picked));
      }
      for (const b of diffChips.children) b.classList.toggle('on', b.dataset.v === diff);
      for (const b of lenChips.children) b.classList.toggle('on', Number(b.dataset.v) === length);
      const me = ROSTER.find((c) => c.id === picked);
      matchup.textContent = me.species === 'croc' ? 'You lead the Crocs vs the Gators' : 'You lead the Gators vs the Crocs';
    };
    const panel = h(
      'div',
      { class: 'panel' },
      h('h2', {}, 'Pick your player'),
      h('div', { class: 'cards' }, cards.map((x) => x.card)),
      h(
        'div',
        { class: 'options' },
        h('div', { class: 'opt' }, h('span', { class: 'opt-label' }, 'Opponent'), diffChips),
        h('div', { class: 'opt' }, h('span', { class: 'opt-label' }, 'Game to'), lenChips),
      ),
      h(
        'div',
        { class: 'select-foot' },
        h('button', { class: 'btn ghost', onclick: onBack }, 'Back'),
        matchup,
        h('button', { class: 'btn coral', onclick: () => onStart({ character: picked, difficulty: diff, length }) }, 'Start!'),
      ),
    );
    paint();
    this.root.append(modal(h('div', { class: 'screen dim' }, panel), panel, 'Pick your player'));
    panel.querySelector('.card.selected')?.focus({ preventScroll: true });
  }

  // ------------------------------------------------------------- HUD

  showHud({ home, away, onPause, stickHint = false, onTaunt = null, onPower = null }) {
    this.clear();
    const side = (cls, def) => {
      const score = h('span', { class: 'sb-score' }, '0');
      const fill = h('i');
      const energy = h('span', { class: 'sb-energy', title: `Energy for ${powerFor(def.id).name}` }, fill);
      const el = h(
        'div',
        { class: `sb-side ${cls}` },
        h('img', { src: this.portraits[def.id] || '', alt: '' }),
        h('span', { class: 'sb-name' }, def.name),
        h('span', { class: 'serve-dot', title: 'Serving' }),
        score,
        energy,
      );
      el.style.background = def.species === 'croc' ? 'var(--crocs)' : 'var(--gators)';
      return { el, score, energy, fill, level: -1 };
    };
    const H = side('home', home);
    const A = side('away', away);
    const call = h('b', {}, '0-0');
    const board = h('div', { class: 'scoreboard', role: 'status', 'aria-live': 'polite' }, H.el, h('div', { class: 'sb-mid' }, 'SCORE', call), A.el);
    const hint = h('div', { class: 'hint' });
    const pause = h('button', { class: 'icon-btn', 'aria-label': 'Pause', title: 'Pause (Esc)', onclick: onPause }, icon(ICONS.pause));
    const ghost = stickHint ? h('div', { class: 'stick-ghost' }, 'Drag here', h('br'), 'to move') : null;
    const taunt = onTaunt
      ? h('button', { class: 'icon-btn taunt-btn', 'aria-label': 'Trash talk', title: 'Trash talk (T)', onclick: onTaunt }, icon(ICONS.chat))
      : null;
    const myPower = powerFor(home.id);
    const power = onPower
      ? h(
          'button',
          { class: 'power-btn', 'aria-label': `Use power: ${myPower.name}`, title: `${myPower.name} (F)`, onclick: onPower, disabled: true },
          icon(ICONS.bolt),
          h('span', {}, myPower.name),
          isTouch() ? null : h('kbd', {}, 'F'),
        )
      : null;
    if (power) power.style.setProperty('--power', `#${myPower.color.toString(16).padStart(6, '0')}`);
    const layer = h('div', { class: 'hud' }, board, h('div', { class: 'corner' }, pause), hint, ghost, taunt, power);
    if (ghost) setTimeout(() => ghost.classList.add('hide'), 6000);
    this.root.append(layer);
    this.hud = { layer, H, A, call, hint, power, last: { [SIDE.HOME]: 0, [SIDE.AWAY]: 0 } };
  }

  /** Energy bars on the scoreboard and the power button. Cheap to call every frame. */
  updateEnergy(home, away) {
    if (!this.hud) return;
    for (const [s, p] of [
      [this.hud.H, home],
      [this.hud.A, away],
    ]) {
      const level = Math.round(p.energy * 100);
      const full = p.powerReady;
      const active = !!p.powerShot || !!p.boost;
      if (level === s.level && full === s.full && active === s.active) continue;
      s.level = level;
      s.full = full;
      s.active = active;
      s.fill.style.width = `${level}%`;
      s.energy.classList.toggle('full', full);
      s.energy.classList.toggle('active', active);
    }
    const btn = this.hud.power;
    if (btn) {
      const ready = home.powerReady;
      if (btn.disabled === ready) {
        btn.disabled = !ready;
        btn.classList.toggle('ready', ready);
      }
      btn.classList.toggle('armed', !!home.powerShot || !!home.boost);
    }
  }

  /** Quick-chat menu. Returns the element so the caller can close it. */
  tauntMenu(lines, onPick) {
    if (!this.hud) return null;
    const menu = h(
      'div',
      { class: 'taunt-menu', role: 'menu' },
      lines.map((l, i) =>
        h('button', { role: 'menuitem', onclick: () => onPick(l.text) }, h('kbd', {}, String(i + 1)), l.text),
      ),
    );
    this.hud.layer.append(menu);
    return menu;
  }

  /** A speech bubble; the caller moves it to follow the speaker. */
  bubble(text, cls) {
    if (!this.hud) return null;
    const el = h('div', { class: `bubble ${cls}` }, text);
    this.hud.layer.append(el);
    return el;
  }

  updateScore(score, server, callText) {
    if (!this.hud) return;
    const { H, A, call, last } = this.hud;
    for (const [side, el] of [
      [SIDE.HOME, H],
      [SIDE.AWAY, A],
    ]) {
      el.score.textContent = String(score[side]);
      if (score[side] !== last[side]) {
        el.score.classList.remove('bump');
        void el.score.offsetWidth;
        el.score.classList.add('bump');
      }
      el.el.classList.toggle('serving', server === side);
    }
    this.hud.last = { ...score };
    call.textContent = callText;
  }

  setHint(parts) {
    if (!this.hud) return;
    this.hud.hint.replaceChildren(...(parts || []).map((p) => (typeof p === 'string' ? document.createTextNode(p) : h('kbd', {}, p.key))));
  }

  callout(text, mood = '', sub = '') {
    if (!this.hud) return;
    const el = h('div', { class: `callout ${mood}` }, text, sub ? h('small', {}, sub) : null);
    this.hud.layer.append(el);
    setTimeout(() => el.remove(), 1700);
  }

  popup(text, x, y, cls = '') {
    if (!this.hud) return;
    const el = h('div', { class: `popup ${cls}`, style: { left: `${x}px`, top: `${y}px` } }, text);
    this.hud.layer.append(el);
    setTimeout(() => el.remove(), 950);
  }

  swipeTrail(s) {
    if (!this.hud || !s) return;
    const len = Math.hypot(s.x1 - s.x0, s.y1 - s.y0);
    const ang = Math.atan2(s.y1 - s.y0, s.x1 - s.x0);
    const el = h('div', { class: 'swipe-trail', style: { left: `${s.x0}px`, top: `${s.y0 - 5}px`, width: `${len}px`, transform: `rotate(${ang}rad)` } });
    this.hud.layer.append(el);
    setTimeout(() => el.remove(), 400);
  }

  // ------------------------------------------------------------- pause & results

  pause({ onResume, onRestart, onQuit, onHowTo, onSettings }) {
    const wrap = h(
      'div',
      { class: 'screen dim' },
      h(
        'div',
        { class: 'panel' },
        h('h2', {}, 'Timeout!'),
        h(
          'div',
          { class: 'center-row', style: { flexDirection: 'column', alignItems: 'stretch' } },
          h('button', { class: 'btn coral', onclick: onResume }, 'Resume'),
          h('button', { class: 'btn', onclick: onSettings }, 'Settings'),
          h('button', { class: 'btn ghost', onclick: onHowTo }, 'How to play'),
          h('button', { class: 'btn ghost', onclick: onRestart }, 'Restart game'),
          h('button', { class: 'btn ghost', onclick: onQuit }, 'Quit to menu'),
        ),
        h('div', { class: 'center-row' }, this.soundButton()),
      ),
    );
    modal(wrap, wrap.querySelector('.panel'), 'Paused');
    this.root.append(wrap);
    wrap.querySelector('.btn')?.focus();
    return wrap;
  }

  results({ won, home, away, score, stats, onAgain, onChange, onMenu }) {
    this.clear();
    const panel = h(
      'div',
      { class: 'panel', style: { minWidth: 'min(420px, 100%)' } },
      h('div', { class: `result-title ${won ? '' : 'lost'}` }, won ? 'You win!' : `${away.species === 'croc' ? 'Crocs' : 'Gators'} win!`),
      h('div', { class: 'final-score' }, `${home.name} ${score[SIDE.HOME]} - ${score[SIDE.AWAY]} ${away.name}`),
      h(
        'div',
        { class: 'stat-grid' },
        h('div', {}, h('b', {}, String(stats.longestRally)), 'longest rally'),
        h('div', {}, h('b', {}, String(stats.homeWinners)), 'your winners'),
        h('div', {}, h('b', {}, String(stats.homePerfect || 0)), 'perfect shots'),
        h('div', {}, h('b', {}, String(stats.smashes || 0)), 'smashes'),
      ),
      h(
        'div',
        { class: 'center-row' },
        h('button', { class: 'btn coral', onclick: onAgain }, won ? 'Play again' : 'Rematch!'),
        h('button', { class: 'btn', onclick: onChange }, 'New player'),
        h('button', { class: 'btn ghost', onclick: onMenu }, 'Menu'),
      ),
    );
    this.root.append(modal(h('div', { class: 'screen dim' }, panel), panel, 'Game over'));
    panel.querySelector('.btn')?.focus();
  }
}
