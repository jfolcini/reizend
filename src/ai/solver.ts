/**
 * Open-card solver: what happens if everybody sees everything and nobody errs?
 *
 * The search asks yes/no questions: "can the declarer still get `need` points from here?" Every answer comes with
 * a number (at least v, or at most v), and an exact value is found by asking a few times. What makes it fast:
 *
 *  - **Small masks.** Only cards in play get a bit, weakest to strongest within a suit, trumps on top. Thirty bits
 *    are a small integer in every JavaScript engine, so no mask ever lands on the heap, and "beats" is `>`.
 *  - **Equal cards.** Neighbours in one hand with equal points are one card. If their points differ by d (ace and
 *    ten: 1), their values differ by at most d, which often settles the second without a search.
 *  - **Shapes.** What can happen in a position depends only on who holds the first, second, third … card of each
 *    suit. Two positions of the same shape allow the same play, and their values differ by no more than their
 *    cards do in points. The table is keyed by shape and corrects its bounds by that difference.
 *  - **Sure winners.** A quick count of tricks the declarer cannot lose settles many endings at once.
 *  - **Order.** The first card tried is usually the right one; see order.ts.
 *
 * Seats in this file are relative to the declarer: 0 = declarer, 1 = the defender after them, 2 = the one before.
 * There is one loaded position at a time. JavaScript is single-threaded, so nobody can get in between.
 */
import { popcount } from '../engine/cards.ts';
import {
  type Card,
  type Game,
  isTrump,
  leadOf,
  NULL,
  pointsOf,
  type Seat,
  strength,
} from '../engine/index.ts';
import { CARD, SUIT } from './order.ts';

export interface OpenPosition {
  game: Game;
  declarer: Seat;
  /** Cards still in hand, by seat, as bit masks (`toMask`). */
  hands: readonly [number, number, number] | Int32Array;
  /** Who led the trick in progress, or leads the next one. */
  leader: Seat;
  /** Cards on the table in playing order (0 to 2). They are no longer in `hands`. */
  trick: readonly Card[];
  /** Card points the declarer has for certain: tricks won so far plus the skat. */
  points: number;
}

/** Positions looked at since the page was loaded. For benchmarks. */
export const stats = { nodes: 0 };

// ---------------------------------------------------------------------------------------------------------------
// The loaded position. Arrays are indexed by bit number.

const PTS = new Int32Array(32);
/** Mask of all cards of the same suit (or trump). */
const LANE = new Int32Array(32);
const CARD_AT = new Int32Array(32);
const BIT_OF = new Int32Array(32);
/** Kind of card for ordering: 0..4 = dud, queen, king, ten, ace; 5..10 = the same as trumps, then jack. */
const KIND = new Int32Array(32);
const own = new Int32Array(3);
let ownD = 0;
let ownL = 0;
let ownR = 0;
let trumps = 0;
/** Bits whose lower neighbour has the same suit and the same points. */
let same = 0;
let aces = 0;
let tens = 0;
let kings = 0;
let queens = 0;
let jacks = 0;
/** Bits that have another card of their suit 1, 2, 4, 8 places below. Used to spread a mask downwards. */
let below1 = 0;
let below2 = 0;
let below4 = 0;
let below8 = 0;
let isNull = false;

/** Shape tables: for every subset of a suit, the lowest subset in which the same hands follow in the same order. */
const SHAPE = new Int32Array(8 + 5 * 256 + 2048);
/** Null only: 1 if the declarer can always stay below in this suit. */
const TIGHT = new Uint8Array(SHAPE.length);
const laneShift = new Int32Array(5);
const laneBits = new Int32Array(5);
const laneTable = new Int32Array(5);
let s0 = 0;
let s1 = 0;
let s2 = 0;
let s3 = 0;
let s4 = 0;
let m0 = 0;
let m1 = 0;
let m2 = 0;
let m3 = 0;
let m4 = 0;
let t1 = 0;
let t2 = 0;
let t3 = 0;
let t4 = 0;

