import { BALL, COURT, RULES, SIDE, isInCourt, sideOfZ } from './constants.js';

/**
 * Singles pickleball rules: side-out scoring, diagonal serves that must clear the
 * kitchen, the two-bounce rule, the kitchen (non-volley zone) rule, and games to
 * 11 (or a custom target) won by 2. Pure logic, no rendering.
 */
export class Rules {
  constructor({ target = RULES.TARGET_SCORE, firstServer = SIDE.HOME } = {}) {
    this.target = target;
    this.score = { [SIDE.HOME]: 0, [SIDE.AWAY]: 0 };
    this.server = firstServer;
    this.winner = null;
    this.resetRally();
  }

  resetRally() {
    this.rally = {
      hits: 0,
      lastHitter: null,
      bounces: { [SIDE.HOME]: 0, [SIDE.AWAY]: 0 },
      over: false,
    };
  }

  get receiver() {
    return -this.server;
  }

  /** +1 or -1: the server stands on their right when their own score is even. */
  serveLane(side = this.server) {
    const even = this.score[side] % 2 === 0;
    return side * (even ? 1 : -1);
  }

  /** The diagonal service court the serve has to land in. */
  serviceBox() {
    const lane = -this.serveLane();
    return { side: this.receiver, lane };
  }

  /** Volleys are only allowed once the serve and the return have both bounced. */
  volleyAllowed() {
    return this.rally.hits >= 3;
  }

  /** Score call, server's score first, e.g. "4-2". */
  call() {
    return `${this.score[this.server]}-${this.score[this.receiver]}`;
  }

  /**
   * A player touches the ball. Returns a fault object, or null if the hit is legal.
   * `bounced` says whether the ball has bounced on the hitter's side since the last hit.
   */
  onHit(side, { bounced, feetInKitchen }) {
    const r = this.rally;
    if (r.over) return null;
    const isServe = r.hits === 0;
    if (!isServe) {
      if (!bounced && !this.volleyAllowed()) {
        return this.fault(side, 'two-bounce', 'Two-bounce rule!');
      }
      if (!bounced && feetInKitchen) {
        return this.fault(side, 'kitchen', 'Kitchen fault!');
      }
    }
    r.hits++;
    r.lastHitter = side;
    r.bounces[SIDE.HOME] = 0;
    r.bounces[SIDE.AWAY] = 0;
    return null;
  }

  /** The ball touches the court (or the ground around it). */
  onBounce(x, z) {
    const r = this.rally;
    if (r.over || r.lastHitter === null) return null;
    const side = sideOfZ(z);
    r.bounces[side]++;
    const hitter = r.lastHitter;

    if (side === hitter) {
      // Only possible after the ball fails to cross the net.
      return this.fault(hitter, 'net', 'Into the net!');
    }
    if (r.bounces[side] === 1) {
      if (r.hits === 1) {
        if (!this.serveIsIn(x, z)) {
          const kitchen = Math.abs(z) <= COURT.KITCHEN + BALL.RADIUS && isInCourt(x, z);
          return this.fault(hitter, kitchen ? 'serve-kitchen' : 'serve-out', kitchen ? 'Serve in the kitchen!' : 'Serve out!');
        }
        return null;
      }
      if (!isInCourt(x, z)) return this.fault(hitter, 'out', 'Out!');
      return null;
    }
    // Second bounce on the same side: the player there never got it back.
    return this.fault(side, 'double-bounce', 'Winner!');
  }

  onNet() {
    const r = this.rally;
    if (r.over || r.lastHitter === null) return null;
    return this.fault(r.lastHitter, 'net', 'Into the net!');
  }

  serveIsIn(x, z) {
    const { side, lane } = this.serviceBox();
    const R = BALL.RADIUS;
    if (sideOfZ(z) !== side) return false;
    const az = Math.abs(z);
    if (az <= COURT.KITCHEN + R || az > COURT.HALF_L + R) return false;
    if (Math.abs(x) > COURT.HALF_W + R) return false;
    return x * lane >= -R; // the centerline is in
  }

  fault(side, kind, label) {
    this.rally.over = true;
    return { faultBy: side, winner: -side, kind, label };
  }

  /**
   * Applies the result of a finished rally with side-out scoring.
   * Returns { scored, sideOut, gameOver }.
   */
  award(fault) {
    const rallyWinner = fault.winner;
    let scored = false;
    let sideOut = false;
    if (rallyWinner === this.server) {
      this.score[this.server]++;
      scored = true;
    } else {
      this.server = rallyWinner;
      sideOut = true;
    }
    const a = this.score[SIDE.HOME];
    const b = this.score[SIDE.AWAY];
    if (Math.max(a, b) >= this.target && Math.abs(a - b) >= RULES.WIN_BY) {
      this.winner = a > b ? SIDE.HOME : SIDE.AWAY;
    }
    this.resetRally();
    return { scored, sideOut, gameOver: this.winner !== null };
  }
}
