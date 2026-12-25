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
  DECK,
  type Game,
  leadOf,
  NULL,
  pointsOf,
  type Seat,
  strength,
  TRUMP,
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
/** The seat `steps` places after another one. */
const after = (seat: number, steps: number): number => (seat + steps >= 3 ? seat + steps - 3 : seat + steps);
const cardsOf = (seat: number): number => (seat === 0 ? ownD : seat === 1 ? ownL : ownR);

/**
 * The tricks in progress, one row for every number of cards on the table: row = 4 × cards per hand + cards on the table. Deeper tricks
 * have lower rows, so whatever the search writes further down cannot disturb the trick it came from. A row with nothing on the table stays 0.
 */
const ROWS = 4 * 11;
/** Mask of the suit that was led. */
const LED = new Int32Array(ROWS);
/** The best card so far and the seat that has played it. */
const BEST = new Int32Array(ROWS);
const HOLDER = new Int32Array(ROWS);
/** The cards on the table and what they are worth. */
const TABLE = new Int32Array(ROWS);
const WORTH = new Int32Array(ROWS);

/** Adds card `c` to the trick of this row. The trick with the card on it is the next row. */
function lay(lead: number, row: number, c: number): void {
  const place = row & 3;
  const i = top(c);
  const led = place === 0 ? LANE[i]! : LED[row]!;
  const takes = c > BEST[row]! && (c & (led | trumps)) !== 0;
  LED[row + 1] = led;
  BEST[row + 1] = takes ? c : BEST[row]!;
  HOLDER[row + 1] = takes ? after(lead, place) : HOLDER[row]!;
  TABLE[row + 1] = TABLE[row]! | c;
  WORTH[row + 1] = WORTH[row]! + PTS[i]!;
}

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
  const gone = same & ~rem;
  let p = cards;
  p |= (p << 1) & gone;
  p |= (p << 1) & gone;
  if (isNull) for (let i = 0; i < 4; i++) p |= (p << 1) & gone;
  return cards & ~((p << 1) & same);
}

/**
 * A card has failed by some margin. So have its neighbours, the cards in `moves` that share a hand and an unbroken stretch of the suit
 * with it, unless their points could close the gap.
 */
function asBad(c: number, hand: number, moves: number, rem: number, margin: number): number {
  const lane = LANE[top(c)]!;
  const others = rem & ~hand & lane;
  const above = others & -(c << 1);
  const below = others & (c - 1);
  let out = 0;
  for (let q = moves & lane & ((above & -above) - 1) & (below ? -(2 << top(below)) : -1); q; q &= q - 1)
    if (gap(q & -q, c) < margin) out |= q & -q;
  return out;
}
/** By how much two cards differ in points. */
const gap = (a: number, b: number): number => Math.abs(PTS[top(a)]! - PTS[top(b)]!);
/** The widest gap between a card and any of some others. */
function widest(cards: number, c: number): number {
  let most = 0;
  for (let q = cards; q; q &= q - 1) most = Math.max(most, gap(q & -q, c));
  return most;
}

// ---------------------------------------------------------------------------------------------------------------
// Move ordering

/** Twelve places per row. */
const MOVES = new Int32Array(ROWS * 12);
const SCORE = new Int32Array(ROWS * 12);

/** How much of a suit another hand holds: nothing, one card, more. */
const some = (m: number): number => (m === 0 ? 0 : (m & (m - 1)) === 0 ? 1 : 2);

/** The best card a hand can put on a trick in which `led` was led: highest of the suit, else highest trump. */
const answer = (hand: number, led: number): number => {
  const m = hand & led || hand & trumps;
  return m ? 1 << top(m) : 0;
};

/**
 * What a second or third card does to the trick: 1 = takes it, 2 = it lies with the partner so far (`mate`), 4 = the last player can
 * beat it (`threat` is the best answer there), 8 = follows suit.
 */
function effect(row: number, c: number, mate: number, threat: number): number {
  const led = LED[row]!;
  const w = BEST[row]!;
  const takes = c > w && (c & (led | trumps)) !== 0;
  return (takes ? 1 : 0) + mate + (threat > (takes ? c : w) ? 4 : 0) + (c & led ? 8 : 0);
}

/** Inserts a card into the sorted list that starts at `base` and ends before `end`. */
function insert(base: number, end: number, c: number, score: number): void {
  let j = end;
  for (; j > base && SCORE[j - 1]! < score; j--) {
    SCORE[j] = SCORE[j - 1]!;
    MOVES[j] = MOVES[j - 1]!;
  }
  SCORE[j] = score;
  MOVES[j] = c;
}

