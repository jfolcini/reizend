/**
 * Open-card solver: what happens if everybody sees everything and nobody errs?
 *
 * Alpha-beta over whole tricks with null windows ("can the declarer still get `need` points?"), a
 * transposition table, and three reductions that lose nothing:
 *
 *  - Cards are renumbered so that only the cards in play have a bit. Thirty bits always fit into a small
 *    integer, so no JavaScript engine has to put a mask on the heap.
 *  - Neighbouring cards of one hand with equal points are the same card. Only the lowest is tried.
 *    Neighbours whose points differ by d (ace and ten: 1) have values at most d apart, which often
 *    settles the second one without a search.
 *  - Two positions that differ only in *which* of the worthless cards are left, but not in who holds
 *    the first, second, third of them, are the same position. `CANON` maps them to one.
 *
 * Seats inside this file are relative to the declarer: 0 = declarer (D), 1 = next to play after the
 * declarer (L), 2 = the player before the declarer (R).
 */
import { popcount } from '../engine/cards.ts';
import { type Card, type Game, isTrump, leadOf, NULL, nullRank, pointsOf, type Seat, strength } from '../engine/index.ts';

export interface OpenPosition {
  game: Game;
  declarer: Seat;
  /** Cards still in hand, by seat, as bit masks. */
  hands: readonly [number, number, number];
  /** Who led the trick in progress, or leads next. */
  leader: Seat;
  /** Cards on the table in playing order (0 to 2). They are no longer in `hands`. */
  trick: readonly Card[];
  /** Card points the declarer has for certain: tricks won plus the skat. */
  points: number;
}

const N = 32;
const PTS = new Int32Array(N);
const LANE = new Int32Array(N);
const CARD = new Int32Array(N);
const BIT = new Int32Array(N);

let ownD = 0;
let ownL = 0;
let ownR = 0;
let trumps = 0;
/** Bits whose lower neighbour is worth the same and belongs to the same suit. */
let same = 0;
let aces = 0;
let tens = 0;
let kings = 0;
let queens = 0;
let jacks = 0;
let duds = 0;

const TT_BITS = 17;
const TT = new Int32Array(2 << TT_BITS);
const TT_SHIFT = 32 - TT_BITS;
let generation = 0;
/** Search effort since the last reset, for benchmarks. */
export const stats = { nodes: 0, loads: 0 };

let bestMove = 31;

const hi = (m: number): number => 31 - Math.clz32(m);

/** One card per group of equal neighbours. `rem` holds every card not yet taken away, the table included. */
function reps(h: number, rem: number): number {
  const gap = same & ~rem;
  let p = h;
  p |= (p << 1) & gap;
  p |= (p << 1) & gap;
  return h & ~((p << 1) & same);
}

function fullsFirst(m: number): number {
  const a = m & aces;
  if (a) return a & -a;
  const t = m & tens;
  if (t) return t & -t;
  const k = m & kings;
  if (k) return k & -k;
  const q = m & queens;
  if (q) return q & -q;
  const j = m & jacks;
  if (j) return j & -j;
  return m & -m;
}

function dudsFirst(m: number): number {
  const z = m & duds;
  if (z) return z & -z;
  const j = m & jacks;
  if (j) return j & -j;
  const q = m & queens;
  if (q) return q & -q;
  const k = m & kings;
  if (k) return k & -k;
  const t = m & tens;
  if (t) return t & -t;
  return m & -m;
}

/**
 * Future declarer points from a position between two tricks. Returns a bound: a result >= need means "at least
 * this much", a result < need means "at most this much".
 */
function node(rem: number, lead: number, left: number, need: number): number {
  if (need <= 0) return 0;
  if (left < need) return left;
  const hd = rem & ownD;
  if ((hd & (hd - 1)) === 0) return lastTrick(rem, lead) ? left : 0;

  stats.nodes++;
  const key = rem | (lead << 30);
  const slot = (Math.imul(key, 0x9e3779b1) >>> TT_SHIFT) << 1;
  let lower = 0;
  let upper = left;
  let hint = 31;
  if (TT[slot] === key) {
    const e = TT[slot + 1]!;
    if (e >>> 19 === generation) {
      lower = e & 127;
      upper = (e >> 7) & 127;
      hint = (e >> 14) & 31;
      if (lower >= need) return lower;
      if (upper < need) return upper;
    }
  }
  bestMove = 31;
  const v =
    lead === 0
      ? leadD(rem, left, need, hint)
      : lead === 1
        ? leadL(rem, left, need, hint)
        : leadR(rem, left, need, hint);
  if (v >= need) lower = v;
  else upper = v;
  TT[slot] = key;
  TT[slot + 1] = (generation << 19) | (bestMove << 14) | (upper << 7) | lower;
  return v;
}