/**
 * Transposition table, four words per entry: shape and leader, the cards the lower bound was found with, the cards
 * the upper bound was found with, and generation (13 bits) | best lead (5) | upper bound (7) | lower bound (7).
 */
const TT_BITS = 15;
const TT = new Int32Array(4 << TT_BITS);
let generation = 0;

/** Index of the highest set bit. */
const top = (m: number): number => 31 - Math.clz32(m);

function shape(rem: number): number {
  return (
    SHAPE[(rem >> s0) & m0]! |
    SHAPE[t1 + ((rem >> s1) & m1)]! |
    SHAPE[t2 + ((rem >> s2) & m2)]! |
    SHAPE[t3 + ((rem >> s3) & m3)]! |
    SHAPE[t4 + ((rem >> s4) & m4)]!
  );
}

/** Two positions of one shape: by how many points do the cards of `x` exceed their counterparts in `y`? */
function surplus(x: number, y: number): number {
  let differ = x ^ y;
  let sum = 0;
  while (differ) {
    const lane = LANE[top(differ)]!;
    differ &= ~lane;
    let p = x & lane;
    let q = y & lane;
    while (p) {
      const d = PTS[top(p)]! - PTS[top(q)]!;
      if (d > 0) sum += d;
      p ^= 1 << top(p);
      q ^= 1 << top(q);
    }
  }
  return sum;
}

/** One card per group of equal neighbours. `rem` holds every card not yet taken away, the table included. */
function distinct(cards: number, rem: number): number {
  const gap = same & ~rem;
  let p = cards;
  p |= (p << 1) & gap;
  p |= (p << 1) & gap;
  if (isNull) for (let i = 0; i < 4; i++) p |= (p << 1) & gap;
  return cards & ~((p << 1) & same);
}

/** Cards in `moves` that share a hand and an unbroken stretch of the suit with card `c`. */
function neighbours(c: number, lane: number, hand: number, moves: number, rem: number): number {
  const others = rem & ~hand & lane;
  const above = others & -(c << 1);
  const below = others & (c - 1);
  return moves & lane & ((above & -above) - 1) & (below ? -(2 << top(below)) : -1);
}

// ---------------------------------------------------------------------------------------------------------------
// Move ordering

const MOVES = new Int32Array(11 * 3 * 12);
const SCORE = new Int32Array(11 * 3 * 12);

/**
 * Writes `moves` to MOVES[base…], most promising first, and returns how many there are.
 * decision = leader * 3 + place in the trick; `next` and `prev` are the hands of the other two players.
 * For the second and third card: `led` = mask of the suit led, `w` = best card so far, `mate` = 2 if it is the
 * partner's, `threat` = the best answer the last player has (0 if nobody plays after this).
 */
function order(
  decision: number,
  moves: number,
  hand: number,
  next: number,
  prev: number,
  base: number,
  led: number,
  w: number,
  mate: number,
  threat: number,
): number {
  const rem = hand | next | prev;
  const live = led | trumps;
  let count = 0;
  let lane = 0;
  let best = 0;
  let owner = 0;
  let others = 0;
  for (let m = moves; m; m &= m - 1) {
    const c = m & -m;
    const i = top(c);
    if (LANE[i] !== lane) {
      lane = LANE[i]!;
      best = 1 << top(rem & lane);
      owner = best & hand ? 1 : best & next ? 2 : 3;
      const p = next & lane;
      const q = prev & lane;
      others = (p === 0 ? 0 : (p & (p - 1)) === 0 ? 3 : 6) + (q === 0 ? 0 : (q & (q - 1)) === 0 ? 1 : 2);
    }
    const holder = c === best ? 0 : owner;
    let effect = holder;
    if (led) {
      const beats = c > w && (c & live) !== 0;
      effect = (beats ? 1 : 0) + mate + (threat > (beats ? c : w) ? 4 : 0) + (c & led ? 8 : 0);
    }
    const s = SUIT[decision * 36 + holder * 9 + others]! + CARD[decision * 176 + effect * 11 + KIND[i]!]!;
    let j = base + count++;
    for (; j > base && SCORE[j - 1]! < s; j--) {
      SCORE[j] = SCORE[j - 1]!;
      MOVES[j] = MOVES[j - 1]!;
    }
    SCORE[j] = s;
    MOVES[j] = c;
  }
  return count;
}