/** Writes `moves` to MOVES[row * 12 …], most promising first, and returns how many there are. */
function order(rem: number, lead: number, row: number, moves: number): number {
  const place = row & 3;
  const seat = after(lead, place);
  const hand = rem & cardsOf(seat);
  const next = rem & cardsOf(after(seat, 1));
  const prev = rem & cardsOf(after(seat, 2));
  const mate = seat !== 0 && HOLDER[row] !== 0 ? 2 : 0;
  const threat = place === 1 ? answer(next, LED[row]!) : 0;
  const decision = lead * 3 + place;
  const base = row * 12;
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
      others = 3 * some(next & lane) + some(prev & lane);
    }
    const holder = c === best ? 0 : owner;
    const does = place === 0 ? holder : effect(row, c, mate, threat);
    const score = SUIT[decision * 36 + holder * 9 + others]! + CARD[decision * 176 + does * 11 + KIND[i]!]!;
    insert(base, base + count++, c, score);
  }
  return count;
}

/** Lists the cards to try and returns how many there are. A single card needs no thought. */
function list(rem: number, lead: number, row: number, moves: number): number {
  if (moves & (moves - 1)) return order(rem, lead, row, moves);
  MOVES[row * 12] = moves;
  return 1;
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
  const v = trick(rem, lead, left, need, 4 * n, hint < 31 ? 1 << hint : 0);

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

/** One player adds a card to the trick of this row. Same meaning of `need` and of the result as in `between`. */
function trick(rem: number, lead: number, left: number, need: number, row: number, hint: number): number {
  const seat = after(lead, row & 3);
  const max = seat === 0;
  const hand = rem & cardsOf(seat);
  let moves = distinct(hand & LED[row]! || hand, rem);
  const count = list(rem, lead, row, moves);
  const base = row * 12;
  let best = max ? -1 : 999;
  let bestCard = 0;
  for (let x = hint & moves ? -1 : 0; x < count; x++) {
    const c = x < 0 ? hint : MOVES[base + x]!;
    if ((c & moves) === 0) continue;
    moves &= ~c;
    const v = playing(rem, lead, left, need, row, c);
    // How far this card is from settling the question for the player to move.
    const margin = max ? need - v : v - need + 1;
    if (margin <= 0 || (max ? v > best : v < best)) {
      best = v;
      bestCard = c;
    }
    if (margin <= 0) break;
    if (margin === 1 || (moves & LANE[top(c)]!) === 0) continue;
    const spare = asBad(c, hand, moves, rem, margin);
    if (spare === 0) continue;
    moves &= ~spare;
    const d = widest(spare, c);
    best = max ? Math.max(best, v + d) : Math.min(best, v - d);
  }
  if ((row & 3) === 0) bestLead = bestCard ? top(bestCard) : 31;
  return best;
}

/** The same once card `c` has been played. */
function playing(rem: number, lead: number, left: number, need: number, row: number, c: number): number {
  lay(lead, row, c);
  return (row & 3) < 2 ? trick(rem, lead, left, need, row + 1, 0) : goOn(rem, left, need, row + 1);
}

/** The finished trick of this row goes to its winner, who leads to the next one. */
function goOn(rem: number, left: number, need: number, row: number): number {
  const rest = rem & ~TABLE[row]!;
  const winner = HOLDER[row]!;
  const sum = WORTH[row]!;
  const n = (row >> 2) - 1;
  return winner === 0
    ? sum + between(rest, 0, left - sum, need - sum, n)
    : between(rest, winner, left - sum, need, n);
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

/** Null, between two tricks with `n` cards each: can the defenders still make the declarer take one? */
function falls(rem: number, lead: number, n: number): boolean {
  if (rem === 0) return false;
  if (lead !== 0 && watertight(rem)) return false;
  stats.nodes++;
  const key = shape(rem) | (lead << 30);
  const slot = (Math.imul(key, 0x9e3779b1) >>> (32 - TT_BITS)) << 2;
  if (TT[slot] === key && TT[slot + 3]! >>> 19 === generation) return (TT[slot + 3]! & 1) === 1;
  const v = nullTrick(rem, lead, 4 * n);
  TT[slot] = key;
  TT[slot + 3] = (generation << 19) | (v ? 1 : 0);
  return v;
}

/** Cards that make sense for the declarer of a Null. None at all if he cannot help taking the trick. */
function escapes(hand: number, rem: number, row: number): number {
  const place = row & 3;
  if (place === 0) return distinct(hand, rem);
  const follow = hand & LED[row]!;
  if (follow) {
    // The highest card that stays below costs least. In the middle he may also go over and hope that the last player must.
    const lower = BEST[row]! - 1;
    const under = follow & lower;
    return (under ? 1 << top(under) : 0) | (place === 1 ? distinct(follow & ~lower, rem) : 0);
  }
  // Free to throw something away: the highest card of some suit.
  let highest = 0;
  for (let h = hand; h; h &= ~LANE[top(h)]!) highest |= 1 << top(h);
  return highest;
}

/** Null: one player adds a card to the trick of this row. Does the declarer have to take a trick, now or later? */
function nullTrick(rem: number, lead: number, row: number): boolean {
  const seat = after(lead, row & 3);
  const mine = seat === 0;
  const hand = rem & cardsOf(seat);
  let moves = mine ? escapes(hand, rem, row) : distinct(hand & LED[row]! || hand, rem);
  // Defenders attack from below, the declarer gets rid of high cards first.
  while (moves) {
    const c = mine ? 1 << top(moves) : moves & -moves;
    moves &= ~c;
    if (nullAfter(rem, lead, row, c) !== mine) return !mine;
  }
  return mine;
}

/** The same once card `c` has been played. */
function nullAfter(rem: number, lead: number, row: number, c: number): boolean {
  lay(lead, row, c);
  if ((row & 3) < 2) return nullTrick(rem, lead, row + 1);
  const winner = HOLDER[row + 1]!;
  return winner === 0 || falls(rem & ~TABLE[row + 1]!, winner, (row >> 2) - 1);
}

// ---------------------------------------------------------------------------------------------------------------
// Loading a position and asking questions about it

/** The suits of every game and then the trumps, each from weak to strong. */
const LANES: readonly (readonly (readonly Card[])[])[] = ([0, 1, 2, 3, 4, 5] as Game[]).map((game) =>
  [0, 1, 2, 3, TRUMP].map((lead) =>
    DECK.filter((c) => leadOf(c, game) === lead).sort((a, b) => strength(a, game) - strength(b, game)),
  ),
);
/** Kind of a card by its points: 1 queen, 2 king, 3 ten, 4 ace, 5 jack, 0 everything else. */
const KIND_BY_POINTS = Int8Array.of(0, 0, 5, 1, 2, 0, 0, 0, 0, 0, 3, 4);
/** Cards of each kind, and of each seat counted from the declarer (there with the cards on the table). */
const ofKind = new Int32Array(6);
const dealt = new Int32Array(3);

let rootRem = 0;
let rootLead = 0;
/** The row of the trick on the table, see ROWS. */
let rootRow = 0;
let rootLeft = 0;
let rootPoints = 0;

/** Empties everything that a position fills. */
function clear(): void {
  if (++generation >= 8192) {
    TT.fill(0);
    generation = 1;
  }
  rootRem = rootLeft = trumps = same = 0;
  below1 = below2 = below4 = below8 = 0;
  own.fill(0);
  ofKind.fill(0);
  BIT_OF.fill(-1);
  laneShift.fill(0);
  laneBits.fill(0);
  laneTable.fill(0);
}

/**
 * Sets up a position. With `countTricks` every card counts one point, so that "all remaining points" means "all
 * remaining tricks" (for Schwarz); `points` should then be 0.
 */
export function load(pos: OpenPosition, countTricks = false): void {
  clear();
  const { game, declarer, leader, trick: table } = pos;
  isNull = game === NULL;
  rootLead = (leader - declarer + 3) % 3;
  rootPoints = pos.points;
  for (let s = 0; s < 3; s++) dealt[s] = pos.hands[(declarer + s) % 3]!;
  table.forEach((c, i) => {
    dealt[(rootLead + i) % 3]! |= 1 << c;
  });
  let n = 0;
  let lanes = 0;
  let offset = 0;
  LANES[game]!.forEach((cards, lead) => {
    const start = n;
    for (const c of cards) {
      const seat = dealt.findIndex((h) => ((h >>> c) & 1) === 1);
      if (seat < 0) continue;
      addCard(c, n, seat, isNull ? 0 : countTricks ? 1 : pointsOf(c));
      if (n > start && PTS[n - 1] === PTS[n]) same |= 1 << n;
      n++;
    }
    if (n > start) {
      addLane(lanes++, offset, start, n - start);
      if (lead === TRUMP) raiseTrumps(start, n);
      offset += 1 << (n - start);
    }
  });
  nameMasks(lanes, offset);
  layTable(table, Math.ceil(n / 3));
}

/** Gives a card its bit. */
function addCard(c: Card, n: number, seat: number, worth: number): void {
  const bit = 1 << n;
  const kind = KIND_BY_POINTS[worth]!;
  CARD_AT[n] = c;
  BIT_OF[c] = n;
  PTS[n] = worth;
  KIND[n] = kind;
  ofKind[kind]! |= bit;
  own[seat]! |= bit;
  rootRem |= bit;
  rootLeft += worth;
}

/** Closes a suit of `size` cards whose lowest has bit `start`, with its table of shapes at `offset`. */
function addLane(lane: number, offset: number, start: number, size: number): void {
  const cards = ((1 << size) - 1) << start;
  for (let i = start; i < start + size; i++) LANE[i] = cards;
  below1 |= cards & (cards << 1);
  below2 |= cards & (cards << 2);
  below4 |= cards & (cards << 4);
  below8 |= cards & (cards << 8);
  laneShift[lane] = start;
  laneBits[lane] = (1 << size) - 1;
  laneTable[lane] = offset;
  buildShapes(offset, start, size);
}

function raiseTrumps(start: number, end: number): void {
  for (let i = start; i < end; i++) {
    trumps |= 1 << i;
    KIND[i]! += 5;
  }
}

/** Copies the masks into plain variables: the search reads them all the time, and that is faster than reading arrays. */
function nameMasks(lanes: number, free: number): void {
  [ownD, ownL, ownR] = own as unknown as [number, number, number];
  aces = ofKind[4]!;
  tens = ofKind[3]!;
  kings = ofKind[2]!;
  queens = ofKind[1]!;
  jacks = ofKind[5]!;
  // Suits that nobody holds share a table entry that says "nothing here".
  SHAPE[free] = 0;
  TIGHT[free] = 1;
  for (let i = lanes; i < 5; i++) laneTable[i] = free;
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
}

/** Lays out the trick in progress; `n` = cards per hand before it began. */
function layTable(table: readonly Card[], n: number): void {
  rootRow = 4 * n;
  for (const c of table) lay(rootLead, rootRow++, 1 << BIT_OF[c]!);
}

function buildShapes(offset: number, start: number, size: number): void {
  SHAPE[offset] = 0;
  TIGHT[offset] = 1;
  const holder = (b: number): number => ((own[0]! >> b) & 1 ? 0 : (own[1]! >> b) & 1 ? 1 : 2);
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
        const mine = popcount(without & (own[0]! >> start));
        if (popcount(without) - mine > mine) ok = 0;
      }
      TIGHT[offset + subset] = ok;
    }
  }
}