/** Does the declarer win the last trick? */
function lastTrick(rem: number, lead: number): boolean {
  const d = rem & ownD;
  const l = rem & ownL;
  const r = rem & ownR;
  const a = lead === 0 ? d : lead === 1 ? l : r;
  const live = LANE[hi(a)]! | trumps;
  // Cards outside the led suit and trumps cannot win; the others win by position.
  const dl = d & live;
  return dl > (l & live) && dl > (r & live);
}

function leadD(rem: number, left: number, need: number, hint: number): number {
  const hd = rem & ownD;
  const hl = rem & ownL;
  const hr = rem & ownR;
  let moves = reps(hd, rem);
  let best = 0;
  let bestIdx = 31;
  let a = hint < 31 ? (1 << hint) & moves : 0;
  while (moves) {
    if (a === 0) {
      const t = moves & trumps;
      if (t && (hl | hr) & trumps) {
        a = 1 << hi(t);
      } else a = fullsFirst(moves);
    }
    moves &= ~a;
    const ia = hi(a);
    const lane = LANE[ia]!;
    const live = lane | trumps;
    const fl = hl & lane;
    const fr = hr & lane;
    const bs = reps(fl || hl, rem);
    const cs = reps(fr || hr, rem);
    let v = 999;
    // L answers: beat it if possible, otherwise as few points as possible.
    let bm = bs;
    search: while (bm) {
      const bw = bm & live & -(a << 1);
      const b = bw ? fullsFirst(bw) : dudsFirst(bm);
      bm &= ~b;
      const w = b > a && b & live ? b : a;
      const pab = PTS[ia]! + PTS[hi(b)]!;
      let cm = cs;
      while (cm) {
        const cw = w === a ? cm & live & -(w << 1) : 0;
        const c = cw || w !== a ? fullsFirst(cw || cm) : dudsFirst(cm);
        cm &= ~c;
        const p = pab + PTS[hi(c)]!;
        const next = rem & ~(a | b | c);
        const win = c > w && c & live ? c : w;
        const r =
          win === a ? p + node(next, 0, left - p, need - p) : node(next, win === b ? 1 : 2, left - p, need);
        if (r < v) {
          v = r;
          if (v < need) break search;
        }
      }
    }
    if (v >= need) {
      bestMove = ia;
      return v;
    }
    if (v >= best) {
      best = v;
      bestIdx = ia;
    }
    a = 0;
  }
  bestMove = bestIdx;
  return best;
}

function leadL(rem: number, left: number, need: number, hint: number): number {
  const hd = rem & ownD;
  const hl = rem & ownL;
  const hr = rem & ownR;
  let moves = reps(hl, rem);
  let best = 999;
  let bestIdx = 31;
  let a = hint < 31 ? (1 << hint) & moves : 0;
  while (moves) {
    if (a === 0) {
      const s = moves & ~trumps;
      a = fullsFirst(s || moves);
    }
    moves &= ~a;
    const ia = hi(a);
    const lane = LANE[ia]!;
    const live = lane | trumps;
    const fr = hr & lane;
    const fd = hd & lane;
    const cs = reps(fd || hd, rem);
    let bm = reps(fr || hr, rem);
    let va = 999;
    while (bm) {
      const b = fullsFirst(bm);
      bm &= ~b;
      const w = b > a && b & live ? b : a;
      const pab = PTS[ia]! + PTS[hi(b)]!;
      let v = -1;
      let cm = cs;
      while (cm) {
        const cw = cm & live & -(w << 1);
        const c = cw ? fullsFirst(cw) : dudsFirst(cm);
        cm &= ~c;
        const p = pab + PTS[hi(c)]!;
        const next = rem & ~(a | b | c);
        const r = cw
          ? p + node(next, 0, left - p, need - p)
          : node(next, w === a ? 1 : 2, left - p, need);
        if (r > v) {
          v = r;
          if (v >= need) break;
        }
      }
      if (v < need) {
        bestMove = ia;
        return v;
      }
      if (v < va) va = v;
    }
    if (va <= best) {
      best = va;
      bestIdx = ia;
    }
    a = 0;
  }
  bestMove = bestIdx;
  return best;
}