// ---------------------------------------------------------------------------------------------------------------
// Suit games and Grand

/** Points of the k fattest cards of a hand. */
function fattest(hand: number, k: number): number {
  let sum = 0;
  let left = k;
  for (let m = hand & aces; m && left; m &= m - 1, left--) sum += 11;
  if (left) for (let m = hand & tens; m && left; m &= m - 1, left--) sum += 10;
  if (left) for (let m = hand & kings; m && left; m &= m - 1, left--) sum += 4;
  if (left) for (let m = hand & queens; m && left; m &= m - 1, left--) sum += 3;
  if (left) for (let m = hand & jacks; m && left; m &= m - 1, left--) sum += 2;
  return sum;
}

function fattestCard(m: number): number {
  const x = m & aces || m & tens || m & kings || m & queens || m & jacks || m;
  return x & -x;
}

/**
 * The most the defenders can still get if the declarer just makes his sure winners. Every other card of his loses at
 * most one trick, to which each defender adds at most his next fattest card. 999 = no sure winner found.
 */
function worstLoss(rem: number, lead: number): number {
  const hd = rem & ownD;
  const hl = rem & ownL;
  const hr = rem & ownR;
  const defenders = hl | hr;
  // Everything at or below the defenders' best card of each suit.
  let covered = defenders;
  covered |= (covered & below1) >> 1;
  covered |= (covered & below2) >> 2;
  covered |= (covered & below4) >> 4;
  covered |= (covered & below8) >> 8;
  const boss = hd & ~covered;
  const mine = hd & trumps;
  const theirs = defenders & trumps;
  let sure = 0;
  // Once they have no trumps, his trumps and top cards all win: if they lead something he does not have he trumps it.
  let drawn = theirs === 0 && (mine !== 0 || lead === 0);
  if (!drawn) {
    sure = boss & trumps;
    if (lead === 0 && sure) {
      const k = popcount(sure);
      drawn = k >= popcount(hl & trumps) && k >= popcount(hr & trumps);
    }
    if (!drawn && mine) {
      // Each of their trumps can beat one of his. Assume it catches the fattest.
      let beatable = mine & ~sure;
      const n = popcount(theirs);
      if (popcount(beatable) > n) {
        for (let i = 0; i < n; i++) beatable &= ~fattestCard(beatable);
        sure |= beatable;
      }
    }
  }
  if (drawn) {
    sure = mine | boss;
    // A suit in which his top cards outlast both defenders is good down to the last card.
    for (let rest = hd & ~sure; rest; ) {
      const lane = LANE[top(rest)]!;
      const k = popcount(sure & lane);
      if (k && k >= popcount(hl & lane) && k >= popcount(hr & lane)) sure |= hd & lane;
      rest &= ~lane;
    }
  }
  if (sure === 0) return 999;
  let sum = 0;
  let k = 0;
  for (let lose = hd & ~sure; lose; lose &= lose - 1, k++) sum += PTS[top(lose & -lose)]!;
  return k === 0 ? 0 : sum + fattest(hl, k) + fattest(hr, k);
}

let bestLead = 31;

/**
 * Points the declarer still gets from a position between two tricks with `n` cards each, worth `left` points in all.
 * A result >= need means "at least this many", a result < need "at most this many".
 */
