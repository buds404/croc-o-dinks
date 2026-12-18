/** Player settings, saved in this browser only. Every value is validated on load. */
const KEY = 'cod:settings';

export const CROWD_LEVELS = { off: 0, calm: 0.35, lively: 1 };

export const DEFAULTS = {
  volume: 80, // 0-100
  crowd: 'calm', // off | calm | lively
  movement: 'manual', // manual | auto
  difficulty: 'pro', // rookie | pro | king
  crowdSounds: true, // cheers, ribbits and groans
  umpire: true, // a voice calls the score
  talk: true, // trash talk quick-chat and opponent replies
  marker: true, // landing guide: a ring where incoming balls will land
  shake: true, // camera shake on smashes
  haptics: true, // a short buzz on hits, on phones that support it
};

const pick = (v, options, fallback) => (options.includes(v) ? v : fallback);

export function loadSettings() {
  let raw = {};
  try {
    raw = JSON.parse(localStorage.getItem(KEY) || '{}') || {};
  } catch {
    raw = {};
  }
  const vol = Number(raw.volume);
  return {
    volume: Number.isFinite(vol) ? Math.max(0, Math.min(100, Math.round(vol))) : DEFAULTS.volume,
    crowd: pick(raw.crowd, Object.keys(CROWD_LEVELS), DEFAULTS.crowd),
    movement: pick(raw.movement, ['manual', 'auto'], DEFAULTS.movement),
    difficulty: pick(raw.difficulty, ['rookie', 'pro', 'king'], DEFAULTS.difficulty),
    crowdSounds: typeof raw.crowdSounds === 'boolean' ? raw.crowdSounds : DEFAULTS.crowdSounds,
    umpire: typeof raw.umpire === 'boolean' ? raw.umpire : DEFAULTS.umpire,
    talk: typeof raw.talk === 'boolean' ? raw.talk : DEFAULTS.talk,
    marker: typeof raw.marker === 'boolean' ? raw.marker : DEFAULTS.marker,
    shake: typeof raw.shake === 'boolean' ? raw.shake : DEFAULTS.shake,
    haptics: typeof raw.haptics === 'boolean' ? raw.haptics : DEFAULTS.haptics,
  };
}

/** True if the player has saved settings before (so defaults can follow system preferences). */
export function hasSavedSettings() {
  try {
    return localStorage.getItem(KEY) !== null;
  } catch {
    return false;
  }
}

export function saveSettings(s) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // Private mode or full storage: settings just won't persist.
  }
}