function leadR(rem: number, left: number, need: number, hint: number): number {
  const hd = rem & ownD;
  const hl = rem & ownL;
  const hr = rem & ownR;
  let moves = reps(hr, rem);
  let best = 999;
  let bestIdx = 31;
  let a = hint < 31 ? (1 << hint) & moves : 0;
  while (moves) {
    if (a === 0) {
      const s = moves & ~trumps;
      a = fullsFirst(s || moves);
    }
    moves &= ~a;
    const ia = hi(a);
    const lane = LANE[ia]!;
    const live = lane | trumps;
    const fd = hd & lane;
    const fl = hl & lane;
    const cs = reps(fl || hl, rem);
    let bm = reps(fd || hd, rem);
    let v = -1;
    while (bm) {
      const bw = bm & live & -(a << 1);
      const b = bw ? fullsFirst(bw) : dudsFirst(bm);
      bm &= ~b;
      const w = b > a && b & live ? b : a;
      const pab = PTS[ia]! + PTS[hi(b)]!;
      let u = 999;
      let cm = cs;
      while (cm) {
        const cw = w === b ? cm & live & -(w << 1) : 0;
        const c = cw || w === a ? fullsFirst(cw || cm) : dudsFirst(cm);
        cm &= ~c;
        const p = pab + PTS[hi(c)]!;
        const next = rem & ~(a | b | c);
        const win = c > w && c & live ? c : w;
        const r =
          win === b ? p + node(next, 0, left - p, need - p) : node(next, win === a ? 2 : 1, left - p, need);
        if (r < u) {
          u = r;
          if (u < need) break;
        }
      }
      if (u > v) {
        v = u;
        if (v >= need) break;
      }
    }
    if (v < need) {
      bestMove = ia;
      return v;
    }
    if (v <= best) {
      best = v;
      bestIdx = ia;
    }
    a = 0;
  }
  bestMove = bestIdx;
  return best;
}

// ---------------------------------------------------------------------------------------------------------
// Loading a position

let rootRem = 0;
let rootLead = 0;
let rootA = 0;
let rootB = 0;
let rootCount = 0;
let rootLeft = 0;
let rootPoints = 0;
let rootTurn = 0;
let loadedGame: Game = 0;

/** Renumbers the cards of a position. Results of earlier positions are forgotten. */
export function load(pos: OpenPosition): void {
  stats.loads++;
  if (++generation >= 8192) {
    TT.fill(0);
    generation = 1;
  }
  const { game, declarer } = pos;
  loadedGame = game;
  const rel = (s: number): number => (s - declarer + 3) % 3;
  const own = [0, 0, 0];
  const cards: number[] = [];
  const ownerOf = new Int32Array(32).fill(-1);
  for (let s = 0; s < 3; s++)
    for (let c = 0; c < 32; c++)
      if ((pos.hands[s]! >>> c) & 1) {
        cards.push(c);
        ownerOf[c] = rel(s);
      }
  pos.trick.forEach((c, i) => {
    cards.push(c);
    ownerOf[c] = rel((pos.leader + i) % 3);
  });
  cards.sort((x, y) => leadOf(x, game) - leadOf(y, game) || strength(x, game) - strength(y, game));
  BIT.fill(-1);
  trumps = same = aces = tens = kings = queens = jacks = duds = 0;
  rootRem = 0;
  rootLeft = 0;
  const laneMask = [0, 0, 0, 0, 0];
  cards.forEach((c, i) => {
    const bit = 1 << i;
    CARD[i] = c;
    BIT[c] = i;
    const p = game === NULL ? 0 : pointsOf(c);
    PTS[i] = p;
    rootLeft += p;
    own[ownerOf[c]!]! |= bit;
    laneMask[leadOf(c, game)]! |= bit;
    if (isTrump(c, game)) trumps |= bit;
    if (p === 11) aces |= bit;
    else if (p === 10) tens |= bit;
    else if (p === 4) kings |= bit;
    else if (p === 3) queens |= bit;
    else if (p === 2) jacks |= bit;
    else duds |= bit;
    rootRem |= bit;
    if (i > 0) {
      const d = cards[i - 1]!;
      if (leadOf(d, game) === leadOf(c, game) && PTS[i - 1] === p) same |= bit;
    }
  });
  cards.forEach((c, i) => {
    LANE[i] = laneMask[leadOf(c, game)]!;
  });
  ownD = own[0]!;
  ownL = own[1]!;
  ownR = own[2]!;
  rootLead = rel(pos.leader);
  rootCount = pos.trick.length;
  rootA = rootCount > 0 ? 1 << BIT[pos.trick[0]!]! : 0;
  rootB = rootCount > 1 ? 1 << BIT[pos.trick[1]!]! : 0;
  rootPoints = pos.points;
  rootTurn = (rootLead + rootCount) % 3;
}

