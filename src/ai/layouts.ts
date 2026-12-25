/**
 * Where could the hidden cards be? This file deals them out in every way that fits what a player has seen (who is
 * out of what, how many cards everybody holds) and gives each layout a weight: how likely is it that sensible
 * people with these cards would have bid, put away and played what they did?
 *
 * The weights are a product of a few rough factors, all listed in `plausibility`. They need not be exact. They
 * have to be right about the big things: nobody puts a jack into the skat, a declarer has a hand worth declaring,
 * a player who passed at once does not hold four jacks.
 */
import {
  type BidState,
  type Card,
  type Contract,
  forehand,
  type Game,
  GRAND,
  isVoid,
  type Knowledge,
  type Lead,
  leadOf,
  NULL,
  nextBid,
  nullRank,
  pointsOf,
  refusedAtOnce,
  type Seat,
  type Trick,
  toMask,
  trumpMask,
  type View,
  winningIndex,
} from '../engine/index.ts';
import { doubles } from './defense.ts';
import { winLogit } from './handEval.ts';

export interface Layouts {
  count: number;
  /** hands[seat][i] = cards that seat holds in layout i, as a mask. */
  hands: readonly [Int32Array, Int32Array, Int32Array];
  /** Cards in the skat in layout i. */
  skat: Int32Array;
  weight: Float64Array;
  /** True if this is every possible layout and not a sample. */
  complete: boolean;
}

const ANY_ORDER = 700;
const SEATS: readonly Seat[] = [0, 1, 2];

const choose = (n: number, k: number): number => {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 0; i < k; i++) r = (r * (n - i)) / (i + 1);
  return Math.round(r);
};

/** The unseen cards by who may hold them, and how many each of the two hidden hands needs. The skat takes anything. */
interface Hidden {
  both: Card[];
  onlyA: Card[];
  onlyB: Card[];
  sizeA: number;
  sizeB: number;
}
/** A gets `i` of the cards that only A may hold, B gets `j` of theirs, and the rest comes from the cards that both may hold. */
interface Split {
  i: number;
  j: number;
  ways: number;
}

function splitsOf({ both, onlyA, onlyB, sizeA, sizeB }: Hidden): Split[] {
  const splits: Split[] = [];
  for (let i = 0; i <= Math.min(onlyA.length, sizeA); i++)
    for (let j = 0; j <= Math.min(onlyB.length, sizeB); j++) {
      const fromBoth = sizeA - i;
      const ways =
        choose(onlyA.length, i) *
        choose(onlyB.length, j) *
        choose(both.length, fromBoth) *
        choose(both.length - fromBoth, sizeB - j);
      if (ways > 0) splits.push({ i, j, ways });
    }
  return splits;
}

const waysIn = (splits: readonly Split[]): number => splits.reduce((sum, s) => sum + s.ways, 0);

type Store = (handA: number, handB: number) => void;

/** Calls `visit` with every set of `size` of these cards. */
function subsets(cards: readonly Card[], size: number, visit: (mask: number) => void): void {
  const go = (from: number, left: number, mask: number): void => {
    if (left === 0) visit(mask);
    else for (let x = from; x <= cards.length - left; x++) go(x + 1, left - 1, mask | (1 << cards[x]!));
  };
  go(0, size, 0);
}

/** Lists every way to deal the hidden cards. */
function dealAll({ both, onlyA, onlyB, sizeA, sizeB }: Hidden, splits: readonly Split[], store: Store): void {
  for (const { i, j } of splits)
    subsets(onlyA, i, (x) =>
      subsets(onlyB, j, (y) =>
        subsets(both, sizeA - i, (p) => {
          const rest = both.filter((c) => !((p >>> c) & 1));
          subsets(rest, sizeB - j, (q) => store(x | p, y | q));
        }),
      ),
    );
}

