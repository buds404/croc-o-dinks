/**
 * Energy and power-ups.
 *
 * Every player has an energy meter from 0 to 1. It fills a little with every shot,
 * a bit more for perfectly timed ones, and in bursts for both players when a rally
 * gets long ("rally fever"). Losing a point gives a small comeback boost.
 *
 * When the meter is full the player can fire their character's power:
 *   timed  - a boost that lasts a few seconds
 *   shot   - the player's next shot is special
 */
export const ENERGY = {
  HIT: 0.035, // any legal shot
  PERFECT: 0.05, // extra for a perfectly timed shot
  FEVER_AT: 8, // first rally-fever burst at this many shots...
  FEVER_EVERY: 6, // ...then every this many shots after
  FEVER: 0.12, // burst for both players
  LOST_POINT: 0.08, // comeback energy for the player who lost the point
};

export const POWERS = {
  chompy: {
    name: 'Zoomies',
    blurb: 'Runs super fast for a few seconds',
    type: 'timed',
    duration: 5,
    speed: 1.45,
    color: 0xff7a59,
  },
  sal: {
    name: 'Croc Rocket',
    blurb: 'One blistering, dead-on drive',
    type: 'shot',
    shot: 'rocket',
    color: 0xff9f1c,
  },
  gabby: {
    name: 'Kitchen Magic',
    blurb: 'A perfect dink that barely bounces',
    type: 'shot',
    shot: 'feather',
    color: 0xff8fc7,
  },
  boudreaux: {
    name: 'The Wall',
    blurb: 'Huge reach for a few seconds',
    type: 'timed',
    duration: 7,
    reach: 1.6,
    color: 0x2f8fe0,
  },
  tatho: {
    name: 'Wiggle Ball',
    blurb: 'A shot that wobbles all over the place',
    type: 'shot',
    shot: 'wiggle',
    color: 0xc86bff,
  },
};

export function powerFor(id) {
  return POWERS[id] || POWERS.sal;
}

/** Wiggle shots: sideways acceleration a(t) = A cos(w t). Returns to its line every cycle. */
export const WIGGLE = { A: 15, W: 9 };