/** Search from inside a trick: `a` and `b` are on the table (0 = not played yet). Only used near the root. */
function inside(a: number, b: number, need: number): number {
  if (need <= 0) return 0;
  if (rootLeft < need) return rootLeft;
  const n = a === 0 ? 0 : b === 0 ? 1 : 2;
  if (n === 0) return node(rootRem, rootLead, rootLeft, need);
  const turn = (rootLead + n) % 3;
  const lane = LANE[hi(a)]!;
  const hand = rootRem & (turn === 0 ? ownD : turn === 1 ? ownL : ownR);
  let moves = reps(hand & lane || hand, rootRem);
  let v = turn === 0 ? -1 : 999;
  while (moves) {
    const c = moves & -moves;
    moves &= ~c;
    const r = n === 1 ? inside(a, c, need) : complete(a, b, c, need);
    if (turn === 0 ? r > v : r < v) v = r;
    if (turn === 0 ? v >= need : v < need) break;
  }
  return v;
}

/** Points after the trick a, b, c. */
function complete(a: number, b: number, c: number, need: number): number {
  const live = LANE[hi(a)]! | trumps;
  let w = a;
  let seat = rootLead;
  if (b > w && b & live) {
    w = b;
    seat = (rootLead + 1) % 3;
  }
  if (c > w && c & live) {
    w = c;
    seat = (rootLead + 2) % 3;
  }
  const p = PTS[hi(a)]! + PTS[hi(b)]! + PTS[hi(c)]!;
  const next = rootRem & ~(a | b | c);
  if (next === 0) return seat === 0 ? p : 0;
  return seat === 0 ? p + node(next, 0, rootLeft - p, need - p) : node(next, seat, rootLeft - p, need);
}

/** Bound for the declarer's future points after the player to move plays the card with bit `m`. */
function afterMove(m: number, need: number): number {
  if (rootCount === 0) return inside(m, 0, need);
  if (rootCount === 1) return inside(rootA, m, need);
  return complete(rootA, rootB, m, need);
}

function exact(f: (need: number) => number, guess: number): number {
  let lower = 0;
  let upper = rootLeft;
  let g = Math.max(1, Math.min(guess, upper));
  while (lower < upper) {
    const v = f(g);
    if (v >= g) {
      lower = v;
      g = v + 1;
    } else {
      upper = v;
      g = v;
    }
    if (g <= lower) g = lower + 1;
    if (g > upper) g = upper;
  }
  return lower;
}

/** Final declarer points of the loaded position with best play by everyone. */
export function solveValue(guess = 61 - rootPoints): number {
  return rootPoints + exact((need) => inside(rootA, rootB, need), guess);
}

/** Can the declarer reach at least `target` final points in the loaded position? */
export function solveAtLeast(target: number): boolean {
  const need = target - rootPoints;
  return need <= 0 || inside(rootA, rootB, need) >= need;
}

export interface MoveValue {
  card: Card;
  points: number;
}

/** Exact final declarer points for every legal card of the player to move. */
export function solveMoves(): MoveValue[] {
  const hand = rootRem & (rootTurn === 0 ? ownD : rootTurn === 1 ? ownL : ownR);
  const legal = rootA ? hand & LANE[hi(rootA)]! || hand : hand;
  const out: MoveValue[] = [];
  let guess = 61 - rootPoints;
  for (let m = legal; m; m &= m - 1) {
    const bit = m & -m;
    const v = exact((need) => afterMove(bit, need), guess);
    guess = v;
    out.push({ card: CARD[hi(bit)]!, points: rootPoints + v });
  }
  return out;
}

export const loadedCards = (): number => popcount(rootRem);
export const nullOrder = nullRank;
export const currentGame = (): Game => loadedGame;