/** Deals the hidden cards at random, every possible way with the same chance. */
function dealSome(
  h: Hidden,
  splits: readonly Split[],
  times: number,
  random: () => number,
  store: Store,
): void {
  const { both, onlyA, onlyB, sizeA, sizeB } = h;
  const total = waysIn(splits);
  /** Draws `size` random cards starting at position `from` of the list (a partial shuffle). */
  const draw = (cards: Card[], from: number, size: number): number => {
    let mask = 0;
    for (let x = from; x < from + size; x++) {
      const y = x + Math.floor(random() * (cards.length - x));
      const c = cards[y]!;
      cards[y] = cards[x]!;
      cards[x] = c;
      mask |= 1 << c;
    }
    return mask;
  };
  for (let n = 0; n < times; n++) {
    let r = random() * total;
    let s = splits[0]!;
    for (const x of splits) {
      s = x;
      r -= x.ways;
      if (r < 0) break;
    }
    const handA = draw(onlyA, 0, s.i) | draw(both, 0, sizeA - s.i);
    const handB = draw(onlyB, 0, s.j) | draw(both, sizeA - s.i, sizeB - s.j);
    store(handA, handB);
  }
}

/**
 * Deals the unseen cards `want` times, uniformly among all layouts that respect the known voids. If there are few
 * possible layouts it lists them all instead.
 */
export function dealLayouts(v: View, k: Knowledge, want: number, random: () => number): Layouts {
  const [a, b] = SEATS.filter((s) => s !== v.seat && !(v.open && s === v.declarer));
  const fits = (s: Seat | undefined, c: Card): boolean =>
    s !== undefined && !isVoid(k, s, leadOf(c, k.game) as Lead);
  const hidden: Hidden = {
    both: k.unseen.filter((c) => fits(a, c) && fits(b, c)),
    onlyA: k.unseen.filter((c) => fits(a, c) && !fits(b, c)),
    onlyB: k.unseen.filter((c) => !fits(a, c) && fits(b, c)),
    sizeA: a === undefined ? 0 : k.cardsLeft[a],
    sizeB: b === undefined ? 0 : k.cardsLeft[b],
  };
  const splits = splitsOf(hidden);
  const total = waysIn(splits);
  const complete = total <= Math.min(want, ANY_ORDER);
  const count = total === 0 ? 0 : complete ? total : want;
  const hands: Layouts['hands'] = [new Int32Array(count), new Int32Array(count), new Int32Array(count)];
  const skat = new Int32Array(count);
  hands[v.seat].fill(toMask(v.hand));
  if (v.open && v.declarer !== null) hands[v.declarer].fill(toMask(v.open));
  const known = v.skat ? toMask(v.skat) : 0;
  const unseen = toMask(k.unseen);
  const skatHidden = k.unseen.length > hidden.sizeA + hidden.sizeB;
  let n = 0;
  const store: Store = (handA, handB) => {
    if (a !== undefined) hands[a][n] = handA;
    if (b !== undefined) hands[b][n] = handB;
    skat[n++] = skatHidden ? unseen & ~handA & ~handB : known;
  };
  if (complete) dealAll(hidden, splits, store);
  else dealSome(hidden, splits, count, random, store);
  return { count, hands, skat, weight: new Float64Array(count).fill(1), complete };
}

/** What a seat said in the auction: it went up to `low` and refused `high` (Infinity if it never passed). */
export function bidRange(b: BidState, seat: Seat): { low: number; high: number } {
  let low = 0;
  let high = Number.POSITIVE_INFINITY;
  let called = 0;
  for (const e of b.history) {
    if (e.kind === 'bid') called = e.value;
    if (e.seat !== seat) continue;
    if (e.kind !== 'pass') low = Math.max(low, e.value);
    else {
      // The listener refuses the number on the table, the caller refuses to go one higher.
      const last = b.history[b.history.indexOf(e) - 1];
      const listening = last?.kind === 'bid' && last.seat !== seat;
      high = listening ? called : (nextBid(called) ?? Number.POSITIVE_INFINITY);
    }
  }
  return { low, high };
}

