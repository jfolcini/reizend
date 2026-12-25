/**
 * The fast player inside the Ramsch simulations. It looks at its own hand, at what is still out and at the points, never at
 * the other hands, so the imagined deals are played by people who cannot see through the cards either. Its taste is a sum
 * of table entries fitted on the choices of the sampling player, see docs/ai.md.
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
  LEADER,
  LEFT,
  legal,
  lowest,
  PLACE,
  POINTS,
  points,
  put,
  SECOND,
  sheet,
} from './ramschTable.ts';
import { TASTE, WIDTH } from './ramschTaste.ts';

/** How many of the two others have fewer points than this player: 0, 1 or 2 (= pays, as things stand). */
function rank(seat: number): number {
  const p = points[seat]!;
  return (points[(seat + 1) % 3]! < p ? 1 : 0) + (points[(seat + 2) % 3]! < p ? 1 : 0);
}

/** Steps that numbers fall into: points in the trick, cards in hand, own points so far. */
const steps = (size: number, from: readonly number[]): Uint8Array =>
  Uint8Array.from({ length: size }, (_, n) => from.filter((x) => n >= x).length);
const POT = steps(23, [1, 5, 10, 15]);
const PHASE = steps(11, [8, 5]).map((x) => 2 - x);
const LOAD = steps(121, [10, 25, 40]);

/** How much the fast player likes each card it was last asked about. Only differences mean anything. */
export const liking = new Int32Array(32);

/** The card this player puts down now. */
export function pick(): number {
  const moves = legal();
  return (moves & (moves - 1)) === 0 ? lowest(moves) : favorite(moves);
}

/** Writes down how much it likes each of these cards and returns the best. */
export function favorite(moves: number): number {
  const place = at[PLACE]!;
  const leader = at[LEADER]!;
  const seat = (leader + place) % 3;
  const mine = hands[seat]!;
  const out = at[LEFT]! & ~mine;

  // The trick so far: its best card, who has it, what it is worth.
  const overtaken = place > 1 && beats(at[SECOND]!, at[FIRST]!);
  const top = at[overtaken ? SECOND : FIRST]!;
  const winner = place > 0 ? rank((leader + (overtaken ? 1 : 0)) % 3) : 0;
  const worth = place > 0 ? POT[POINTS[at[FIRST]!]! + (place > 1 ? POINTS[at[SECOND]!]! : 0)]! : 0;
  // Leads, follows as the second, is free as the second, and the same as the third.
  const decision = place > 0 ? place * 2 - ((moves & LANE[at[FIRST]!]!) !== 0 ? 1 : 0) : 0;
  const phase = PHASE[count(mine)]!;
  const load = LOAD[points[seat]!]!;
  const place3 = rank(seat);
  const base = decision * WIDTH;

  let lane = 0;
  let laneOut = 0;
  let laneMine = 0;
  let length = 0;
  let left = 0;
  let best = -1e9;
  let card = 0;
  for (let m = moves; m; m &= m - 1) {
    const c = lowest(m);
    if (LANE[c] !== lane) {
      lane = LANE[c]!;
      laneOut = lane & out;
      laneMine = lane & mine;
      length = Math.min(4, count(laneMine)) - 1;
      left = Math.min(4, count(laneOut));
    }
    const kind = (c & 7) === 7 ? 7 + (c >> 3) : c & 7;
    const lower = Math.min(4, count(below(laneOut, c)));
    const higher = Math.min(4, count(above(laneOut, c)));
    const cover = Math.min(2, count(below(laneMine, c)));
    const takes = place > 0 && beats(c, top) ? 1 : 0;
    const v =
      TASTE[base + kind * 5 + lower]! +
      TASTE[base + 55 + kind * 5 + higher]! +
      TASTE[base + 110 + lower * 5 + higher]! +
      TASTE[base + 135 + kind * 4 + length]! +
      TASTE[base + 179 + length * 5 + left]! +
      TASTE[base + 199 + (kind * 2 + takes) * 5 + worth]! +
      TASTE[base + 309 + (takes * 5 + worth) * 3 + place3]! +
      TASTE[base + 339 + kind * 3 + winner]! +
      TASTE[base + 372 + kind * 3 + phase]! +
      TASTE[base + 405 + (takes * 4 + load) * 3 + phase]! +
      TASTE[base + 429 + kind * 3 + cover]! +
      TASTE[base + 462 + (takes * 5 + higher) * 5 + lower]!;
    liking[c] = v;
    if (v > best) {
      best = v;
      card = c;
    }
  }
  return card;
}

/** Plays the deal to its end and returns the sheet. */
export function playOut(): number {
  while (hands[(at[LEADER]! + at[PLACE]!) % 3] !== 0) put(pick());
  return sheet();
}