/** Bound on the declarer's future points in the loaded position. Null: 1 if he takes a trick, 0 if not. */
function ask(need: number): number {
  const atRest = (rootRow & 3) === 0;
  if (isNull) {
    const v = atRest ? falls(rootRem, rootLead, rootRow >> 2) : nullTrick(rootRem, rootLead, rootRow);
    return v ? 1 : 0;
  }
  if (need <= 0) return 0;
  if (rootLeft < need) return rootLeft;
  return atRest
    ? between(rootRem, rootLead, rootLeft, need, rootRow >> 2)
    : trick(rootRem, rootLead, rootLeft, need, rootRow, 0);
}

/** The same after the player to move has played the card with bit `c`. */
function askAfter(c: number, need: number): number {
  if (isNull) return nullAfter(rootRem, rootLead, rootRow, c) ? 1 : 0;
  if (need <= 0) return 0;
  if (rootLeft < need) return rootLeft;
  return playing(rootRem, rootLead, rootLeft, need, rootRow, c);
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

/** Cards of the player to move. */
const rootHand = (): number => rootRem & cardsOf(after(rootLead, rootRow & 3));

/** The legal cards of the player to move, one bit per group of equal cards. */
const rootMoves = (): number => distinct(rootHand() & LED[rootRow]! || rootHand(), rootRem);

/** A card of the player to move together with all cards equal to it, as a mask of engine cards. */
function twins(c: number): number {
  const hand = rootHand();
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