const BASE = [9, 10, 11, 12, 24];

/** Matadors by mask: how long is the run of top trumps held or missing? */
export function runLength(cards: number, game: Game): number {
  const has = (cards >>> 31) & 1;
  let n = 1;
  for (let s = 2; s >= 0; s--, n++) if (((cards >>> (s * 8 + 7)) & 1) !== has) return n;
  if (game === GRAND) return 4;
  for (let r = 6; r >= 0; r--, n++) if (((cards >>> (game * 8 + r)) & 1) !== has) return n;
  return n;
}

/** Value of a plain suit game or Grand (no hand, no Schneider) with these cards. */
export const plainValue = (cards: number, game: Game): number => BASE[game]! * (runLength(cards, game) + 1);

/**
 * How good is a hand of ten for somebody who has to say `value`? Log-odds of the best game that covers it, judged
 * before the skat is seen. -9 if nothing covers it.
 */
export function handStrength(ten: number, value: number, lead: boolean): number {
  let best = -9;
  for (let g = 0; g < 5; g++) {
    if (plainValue(ten, g as Game) < value) continue;
    const x = winLogit(ten, 0, g as Game, lead, 8);
    if (x > best) best = x;
  }
  if (value <= 23) best = Math.max(best, winLogit(ten, 0, NULL, lead, 0) - 0.5);
  return best;
}

const sigmoid = (x: number): number => 1 / (1 + Math.exp(-x));
/**
 * Chance that a player with this strength goes along with a bid. This and the other weights below are fitted so that the
 * cards people really held come out as likely as possible among all layouts, see docs/ai.md.
 */
export const wouldBid = (strengthAtValue: number): number =>
  sigmoid(BID_SLOPE * (strengthAtValue - BID_LIMIT));
const BID_SLOPE = 2.5;
const BID_LIMIT = -1.1;
/**
 * A declarer thinks their game worth playing: chance = sigmoid(slope * (log-odds of winning - limit)). People take a Grand only with a
 * good hand, but may be stuck with a poor suit game after a disappointing skat. Hand games are for strong hands.
 */
const DECLARES = { suit: [1.8, -0.15], grand: [2.4, 1], hand: [3, 1.5], null: [1.5, 0] } as const;

/** How likely would a declarer have put exactly these two cards away? Compares them with the other pairs. */
function discardOdds(ten: number, skat: number, game: Game, lead: boolean): number {
  const trumps = trumpMask(game);
  // Hardly anybody puts a trump away: one time in a hundred at most, spread over some fifty pairs.
  if (skat & trumps) return 0.0002;
  const twelve = ten | skat;
  // The declarer picks what the evaluation likes, with some human noise.
  const taste = 4;
  const chosen = Math.exp(taste * winLogit(ten, skat, game, lead, maskPoints(skat)));
  let sum = 0;
  let pairs = 0;
  for (let x = twelve & ~trumps; x; x &= x - 1) {
    const c = x & -x;
    for (let y = x & (x - 1); y; y &= y - 1) {
      const pair = c | (y & -y);
      sum += Math.exp(taste * winLogit(twelve & ~pair, pair, game, lead, maskPoints(pair)));
      pairs++;
    }
  }
  return pairs ? chosen / sum : 1;
}

const POINTS = Int32Array.from({ length: 32 }, (_, c) => pointsOf(c));
export function maskPoints(cards: number): number {
  let n = 0;
  for (let m = cards; m; m &= m - 1) n += POINTS[31 - Math.clz32(m & -m)]!;
  return n;
}

/** Null: the declarer throws away what is dangerous. Rough: high cards are likely, sevens and eights are not. */
function nullDiscardOdds(skat: number): number {
  let odds = 1;
  for (let m = skat; m; m &= m - 1)
    odds *= [0.02, 0.05, 0.15, 0.4, 0.7, 0.9, 1, 1][nullRank(31 - Math.clz32(m & -m))]!;
  return odds;
}