function between(rem: number, lead: number, left: number, need: number, n: number): number {
  if (need <= 0) return 0;
  if (left < need) return left;
  if (n === 1) return winsLast(rem, lead) ? left : 0;
  stats.nodes++;
  const key = shape(rem) | (lead << 30);
  const slot = (Math.imul(key, 0x9e3779b1) >>> (32 - TT_BITS)) << 2;
  let hint = 31;
  if (TT[slot] === key && TT[slot + 3]! >>> 19 === generation) {
    const e = TT[slot + 3]!;
    let lower = e & 127;
    if (lower >= need) {
      if (TT[slot + 1] !== rem) lower -= surplus(TT[slot + 1]!, rem);
      if (lower >= need) return lower;
    }
    let upper = (e >> 7) & 127;
    if (upper < need) {
      if (TT[slot + 2] !== rem) upper += surplus(rem, TT[slot + 2]!);
      if (upper < need) return upper;
    }
    hint = (e >> 14) & 31;
  }
  const loss = worstLoss(rem, lead);
  if (loss <= left - need) return left - loss;

  bestLead = 31;
  const v = trick(rem, lead, 0, 0, 0, 0, 0, 0, left, need, n, hint < 31 ? 1 << hint : 0);

  let lower = 0;
  let upper = 127;
  let lowerCards = 0;
  let upperCards = 0;
  if (TT[slot] === key && TT[slot + 3]! >>> 19 === generation) {
    const e = TT[slot + 3]!;
    lower = e & 127;
    upper = (e >> 7) & 127;
    lowerCards = TT[slot + 1]!;
    upperCards = TT[slot + 2]!;
  }
  if (v >= need) {
    lower = v;
    lowerCards = rem;
  } else {
    upper = v;
    upperCards = rem;
  }
  TT[slot] = key;
  TT[slot + 1] = lowerCards;
  TT[slot + 2] = upperCards;
  TT[slot + 3] = (generation << 19) | (bestLead << 14) | (upper << 7) | lower;
  return v;
}

/** Does the declarer win a trick to which everybody plays their last card? */
function winsLast(rem: number, lead: number): boolean {
  const led = rem & (lead === 0 ? ownD : lead === 1 ? ownL : ownR);
  const live = LANE[top(led)]! | trumps;
  const d = rem & ownD & live;
  return d > (rem & ownL & live) && d > (rem & ownR & live);
}

/** The best card a hand can put on a trick in which `led` was led: highest of the suit, else highest trump. */
const answer = (hand: number, led: number): number => {
  const m = hand & led || hand & trumps;
  return m ? 1 << top(m) : 0;
};

/**
 * One player adds a card to the trick; `place` = 0, 1, 2. So far `w` wins it for seat `ws`, `table` holds the cards
 * lying there, worth `pts`. Same meaning of `need` and of the result as in `between`.
 */
function trick(
  rem: number,
  lead: number,
  place: number,
  led: number,
  w: number,
  ws: number,
  table: number,
  pts: number,
  left: number,
  need: number,
  n: number,
  hint: number,
): number {
  const seat = lead + place >= 3 ? lead + place - 3 : lead + place;
  const max = seat === 0;
  const hand = rem & (max ? ownD : seat === 1 ? ownL : ownR);
  let moves = distinct(hand & led || hand, rem);
  const base = (n * 3 + place) * 12;
  let count = 1;
  if ((moves & (moves - 1)) === 0) MOVES[base] = moves;
  else {
    const next = rem & (max ? ownL : seat === 1 ? ownR : ownD);
    const prev = rem & (max ? ownR : seat === 1 ? ownD : ownL);
    const mate = place > 0 && !max && ws !== 0 ? 2 : 0;
    const threat = place === 1 ? answer(next, led) : 0;
    count = order(lead * 3 + place, moves, hand, next, prev, base, led, w, mate, threat);
  }
  let best = max ? -1 : 999;
  let bestCard = 31;
  for (let x = hint & moves ? -1 : 0; x < count; x++) {
    const c = x < 0 ? hint : MOVES[base + x]!;
    if ((c & moves) === 0) continue;
    moves &= ~c;
    const i = top(c);
    const lane = LANE[i]!;
    const sum = pts + PTS[i]!;
    let v: number;
    if (place === 0) v = trick(rem, lead, 1, lane, c, seat, c, sum, left, need, n, 0);
    else {
      const wins = c > w && (c & (led | trumps)) !== 0;
      const nw = wins ? c : w;
      const ns = wins ? seat : ws;
      if (place === 1) v = trick(rem, lead, 2, led, nw, ns, table | c, sum, left, need, n, 0);
      else {
        const rest = rem & ~(table | c);
        v =
          ns === 0
            ? sum + between(rest, 0, left - sum, need - sum, n - 1)
            : between(rest, ns, left - sum, need, n - 1);
      }
    }
    if (max ? v > best : v < best) {
      best = v;
      bestCard = i;
      if (max ? v >= need : v < need) break;
    }
    // This card has failed by some margin. So have its neighbours, unless their points could close the gap.
    const margin = max ? need - v : v - need + 1;
    if (margin > 1 && moves & lane) {
      for (let q = neighbours(c, lane, hand, moves, rem); q; q &= q - 1) {
        const other = q & -q;
        const d = Math.abs(PTS[top(other)]! - PTS[i]!);
        if (d >= margin) continue;
        moves &= ~other;
        const u = max ? v + d : v - d;
        if (max ? u > best : u < best) best = u;
      }
    }
  }
  if (place === 0) bestLead = bestCard;
  return best;
}

