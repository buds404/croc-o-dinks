import { h, icon, ICONS } from './dom.js';
import { ROSTER } from '../scene/characters.js';
import { DIFFICULTY } from '../game/match.js';
import { SIDE } from '../game/constants.js';

const isTouch = () => matchMedia('(pointer: coarse)').matches;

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

  title({ onPlay, onHowTo }) {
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
    const corner = h('div', { class: 'corner' }, this.fullscreenButton(), this.soundButton());
    const note = h('div', { class: 'footer-note' }, isTouch() ? 'Tip: add to your home screen for full-screen play' : 'Best with sound on');
    this.root.append(h('div', { class: 'screen title' }, logo, menu, corner, note));
  }

  // ------------------------------------------------------------- how to play

  howTo({ onClose }) {
    const touch = isTouch();
    const panel = h(
      'div',
      { class: 'panel', role: 'dialog', 'aria-label': 'How to play' },
      h('h2', {}, 'How to play'),
      h('p', { class: 'sub' }, 'Your croc or gator runs to the ball. You time and pick the shot.'),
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
            h('li', {}, h('kbd', {}, 'W A S D'), ' or ', h('kbd', {}, 'arrows'), ': move (optional)'),
            h('li', {}, h('kbd', {}, 'Space'), ': smart shot'),
            h('li', {}, h('kbd', {}, 'J'), ' dink, ', h('kbd', {}, 'K'), ' drive, ', h('kbd', {}, 'L'), ' lob'),
            h('li', {}, 'Hold ', h('kbd', {}, 'A'), ' or ', h('kbd', {}, 'D'), ' while hitting to aim'),
            h('li', {}, h('kbd', {}, 'Esc'), ' pause, ', h('kbd', {}, 'M'), ' mute'),
          ),
        ),
        h(
          'section',
          {},
          h('h3', {}, 'Timing'),
          h('ul', {}, h('li', {}, 'Hit when the ball reaches the ring at your feet.'), h('li', {}, 'Too early or too late and your shot gets wobbly.')),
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
      ),
      h('div', { class: 'center-row' }, h('button', { class: 'btn', onclick: onClose }, 'Got it!')),
    );
    const wrap = h('div', { class: 'screen dim' }, panel);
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
    this.root.append(h('div', { class: 'screen dim' }, panel));
  }

  // ------------------------------------------------------------- HUD

  showHud({ home, away, onPause }) {
    this.clear();
    const side = (cls, def) => {
      const score = h('span', { class: 'sb-score' }, '0');
      const el = h(
        'div',
        { class: `sb-side ${cls}` },
        h('img', { src: this.portraits[def.id] || '', alt: '' }),
        h('span', { class: 'sb-name' }, def.name),
        h('span', { class: 'serve-dot', title: 'Serving' }),
        score,
      );
      el.style.background = def.species === 'croc' ? 'var(--crocs)' : 'var(--gators)';
      return { el, score };
    };
    const H = side('home', home);
    const A = side('away', away);
    const call = h('b', {}, '0-0');
    const board = h('div', { class: 'scoreboard', role: 'status', 'aria-live': 'polite' }, H.el, h('div', { class: 'sb-mid' }, 'SCORE', call), A.el);
    const hint = h('div', { class: 'hint' });
    const pause = h('button', { class: 'icon-btn', 'aria-label': 'Pause', title: 'Pause (Esc)', onclick: onPause }, icon(ICONS.pause));
    const layer = h('div', { class: 'hud' }, board, h('div', { class: 'corner' }, pause), hint);
    this.root.append(layer);
    this.hud = { layer, H, A, call, hint, last: { [SIDE.HOME]: 0, [SIDE.AWAY]: 0 } };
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

  pause({ onResume, onRestart, onQuit, onHowTo }) {
    const wrap = h(
      'div',
      { class: 'screen dim' },
      h(
        'div',
        { class: 'panel', role: 'dialog', 'aria-label': 'Paused' },
        h('h2', {}, 'Timeout!'),
        h(
          'div',
          { class: 'center-row', style: { flexDirection: 'column', alignItems: 'stretch' } },
          h('button', { class: 'btn coral', onclick: onResume }, 'Resume'),
          h('button', { class: 'btn', onclick: onHowTo }, 'How to play'),
          h('button', { class: 'btn ghost', onclick: onRestart }, 'Restart game'),
          h('button', { class: 'btn ghost', onclick: onQuit }, 'Quit to menu'),
        ),
        h('div', { class: 'center-row' }, this.soundButton()),
      ),
    );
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
        h('div', {}, h('b', {}, String(stats.dinks)), 'your dinks'),
      ),
      h(
        'div',
        { class: 'center-row' },
        h('button', { class: 'btn coral', onclick: onAgain }, won ? 'Play again' : 'Rematch!'),
        h('button', { class: 'btn', onclick: onChange }, 'New player'),
        h('button', { class: 'btn ghost', onclick: onMenu }, 'Menu'),
      ),
    );
    this.root.append(h('div', { class: 'screen dim' }, panel));
    panel.querySelector('.btn')?.focus();
  }
}