/** A hint from the play: if `seat` still held one of `cards`, what he did earlier would be odd. */
interface Hint {
  seat: Seat;
  cards: number;
  factor: number;
}

/**
 * Reads the finished tricks for things people do not do:
 *  - give points to the other side while holding a cheaper card that was also allowed;
 *  - let a fat trick go although they play last and could have taken it.
 */
export function playHints(v: View, k: Knowledge): Hint[] {
  if (k.game === NULL || v.declarer === null) return [];
  return v.tricks.flatMap((t) => ([1, 2] as const).flatMap((place) => hintsFrom(v, k, t, place)));
}

/** What the second or third card of a trick gives away about the hand it came from. */
function hintsFrom(v: View, k: Knowledge, t: Trick, place: 1 | 2): Hint[] {
  const { game } = k;
  const seat = ((t.leader + place) % 3) as Seat;
  const card = t.cards[place]!;
  const before = t.cards.slice(0, place);
  const best = winningIndex(before, game);
  const enemies = (s: number): boolean => (s === v.declarer) !== (seat === v.declarer);
  const beats = (c: Card): boolean => winningIndex([before[best]!, c], game) === 1;
  if (seat === v.seat || !enemies((t.leader + best) % 3) || beats(card)) return [];

  // Cards he could have played instead, as far as they are still out.
  const lead = leadOf(t.cards[0]!, game);
  const followed = leadOf(card, game) === lead;
  const instead = k.unseen.filter((c) => !followed || leadOf(c, game) === lead);
  const hints: Hint[] = [];
  const cheaper = instead.filter((c) => pointsOf(c) + 3 <= pointsOf(card));
  if (enemies(t.winner) && cheaper.length)
    hints.push({ seat, cards: toMask(cheaper), factor: followed ? 0.08 : 0.7 });
  const winners = instead.filter(beats);
  if (place === 2 && t.points >= 10 && winners.length)
    hints.push({ seat, cards: toMask(winners), factor: 0.12 });
  return hints;
}

/**
 * What Kontra gives away. Whoever has said it holds the cards for it; whoever could have said it and has played on does not.
 * If one defender was quicker, the other's silence means nothing.
 */
function doubling(v: View): { seat: Seat; said: boolean; spoke: boolean }[] {
  const { rules, contract, declarer, kontra } = v;
  if (rules.kontra === 'off' || declarer === null || !contract || contract.ouvert) return [];
  const spoke = (s: Seat): boolean => refusedAtOnce(v.bidding, s, v.dealer) !== 18;
  if (kontra) return kontra.by === v.seat ? [] : [{ seat: kontra.by, said: true, spoke: spoke(kontra.by) }];
  return SEATS.filter((s) => s !== v.seat && s !== declarer && hasPlayed(v, s))
    .filter((s) => rules.kontra === 'anyone' || spoke(s))
    .map((seat) => ({ seat, said: false, spoke: spoke(seat) }));
}
const hasPlayed = (v: View, seat: Seat): boolean =>
  v.tricks.length > 0 || v.trick.some((_, i) => (v.leader + i) % 3 === seat);

/** Cards that each seat has played so far, those on the table included. */
export function playedCards(v: View): [number, number, number] {
  const played: [number, number, number] = [0, 0, 0];
  for (const { leader, cards } of [...v.tricks, { leader: v.leader, cards: v.trick }])
    cards.forEach((c, i) => {
      played[((leader + i) % 3) as Seat] |= 1 << c;
    });
  return played;
}

/** Multiplies a weight by how well layout `i` explains one thing that has happened. */
type Reason = (weight: number, i: number) => number;