// ---------------------------------------------------------------------------------------------------------------
// Null

/** In every suit the declarer holds, can he always stay below? Then nobody can make him take a trick. */
function watertight(rem: number): boolean {
  return (
    (TIGHT[(rem >> s0) & m0]! &
      TIGHT[t1 + ((rem >> s1) & m1)]! &
      TIGHT[t2 + ((rem >> s2) & m2)]! &
      TIGHT[t3 + ((rem >> s3) & m3)]!) ===
    1
  );
}

/** Null, between two tricks: can the defenders still make the declarer take one? */
function falls(rem: number, lead: number): boolean {
  if (rem === 0) return false;
  if (lead !== 0 && watertight(rem)) return false;
  stats.nodes++;
  const key = shape(rem) | (lead << 30);
  const slot = (Math.imul(key, 0x9e3779b1) >>> (32 - TT_BITS)) << 2;
  if (TT[slot] === key && TT[slot + 3]! >>> 19 === generation) return (TT[slot + 3]! & 1) === 1;
  const v = nullTrick(rem, lead, 0, 0, 0, 0, 0);
  TT[slot] = key;
  TT[slot + 3] = (generation << 19) | (v ? 1 : 0);
  return v;
}

function nullTrick(
  rem: number,
  lead: number,
  place: number,
  led: number,
  w: number,
  ws: number,
  table: number,
): boolean {
  const seat = (lead + place) % 3;
  const hand = rem & own[seat]!;
  const follow = hand & led;
  let moves: number;
  if (seat !== 0) moves = distinct(follow || hand, rem);
  else if (place === 0) moves = distinct(hand, rem);
  else if (follow) {
    // The highest card that stays below costs least. In the middle he may also go over and hope that the last player must.
    const under = follow & (w - 1);
    moves = (under ? 1 << top(under) : 0) | (place === 1 ? distinct(follow & ~(w - 1), rem) : 0);
    if (moves === 0) return true;
  } else {
    // Free to throw something away: the highest card of some suit.
    moves = 0;
    for (let h = hand; h; h &= ~LANE[top(h)]!) moves |= 1 << top(h);
  }
  // Defenders attack from below, the declarer gets rid of high cards first.
  while (moves) {
    const c = seat === 0 ? 1 << top(moves) : moves & -moves;
    moves &= ~c;
    const wins = place === 0 || (c > w && (c & led) !== 0);
    const nw = wins ? c : w;
    const ns = wins ? seat : ws;
    let v: boolean;
    if (place < 2) v = nullTrick(rem, lead, place + 1, place === 0 ? LANE[top(c)]! : led, nw, ns, table | c);
    else v = ns === 0 || falls(rem & ~(table | c), ns);
    if (v !== (seat === 0)) return v;
  }
  return seat === 0;
}

