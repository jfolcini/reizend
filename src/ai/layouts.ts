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
  strength,
  toMask,
  trumpMask,
  type View,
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

/**
 * Deals the unseen cards `want` times, uniformly among all layouts that respect the known voids. If there are few
 * possible layouts it lists them all instead.
 */
export function dealLayouts(v: View, k: Knowledge, want: number, random: () => number): Layouts {
  const hidden = SEATS.filter((s) => s !== v.seat && !(v.open && s === v.declarer));
  const a = hidden[0];
  const b = hidden[1];
  const sizeA = a === undefined ? 0 : k.cardsLeft[a];
  const sizeB = b === undefined ? 0 : k.cardsLeft[b];
  const fits = (s: Seat | undefined, c: Card): boolean =>
    s !== undefined && !isVoid(k, s, leadOf(c, k.game) as Lead);
  // Cards by where they may be: in both hands, only in one, or only in the skat. The skat takes anything.
  const groups: Card[][] = [[], [], [], []];
  for (const c of k.unseen) groups[(fits(a, c) ? 0 : 1) + (fits(b, c) ? 0 : 2)]!.push(c);
  const [both, onlyB, onlyA] = groups as [Card[], Card[], Card[]];

  // How many ways are there to give i of `onlyA` to A and j of `onlyB` to B?
  const splits: { i: number; j: number; ways: number }[] = [];
  let total = 0;
  const skatSize = k.unseen.length - sizeA - sizeB;
  for (let i = 0; i <= Math.min(onlyA.length, sizeA); i++)
    for (let j = 0; j <= Math.min(onlyB.length, sizeB); j++) {
      const fromBoth = sizeA - i;
      const ways =
        choose(onlyA.length, i) *
        choose(onlyB.length, j) *
        choose(both.length, fromBoth) *
        choose(both.length - fromBoth, sizeB - j);
      if (ways > 0) splits.push({ i, j, ways });
      total += ways;
    }

  const complete = total <= Math.min(want, ANY_ORDER);
  const count = total === 0 ? 0 : complete ? total : want;
  const hands: [Int32Array, Int32Array, Int32Array] = [
    new Int32Array(count),
    new Int32Array(count),
    new Int32Array(count),
  ];
  const skat = new Int32Array(count);
  const weight = new Float64Array(count).fill(1);
  hands[v.seat].fill(toMask(v.hand));
  if (v.open && v.declarer !== null) hands[v.declarer].fill(toMask(v.open));
  const known = v.skat ? toMask(v.skat) : 0;
  const unseen = toMask(k.unseen);
  const store = (n: number, handA: number, handB: number): void => {
    if (a !== undefined) hands[a][n] = handA;
    if (b !== undefined) hands[b][n] = handB;
    skat[n] = skatSize > 0 ? unseen & ~handA & ~handB : known;
  };

  if (complete) {
    let n = 0;
    const subsets = (cards: readonly Card[], size: number, visit: (mask: number) => void): void => {
      const go = (from: number, left: number, mask: number): void => {
        if (left === 0) visit(mask);
        else for (let x = from; x <= cards.length - left; x++) go(x + 1, left - 1, mask | (1 << cards[x]!));
      };
      go(0, size, 0);
    };
    for (const { i, j } of splits)
      subsets(onlyA, i, (x) =>
        subsets(onlyB, j, (y) =>
          subsets(both, sizeA - i, (p) => {
            const rest = both.filter((c) => !((p >>> c) & 1));
            subsets(rest, sizeB - j, (q) => store(n++, x | p, y | q));
          }),
        ),
      );
  } else {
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
    for (let n = 0; n < count; n++) {
      let r = random() * total;
      let s = splits[0]!;
      for (const x of splits) {
        s = x;
        r -= x.ways;
        if (r < 0) break;
      }
      const handA = draw(onlyA, 0, s.i) | draw(both, 0, sizeA - s.i);
      const handB = draw(onlyB, 0, s.j) | draw(both, sizeA - s.i, sizeB - s.j);
      store(n, handA, handB);
    }
  }
  return { count, hands, skat, weight, complete };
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
  const { game } = k;
  const hints: Hint[] = [];
  if (game === NULL || v.declarer === null) return hints;
  const unseen = toMask(k.unseen);
  for (const t of v.tricks) {
    const lead = leadOf(t.cards[0]!, game);
    let best = t.cards[0]!;
    let bestSeat = t.leader;
    let points = pointsOf(best);
    for (let i = 1; i < 3; i++) {
      const c = t.cards[i]!;
      const seat = ((t.leader + i) % 3) as Seat;
      const followed = leadOf(c, game) === lead;
      const enemyHad = (seat === v.declarer) !== (bestSeat === v.declarer);
      const beaten = (x: Card): boolean =>
        leadOf(x, game) === leadOf(best, game)
          ? strength(x, game) > strength(best, game)
          : leadOf(x, game) === 4;
      const took = beaten(c);
      if (seat !== v.seat) {
        // Cards he could have played instead, as far as they are still out.
        let legal = 0;
        for (let m = unseen; m; m &= m - 1) {
          const x = 31 - Math.clz32(m & -m);
          if (!followed || leadOf(x, game) === lead) legal |= 1 << x;
        }
        if (enemyHad && !took && t.winner !== seat && (t.winner === v.declarer) !== (seat === v.declarer)) {
          let cheaper = 0;
          for (let m = legal; m; m &= m - 1) {
            const x = 31 - Math.clz32(m & -m);
            if (pointsOf(x) + 3 <= pointsOf(c)) cheaper |= 1 << x;
          }
          if (cheaper) hints.push({ seat, cards: cheaper, factor: followed ? 0.08 : 0.7 });
        }
        if (enemyHad && !took && i === 2 && points + pointsOf(c) >= 10) {
          let winners = 0;
          for (let m = legal; m; m &= m - 1) {
            const x = 31 - Math.clz32(m & -m);
            if (beaten(x)) winners |= 1 << x;
          }
          if (winners) hints.push({ seat, cards: winners, factor: 0.12 });
        }
      }
      if (took) {
        best = c;
        bestSeat = seat;
      }
      points += pointsOf(c);
    }
  }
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

/** Multiplies the weight of every layout by how well it explains the auction, the discard and the play so far. */
export function plausibility(v: View, k: Knowledge, l: Layouts): void {
  if (v.declarer === null || !v.contract) return;
  const { game } = k;
  const { contract, declarer, bid } = v;
  const played = playedCards(v);
  const first = forehand(v.dealer);
  const hints = playHints(v, k);
  const seats = SEATS.filter((s) => s !== v.seat);
  const said = seats.map((s) => bidRange(v.bidding, s));
  const words = doubling(v);

  for (let i = 0; i < l.count; i++) {
    let w = 1;
    for (const h of hints) if (l.hands[h.seat][i]! & h.cards) w *= h.factor;
    for (const { seat, said: loud, spoke } of words) {
      const odds = doubles(l.hands[seat][i]! | played[seat]!, game, spoke);
      w *= loud ? odds : 1 - odds;
    }
    for (let q = 0; q < 2; q++) {
      const s = seats[q]!;
      const ten = l.hands[s][i]! | played[s]!;
      const lead = s === first;
      if (s === declarer) {
        if (v.open) continue;
        const skat = l.skat[i]!;
        const [slope, limit] =
          DECLARES[contract.hand ? 'hand' : game === NULL ? 'null' : game === GRAND ? 'grand' : 'suit'];
        if (game === NULL) {
          w *= sigmoid(
            slope * (winLogit(ten, contract.hand ? 0 : skat, NULL, lead, 0, contract.ouvert) - limit),
          );
          if (!contract.hand) w *= nullDiscardOdds(skat);
          continue;
        }
        // They thought the game was worth playing, and worth what they had bid.
        const points = contract.hand ? 8 : maskPoints(skat);
        w *= sigmoid(slope * (winLogit(ten, contract.hand ? 0 : skat, game, lead, points) - limit));
        const value = plainValue(contract.hand ? ten : ten | skat, game) + (contract.hand ? BASE[game]! : 0);
        if (value < bid) w *= 0.02;
        if (!contract.hand && w > 1e-6) w *= discardOdds(ten, skat, game, lead);
      } else {
        const { low, high } = said[q]!;
        if (low > 0) w *= wouldBid(handStrength(ten, low, lead));
        if (high < 200) w *= 1.02 - wouldBid(handStrength(ten, high, lead));
      }
    }
    l.weight[i] = w;
  }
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
