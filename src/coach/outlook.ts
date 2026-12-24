/**
 * What becomes of this one trick if I play a certain card? For the positions no maxim covers. The hidden cards
 * are dealt out at random (see `worlds`), and the players behind me are assumed to do the obvious: win what is
 * worth winning, give points to their own side, keep the jacks when nothing is in it.
 */
import {
  type Card,
  type Game,
  isJack,
  isTrump,
  leadOf,
  pointsOf,
  type Seat,
  strength,
  TRUMP,
} from '../engine/index.ts';
import { classMask, type Pos, worlds } from './read.ts';

export interface Outlook {
  /** Share of layouts in which my side gets the trick. */
  ours: number;
  /** Average card points of the trick, positive when they go to my side. */
  points: number;
}

/** What a card is worth beyond this trick, on top of half its points. */
const price = (c: Card, game: Game): number => (isJack(c) ? 5 : isTrump(c, game) ? 2 : 0);

export function outlook(p: Pos, mine: Card): Outlook {
  const { game } = p;
  const lead = p.lead ?? leadOf(mine, game);
  const mask = classMask(p, lead);
  const side = (s: Seat): boolean => (s === p.decl) === p.solo;
  const beats = (a: Card, top: Card): boolean => {
    const la = leadOf(a, game);
    const lt = leadOf(top, game);
    return la === lt ? strength(a, game) > strength(top, game) : la === TRUMP;
  };
  const start =
    p.top === null || beats(mine, p.top) ? { top: mine, seat: p.me } : { top: p.top, seat: p.topSeat! };
  const after = p.k.playersAfter;
  let wins = 0;
  let points = 0;

  /** Best play from seat number i on: [value for my side, trick points, my side wins]. */
  const go = (
    w: readonly number[],
    i: number,
    top: Card,
    seat: Seat,
    pot: number,
  ): [number, number, boolean] => {
    if (i === after.length) {
      const us = side(seat);
      return [us ? pot : -pot, us ? pot : -pot, us];
    }
    const s = after[i]!;
    const hand = w[s]!;
    const follow = hand & mask;
    const us = side(s);
    let best: [number, number, boolean] | null = null;
    for (let m = follow || hand; m; m &= m - 1) {
      const c = 31 - Math.clz32(m & -m);
      const up = beats(c, top);
      const r = go(w, i + 1, up ? c : top, up ? s : seat, pot + pointsOf(c));
      // A card's own points count half: kept back, it would still score about every other time.
      const own = pointsOf(c) / 2 + price(c, game);
      const v = r[0] + (us ? -own : own) * 1;
      if (!best || (us ? v > best[0] : v < best[0])) best = [v, r[1], r[2]];
    }
    return best ?? go(w, i + 1, top, seat, pot);
  };

  const all = worlds(p);
  for (const w of all) {
    const [, pts, us] = go(w, 0, start.top, start.seat, p.pot + pointsOf(mine));
    points += pts;
    if (us) wins++;
  }
  const n = Math.max(1, all.length);
  return { ours: wins / n, points: points / n };
}