// ---------------------------------------------------------------------------------------------------------------
// Loading a position and asking questions about it

/** All 32 cards per game: suits first, trumps last, weak to strong. */
const SEQUENCE: readonly (readonly Card[])[] = ([0, 1, 2, 3, 4, 5] as Game[]).map((game) =>
  Array.from({ length: 32 }, (_, c) => c).sort(
    (a, b) => leadOf(a, game) - leadOf(b, game) || strength(a, game) - strength(b, game),
  ),
);

let rootRem = 0;
let rootLead = 0;
let rootPlace = 0;
let rootLed = 0;
let rootBest = 0;
let rootBestSeat = 0;
let rootTable = 0;
let rootTablePoints = 0;
let rootLeft = 0;
let rootPoints = 0;
let rootCards = 0;

/**
 * Sets up a position. With `countTricks` every card counts one point, so that "all remaining points" means "all
 * remaining tricks" (for Schwarz); `points` should then be 0.
 */
export function load(pos: OpenPosition, countTricks = false): void {
  if (++generation >= 8192) {
    TT.fill(0);
    generation = 1;
  }
  const { game, declarer, leader, trick: onTable } = pos;
  isNull = game === NULL;
  const seats = [declarer, (declarer + 1) % 3, (declarer + 2) % 3];
  let handD = pos.hands[seats[0]!]!;
  let handL = pos.hands[seats[1]!]!;
  let handR = pos.hands[seats[2]!]!;
  rootLead = (leader - declarer + 3) % 3;
  rootPlace = onTable.length;
  for (let i = 0; i < rootPlace; i++) {
    const s = (rootLead + i) % 3;
    if (s === 0) handD |= 1 << onTable[i]!;
    else if (s === 1) handL |= 1 << onTable[i]!;
    else handR |= 1 << onTable[i]!;
  }

  ownD = ownL = ownR = 0;
  trumps = same = aces = tens = kings = queens = jacks = 0;
  below1 = below2 = below4 = below8 = 0;
  rootRem = rootLeft = 0;
  s0 = s1 = s2 = s3 = s4 = m0 = m1 = m2 = m3 = m4 = 0;
  BIT_OF.fill(-1);
  const all = handD | handL | handR;
  let n = 0;
  let table = 1;
  let lanes = 0;
  laneShift.fill(0);
  laneBits.fill(0);
  laneTable.fill(0);
  SHAPE[0] = 0;
  TIGHT[0] = 1;
  const sequence = SEQUENCE[game]!;
  for (let k = 0; k < 32; ) {
    // One suit at a time: cards k … end-1 of the sequence.
    const lead = leadOf(sequence[k]!, game);
    const start = n;
    for (; k < 32 && leadOf(sequence[k]!, game) === lead; k++) {
      const c = sequence[k]!;
      if (((all >>> c) & 1) === 0) continue;
      const bit = 1 << n;
      const p = isNull ? 0 : countTricks ? 1 : pointsOf(c);
      CARD_AT[n] = c;
      BIT_OF[c] = n;
      PTS[n] = p;
      rootRem |= bit;
      rootLeft += p;
      if ((handD >>> c) & 1) ownD |= bit;
      else if ((handL >>> c) & 1) ownL |= bit;
      else ownR |= bit;
      const kind = p === 11 ? 4 : p === 10 ? 3 : p === 4 ? 2 : p === 3 ? 1 : p === 2 ? 5 : 0;
      KIND[n] = kind;
      if (kind === 4) aces |= bit;
      else if (kind === 3) tens |= bit;
      else if (kind === 2) kings |= bit;
      else if (kind === 1) queens |= bit;
      else if (kind === 5) jacks |= bit;
      if (isTrump(c, game)) {
        trumps |= bit;
        KIND[n] = kind + 5;
      }
      if (n > start && PTS[n - 1] === p) same |= bit;
      if (n - start >= 1) below1 |= bit;
      if (n - start >= 2) below2 |= bit;
      if (n - start >= 4) below4 |= bit;
      if (n - start >= 8) below8 |= bit;
      n++;
    }
    if (n === start) continue;
    const size = n - start;
    for (let i = start; i < n; i++) LANE[i] = ((1 << size) - 1) << start;
    laneShift[lanes] = start;
    laneBits[lanes] = (1 << size) - 1;
    // The first suit's table must start at 0, see `shape`.
    laneTable[lanes] = lanes === 0 ? 0 : table;
    buildShapes(lanes === 0 ? 0 : table, start, size);
    table = (lanes === 0 ? 0 : table) + (1 << size);
    lanes++;
  }
  own[0] = ownD;
  own[1] = ownL;
  own[2] = ownR;
  // Suits that nobody holds share a table entry that says "nothing here".
  SHAPE[table] = 0;
  TIGHT[table] = 1;
  for (let i = lanes; i < 5; i++) laneTable[i] = table;
  s0 = laneShift[0]!;
  s1 = laneShift[1]!;
  s2 = laneShift[2]!;
  s3 = laneShift[3]!;
  s4 = laneShift[4]!;
  m0 = laneBits[0]!;
  m1 = laneBits[1]!;
  m2 = laneBits[2]!;
  m3 = laneBits[3]!;
  m4 = laneBits[4]!;
  t1 = laneTable[1]!;
  t2 = laneTable[2]!;
  t3 = laneTable[3]!;
  t4 = laneTable[4]!;

  rootCards = Math.ceil(n / 3);
  rootPoints = pos.points;
  rootLed = rootBest = rootBestSeat = rootTable = rootTablePoints = 0;
  for (let i = 0; i < rootPlace; i++) {
    const b = BIT_OF[onTable[i]!]!;
    const c = 1 << b;
    if (i === 0) rootLed = LANE[b]!;
    if (i === 0 || (c > rootBest && c & (rootLed | trumps))) {
      rootBest = c;
      rootBestSeat = (rootLead + i) % 3;
    }
    rootTable |= c;
    rootTablePoints += PTS[b]!;
  }
}