/** Nobody plays alone with a hand that is not worth it, and what lies in the skat are cards people put away. */
function declared(v: View, c: Contract, l: Layouts, seat: Seat, played: number): Reason {
  const { game, hand } = c;
  const lead = seat === forehand(v.dealer);
  const [slope, limit] = DECLARES[hand ? 'hand' : game === NULL ? 'null' : game === GRAND ? 'grand' : 'suit'];
  if (game === NULL)
    return (w, i) => {
      const skat = hand ? 0 : l.skat[i]!;
      const win = winLogit(l.hands[seat][i]! | played, skat, NULL, lead, 0, c.ouvert);
      const x = w * sigmoid(slope * (win - limit));
      return hand ? x : x * nullDiscardOdds(skat);
    };
  return (w, i) => {
    const ten = l.hands[seat][i]! | played;
    const skat = hand ? 0 : l.skat[i]!;
    // They thought the game was worth playing, and worth what they had bid.
    let x = w * sigmoid(slope * (winLogit(ten, skat, game, lead, hand ? 8 : maskPoints(skat)) - limit));
    if (plainValue(ten | skat, game) + (hand ? BASE[game]! : 0) < v.bid) x *= 0.02;
    return !hand && x > 1e-6 ? x * discardOdds(ten, skat, game, lead) : x;
  };
}

/** A defender went along up to a number and refused the next. */
function outbid(v: View, l: Layouts, seat: Seat, played: number): Reason {
  const { low, high } = bidRange(v.bidding, seat);
  const lead = seat === forehand(v.dealer);
  return (w, i) => {
    const ten = l.hands[seat][i]! | played;
    let x = w;
    if (low > 0) x *= wouldBid(handStrength(ten, low, lead));
    if (high < 200) x *= 1.02 - wouldBid(handStrength(ten, high, lead));
    return x;
  };
}

/** Multiplies the weight of every layout by how well it explains the auction, the discard and the play so far. */
export function plausibility(v: View, k: Knowledge, l: Layouts): void {
  const { declarer, contract } = v;
  if (declarer === null || !contract) return;
  const played = playedCards(v);
  const reasons: Reason[] = [
    ...playHints(v, k).map(
      ({ seat, cards, factor }): Reason =>
        (w, i) =>
          l.hands[seat][i]! & cards ? w * factor : w,
    ),
    ...doubling(v).map(
      ({ seat, said, spoke }): Reason =>
        (w, i) => {
          const odds = doubles(l.hands[seat][i]! | played[seat], k.game, spoke);
          return w * (said ? odds : 1 - odds);
        },
    ),
    ...SEATS.filter((s) => s !== v.seat && !(s === declarer && v.open)).map((s) =>
      s === declarer ? declared(v, contract, l, s, played[s]) : outbid(v, l, s, played[s]),
    ),
  ];
  for (let i = 0; i < l.count; i++) l.weight[i] = reasons.reduce((w, reason) => reason(w, i), 1);
}

/**
 * Picks about `n` layouts in proportion to their weights, in random order. A layout that weighs a lot is listed once
 * with a larger share. If all possible layouts are known and few, they are all used with their own weights.
 */
export function drawLayouts(l: Layouts, n: number, random: () => number): { index: number; share: number }[] {
  let total = 0;
  for (let i = 0; i < l.count; i++) total += l.weight[i]!;
  if (!(total > 0)) {
    // Nothing looks plausible. Then somebody is playing oddly and every layout is as good as the next.
    l.weight.fill(1);
    total = l.count;
  }
  const out: { index: number; share: number }[] = [];
  if (l.complete && l.count <= n) {
    for (let i = 0; i < l.count; i++)
      if (l.weight[i]! > 0) out.push({ index: i, share: l.weight[i]! / total });
    return out.sort((x, y) => y.share - x.share);
  }
  const step = total / n;
  let mark = random() * step;
  let sum = 0;
  for (let i = 0; i < l.count; i++) {
    sum += l.weight[i]!;
    let hits = 0;
    while (mark < sum && hits < n) {
      hits++;
      mark += step;
    }
    if (hits) out.push({ index: i, share: hits / n });
  }
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}
