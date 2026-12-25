/**
 * A Ramsch in bare integers: three hands as bit masks, points and tricks per seat, and a fast way to play it to the end.
 * The sampling player (ramschPlay.ts) plays thousands of imagined deals to the end before it puts down a card, so
 * nothing in here allocates.
 *
 * There is one table at a time, like the one loaded position of solver.ts. Card numbers are those of the engine:
 * within a suit, and among the jacks, a higher number is a higher card.
 */
import { JACK_MASK, pointsOf } from '../engine/index.ts';

export const POINTS = Int32Array.from({ length: 32 }, (_, c) => pointsOf(c));
/** Everything that follows a card when it is led: its suit without the jack, or the four jacks. */
export const LANE = Int32Array.from({ length: 32 }, (_, c) => ((c & 7) === 7 ? JACK_MASK : 0x7f << (c & 24)));

/** Highest card in a mask that is not empty. */
export const highest = (m: number): number => 31 - Math.clz32(m);
export const lowest = (m: number): number => 31 - Math.clz32(m & -m);
export const count = (mask: number): number => {
  let m = mask - ((mask >>> 1) & 0x55555555);
  m = (m & 0x33333333) + ((m >>> 2) & 0x33333333);
  return Math.imul((m + (m >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24;
};
/** Cards of a lane above (below) a card. Shifting by 32 would do nothing, so the jack of clubs is a case of its own. */
export const above = (lane: number, c: number): number => (c === 31 ? 0 : lane & (-1 << (c + 1)));
export const below = (lane: number, c: number): number => lane & ((1 << c) - 1);

/** The state. Seats are 0..2 as in the engine. */
export const hands = new Int32Array(3);
export const points = new Int32Array(3);
export const tricks = new Int32Array(3);
/** Everything else, by the names below. */
export const at = new Int32Array(6);
export const LEADER = 0;
/** How many cards lie on the table, and which. */
export const PLACE = 1;
export const FIRST = 2;
export const SECOND = 3;
/** Cards nobody has played yet, those in the skat included. */
export const LEFT = 4;
/** Card points in the skat. */
export const SKAT = 5;

/** Does card b, played later, beat card a? */
export const beats = (b: number, a: number): boolean =>
  (b & 7) === 7 ? (a & 7) !== 7 || b > a : (a & 7) !== 7 && b >> 3 === a >> 3 && b > a;

export const toMove = (): number => (at[LEADER]! + at[PLACE]!) % 3;

/** Cards the player to move may play. */
export function legal(): number {
  const h = hands[toMove()]!;
  return at[PLACE] === 0 ? h : h & LANE[at[FIRST]!]! || h;
}

/** Plays a card for whoever is to move. The third card ends the trick, and the last trick brings the skat. */
export function put(c: number): void {
  const place = at[PLACE]!;
  const seat = (at[LEADER]! + place) % 3;
  hands[seat]! &= ~(1 << c);
  at[LEFT]! &= ~(1 << c);
  if (place < 2) {
    at[FIRST + place] = c;
    at[PLACE] = place + 1;
    return;
  }
  const a = at[FIRST]!;
  const b = at[SECOND]!;
  let best = a;
  let winner = at[LEADER]!;
  if (beats(b, a)) {
    best = b;
    winner = (winner + 1) % 3;
  }
  if (beats(c, best)) winner = seat;
  points[winner]! += POINTS[a]! + POINTS[b]! + POINTS[c]!;
  tricks[winner]!++;
  at[LEADER] = winner;
  at[PLACE] = 0;
  if (hands[seat] === 0) points[winner]! += at[SKAT]!;
}

const SAVED = 15;
const stack = new Int32Array(SAVED * 40);
let depth = 0;
export function save(): void {
  let i = SAVED * depth++;
  for (let s = 0; s < 3; s++) {
    stack[i++] = hands[s]!;
    stack[i++] = points[s]!;
    stack[i++] = tricks[s]!;
  }
  for (let k = 0; k < 6; k++) stack[i++] = at[k]!;
}
/** Goes back to the last `save`. */
export function restore(): void {
  let i = SAVED * --depth;
  for (let s = 0; s < 3; s++) {
    hands[s] = stack[i++]!;
    points[s] = stack[i++]!;
    tricks[s] = stack[i++]!;
  }
  for (let k = 0; k < 6; k++) at[k] = stack[i++]!;
}

/**
 * The sheet when all cards are played, packed into one small integer: three scores of ten bits each, plus 512. The factor for
 * shoving is left out because it is the same for everybody.
 */
export function sheet(): number {
  const a = tricks[0]!;
  const b = tricks[1]!;
  const c = tricks[2]!;
  const all = a + b + c;
  if (a === all || b === all || c === all)
    return pack(a === all ? 120 : 0, b === all ? 120 : 0, c === all ? 120 : 0);
  const x = points[0]!;
  const y = points[1]!;
  const z = points[2]!;
  if (x === y && y === z) return pack(0, 0, 0);
  const most = Math.max(x, y, z);
  const factor = a === 0 || b === 0 || c === 0 ? 2 : 1;
  return pack(x === most ? -x * factor : 0, y === most ? -y * factor : 0, z === most ? -z * factor : 0);
}
const pack = (a: number, b: number, c: number): number => (a + 512) | ((b + 512) << 10) | ((c + 512) << 20);
export const scoreOf = (packed: number, seat: number): number => ((packed >> (10 * seat)) & 1023) - 512;
/** Twice the own score minus the average of the others: what counts when the evening is settled. */
export const relative = (packed: number, seat: number): number =>
  3 * scoreOf(packed, seat) - scoreOf(packed, 0) - scoreOf(packed, 1) - scoreOf(packed, 2);

/** One card per group of equal ones: neighbours in one hand, nobody else's card between them, worth the same. */
export function distinct(moves: number): number {
  if ((moves & (moves - 1)) === 0) return moves;
  let present = at[LEFT]!;
  if (at[PLACE]! > 0) present |= 1 << at[FIRST]!;
  if (at[PLACE]! > 1) present |= 1 << at[SECOND]!;
  let out = moves;
  for (let m = moves; m; m &= m - 1) {
    const c = lowest(m);
    const under = below(LANE[c]!, c) & present;
    if (under === 0) continue;
    const next = highest(under);
    if ((moves >>> next) & 1 && POINTS[next] === POINTS[c]) out &= ~(1 << c);
  }
  return out;
}

/** The card that `distinct` has kept for this one: itself, or the next lower one of its lane. */
export const standIn = (kept: number, c: number): number =>
  (kept >>> c) & 1 ? c : highest(below(LANE[c]!, c) & kept);

/**
 * With open cards: does `me` get away without paying, whatever the two others do about it? With `friends` the question is the
 * opposite one: is there any way at all, if both of them help? Only for the last few cards, it tries everything.
 */
export function getsAway(me: number, friends: boolean): boolean {
  if ((hands[0]! | hands[1]! | hands[2]!) === 0) return scoreOf(sheet(), me) >= 0;
  const enough = friends || toMove() === me;
  for (let m = distinct(legal()); m; m &= m - 1) {
    save();
    put(lowest(m));
    const away = getsAway(me, friends);
    restore();
    if (away === enough) return enough;
  }
  return !enough;
}