function buildShapes(offset: number, start: number, size: number): void {
  SHAPE[offset] = 0;
  TIGHT[offset] = 1;
  const holder = (b: number): number => ((ownD >> b) & 1 ? 0 : (ownL >> b) & 1 ? 1 : 2);
  for (let subset = 1; subset < 1 << size; subset++) {
    const highest = top(subset);
    const without = subset ^ (1 << highest);
    const prefix = SHAPE[offset + without]!;
    let b = prefix ? top(prefix) + 1 : start;
    const who = holder(start + highest);
    while (holder(b) !== who) b++;
    SHAPE[offset + subset] = prefix | (1 << b);
    if (isNull) {
      // Below his k-th lowest card (k = 0, 1, …) at most k cards of the others may be missing from his hand.
      let ok = TIGHT[offset + without]!;
      if (who === 0) {
        const mine = popcount(without & (ownD >> start));
        if (popcount(without) - mine > mine) ok = 0;
      }
      TIGHT[offset + subset] = ok;
    }
  }
}

/** Bound on the declarer's future points in the loaded position. Null: 1 if he takes a trick, 0 if not. */
function ask(need: number): number {
  if (isNull) {
    const v =
      rootPlace === 0
        ? falls(rootRem, rootLead)
        : nullTrick(rootRem, rootLead, rootPlace, rootLed, rootBest, rootBestSeat, rootTable);
    return v ? 1 : 0;
  }
  if (need <= 0) return 0;
  if (rootLeft < need) return rootLeft;
  if (rootPlace === 0) return between(rootRem, rootLead, rootLeft, need, rootCards);
  return trick(
    rootRem,
    rootLead,
    rootPlace,
    rootLed,
    rootBest,
    rootBestSeat,
    rootTable,
    rootTablePoints,
    rootLeft,
    need,
    rootCards,
    0,
  );
}

