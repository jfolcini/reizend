/**
 * The fast player inside the simulations. It looks at its own hand and at what is still out, never at the other hands, so
 * the imagined deals are played by people who cannot see through the cards either.
 */
import {
  above,
  at,
  beats,
  below,
  count,
  FIRST,
  hands,
  LANE,
  LEFT,
  legal,
  lowest,
  PLACE,
  POINTS,
  put,
  SECOND,
  sheet,
  toMove,
} from './ramschTable.ts';

/** The card this player puts down now. */
export function pick(): number {
  const moves = legal();
  if ((moves & (moves - 1)) === 0) return lowest(moves);
  const mine = hands[toMove()]!;
  const out = at[LEFT]! & ~mine;
  const place = at[PLACE]!;
  let top = 0;
  let pot = 0;
  if (place > 0) {
    top = at[FIRST]!;
    pot = POINTS[top]!;
    if (place > 1) {
      const second = at[SECOND]!;
      pot += POINTS[second]!;
      if (beats(second, top)) top = second;
    }
  }
  let best = -1e9;
  let card = 0;
  for (let m = moves; m; m &= m - 1) {
    const c = lowest(m);
    const lane = LANE[c]!;
    const lower = count(below(lane, c) & out);
    const higher = count(above(lane, c) & out);
    const length = count(lane & mine);
    const p = POINTS[c]!;
    // How likely is this card to take a trick one day, and what would that cost?
    const danger = Math.min(1, 0.25 * lower + (higher === 0 ? 0.3 : 0)) * (p + 8) + (length === 1 ? 2 : 0);
    let v: number;
    if (place === 0) {
      const takes = higher === 0 ? 1 : lower === 0 ? 0.08 : Math.min(0.95, 0.2 + 0.22 * lower);
      // A suit that is nearly gone gives the others room to throw their fulls on it.
      const cost = p + 6 + (lower + higher < 3 ? 8 : 0);
      v = -takes * cost + 0.35 * (1 - takes) * danger + (length <= 2 ? 1 : 0);
    } else if (beats(c, top)) {
      const takes = place === 2 ? 1 : higher === 0 ? 0.95 : lower === 0 ? 0.2 : 0.75;
      v = -takes * (pot + p + 5) + 0.6 * danger;
    } else v = 0.6 * danger + 0.3 * p;
    if (v > best) {
      best = v;
      card = c;
    }
  }
  return card;
}

/** Plays the deal to its end and returns the sheet. */
export function playOut(): number {
  while (hands[toMove()] !== 0) put(pick());
  return sheet();
}