/** The same after the player to move has played the card with bit `c`. */
function askAfter(c: number, need: number): number {
  const seat = (rootLead + rootPlace) % 3;
  const wins = rootPlace === 0 || (c > rootBest && (c & (rootLed | trumps)) !== 0);
  const w = wins ? c : rootBest;
  const ws = wins ? seat : rootBestSeat;
  const led = rootPlace === 0 ? LANE[top(c)]! : rootLed;
  if (isNull) {
    if (rootPlace < 2) return nullTrick(rootRem, rootLead, rootPlace + 1, led, w, ws, rootTable | c) ? 1 : 0;
    return ws === 0 || falls(rootRem & ~(rootTable | c), ws) ? 1 : 0;
  }
  if (need <= 0) return 0;
  if (rootLeft < need) return rootLeft;
  const sum = rootTablePoints + PTS[top(c)]!;
  if (rootPlace < 2)
    return trick(
      rootRem,
      rootLead,
      rootPlace + 1,
      led,
      w,
      ws,
      rootTable | c,
      sum,
      rootLeft,
      need,
      rootCards,
      0,
    );
  const rest = rootRem & ~(rootTable | c);
  if (rest === 0) return ws === 0 ? sum : 0;
  return ws === 0
    ? sum + between(rest, 0, rootLeft - sum, need - sum, rootCards - 1)
    : between(rest, ws, rootLeft - sum, need, rootCards - 1);
}

/** Narrows a bound down to the exact number, starting from a guess. `c` = 0 asks about the position itself. */
function exact(c: number, guess: number): number {
  if (isNull) return c ? askAfter(c, 1) : ask(1);
  let lower = 0;
  let upper = rootLeft;
  let need = Math.max(1, Math.min(guess, upper));
  while (lower < upper) {
    const v = c ? askAfter(c, need) : ask(need);
    if (v >= need) lower = need = v;
    else upper = need = v;
    if (need <= lower) need = lower + 1;
  }
  return lower;
}

/** Final declarer points of the loaded position with best play by all. Null: 1 = he has to take a trick, 0 = safe. */
export function solve(guess = 61): number {
  return (isNull ? 0 : rootPoints) + exact(0, guess - rootPoints);
}

/** Can the declarer reach at least `target` points in the end? (Null: is he made to take a trick?) */
export function reaches(target: number): boolean {
  const need = target - rootPoints;
  return isNull ? ask(1) === 1 : need <= 0 || ask(need) >= need;
}

/** The legal cards of the player to move, one bit per group of equal cards. */
function rootMoves(): number {
  const hand = rootRem & own[(rootLead + rootPlace) % 3]!;
  return distinct(hand & rootLed || hand, rootRem);
}

/** A card of the player to move together with all cards equal to it, as a mask of engine cards. */
function twins(c: number): number {
  const hand = rootRem & own[(rootLead + rootPlace) % 3]!;
  let cards = 1 << CARD_AT[top(c)]!;
  for (let b = c << 1; b & same && b & hand; b <<= 1) cards |= 1 << CARD_AT[top(b)]!;
  return cards;
}

/** The legal cards after which the declarer still reaches `target`, as a mask of engine cards. */
export function movesReaching(target: number): number {
  const need = target - rootPoints;
  let out = 0;
  for (let m = rootMoves(); m; m &= m - 1) {
    const c = m & -m;
    if (isNull ? askAfter(c, 1) === 1 : need <= 0 || askAfter(c, need) >= need) out |= twins(c);
  }
  return out;
}

/** Exact final declarer points after each legal card, written to `out[card]` (32 entries). Null: 1 or 0 as in `solve`. */
export function moveValues(out: Int32Array, guess = 61): void {
  let g = guess - rootPoints;
  for (let m = rootMoves(); m; m &= m - 1) {
    const c = m & -m;
    const v = exact(c, g);
    g = v;
    for (let cards = twins(c); cards; cards &= cards - 1)
      out[top(cards & -cards)] = isNull ? v : rootPoints + v;
  }
}
