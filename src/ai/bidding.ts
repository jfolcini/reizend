/**
 * Bidding, hand game or skat, and what to put away.
 *
 * Everything rests on one number: the chance to win a game with ten given cards (`winLogit`, fitted on simulated
 * deals, see docs/lab.md). It is cheap enough to try every discard for every possible skat:
 *
 *  - `adviseBid`   for each of the 231 skats, the best game and discard; then the highest bid that still pays on average;
 *  - `adviseSkat`  the same average against playing without looking;
 *  - `adviseDeclare` all discards and games for the twelve cards, the best few checked with the open-card solver.
 *
 * Scores are pub scores: a won game counts its value, a lost one twice its value. So a game pays from 2 in 3 upwards.
 */
import {
  BIDS,
  type BidState,
  type Card,
  contract,
  DECK,
  floorBid,
  forehand,
  fromMask,
  type Game,
  GRAND,
  NULL,
  nullHoles,
  nullValue,
  rng,
  type Seat,
  toMask,
  trumpMask,
  type View,
} from '../engine/index.ts';
import { schneiderChance, winLogit } from './handEval.ts';
import { bidRange, handStrength, maskPoints, runLength, wouldBid } from './layouts.ts';
import { finish, type Patience, pointsNeeded, seedOf } from './play.ts';
import { load, reaches } from './solver.ts';
import type { BidAdvice, DeclareAdvice, GameEstimate, SkatAdvice } from './types.ts';

const BASE = [9, 10, 11, 12, 24];
/** Null played open is listed as a seventh kind of game inside this file. */
const OPEN_NULL = 6;
const KINDS = 7;
const gameOf = (kind: number): Game => (kind === OPEN_NULL ? NULL : (kind as Game));

const sigmoid = (x: number): number => 1 / (1 + Math.exp(-x));
const logit = (p: number): number => Math.log(p / (1 - p));

/** Average score of a game of this value. */
export const expected = (value: number, win: number): number => value * (3 * win - 2);

/**
 * If the other players bid, the missing trumps and aces are not spread evenly any more: every rival who has said a
 * number costs a little. ("Es gibt keine drei Spiele": there are no three games in one deal.)
 */
const RIVAL = 0.25;

/**
 * The best of some fifty discards looks better than it is: every estimate is a little off, and the pair on top owes part of its place
 * to a lucky error. Measured on 4,200 played Grands and 3,570 suit games, each with the discard the evaluator liked best: said 50 %, won 40;
 * said 65, won 54; from 85 % on it was right. Both kinds of game need the same line in log-odds. (For a discard somebody else has chosen the
 * evaluator is right as it is.) Null showed no such error.
 */
const sober = (kind: number, logOdds: number): number => (kind >= NULL ? logOdds : 1.13 * logOdds - 0.44);

/**
 * With open cards the declarer wins less often than at the table, because the defenders find everything: 68 against 76 % in suit games, 81
 * against 90 % in Grand, 43 against 59 % in Null (docs/lab.md). The differences in log-odds:
 */
const atTheTable = (kind: number): number =>
  kind === OPEN_NULL ? 0 : kind === NULL ? 0.65 : kind === GRAND ? 0.75 : 0.4;

/** Value with these twelve cards, without Schneider. */
const worth = (kind: number, twelve: number, hand: boolean): number =>
  kind >= NULL
    ? nullValue(hand, kind === OPEN_NULL)
    : BASE[kind]! * (runLength(twelve, kind as Game) + (hand ? 2 : 1));

/** The smallest value of this game that covers a bid it does not reach. That is what a lost overbid game costs. */
const overbidValue = (kind: number, bid: number): number =>
  kind >= NULL ? bid : Math.ceil(bid / BASE[kind]!) * BASE[kind]!;

/** Log-odds of winning one kind of game after putting the best pair away. */
function bestDiscard(twelve: number, kind: number, lead: boolean): number {
  const game = gameOf(kind);
  // Trumps are never put away, unless there is hardly anything else.
  let pool = twelve & ~trumpMask(game);
  if ((pool & (pool - 1)) === 0) pool = twelve;
  let best = -99;
  for (let x = pool; x; x &= x - 1) {
    const c = x & -x;
    for (let y = x & (x - 1); y; y &= y - 1) {
      const pair = c | (y & -y);
      const v = winLogit(twelve & ~pair, pair, game, lead, maskPoints(pair), kind === OPEN_NULL);
      if (v > best) best = v;
    }
  }
  return best;
}

const isLead = (v: View): boolean => v.seat === forehand(v.dealer);

/** How many of the others have said or held a number? */
const rivals = (b: BidState, me: Seat): number =>
  ([0, 1, 2] as Seat[]).filter((s) => s !== me && bidRange(b, s).low > 0).length;

/** Outlook of every kind of game for every possible skat. */
interface Outlook {
  skats: number[];
  /** [skat index * KINDS + kind] */
  value: Float64Array;
  win: Float64Array;
}

function outlook(hand: number, lead: boolean, penalty: number): Outlook {
  const unseen = DECK.filter((c) => !((hand >>> c) & 1));
  const skats: number[] = [];
  for (let i = 0; i < unseen.length; i++)
    for (let j = i + 1; j < unseen.length; j++) skats.push((1 << unseen[i]!) | (1 << unseen[j]!));
  const value = new Float64Array(skats.length * KINDS);
  const win = new Float64Array(skats.length * KINDS);
  skats.forEach((skat, i) => {
    const twelve = hand | skat;
    for (let kind = 0; kind < KINDS; kind++) {
      value[i * KINDS + kind] = worth(kind, twelve, false);
      win[i * KINDS + kind] = sigmoid(sober(kind, bestDiscard(twelve, kind, lead)) - penalty);
    }
  });
  return { skats, value, win };
}

/** Average score if this bid has to be covered: with each skat the best game that covers it. `kind` restricts to one game. */
function averageScore(o: Outlook, bid: number, kind = -1): number {
  let sum = 0;
  for (let i = 0; i < o.skats.length; i++) {
    let best = -1e9;
    for (let k = 0; k < KINDS; k++) {
      if (kind >= 0 && k !== kind) continue;
      const value = o.value[i * KINDS + k]!;
      const win = o.win[i * KINDS + k]!;
      let e: number;
      if (value >= bid) e = expected(value, win);
      else if (k >= NULL) continue;
      else {
        // Overbid. Only Schneider can save it, and only if one step is missing.
        const cost = overbidValue(k, bid);
        e = expected(cost, cost - value <= BASE[k]! ? schneiderChance(win) : 0);
      }
      if (e > best) best = e;
    }
    sum += Math.max(best, -2 * Math.max(bid, 18));
  }
  return sum / o.skats.length;
}

/** Highest bid whose average score is not below what passing brings (nothing, in pub scoring). */
function highestBid(o: Outlook, kind = -1): number {
  let limit = 0;
  for (const bid of BIDS) {
    if (bid > 120 || averageScore(o, bid, kind) <= 0) break;
    limit = bid;
  }
  return limit;
}

/** Chance from which it is worth bidding for a hand game. */
const SAFE_HAND = 0.7;
/**
 * What an open Null with a hole in it has to be better than a hidden one, in points on the sheet. In the lab open Nulls were said to win
 * 86 % and won 79 ± 8 (29 games), and six wins in a hundred more or less are eight points.
 */
const OPEN_MARGIN = 8;

export function adviseBid(v: View): BidAdvice {
  const hand = toMask(v.hand);
  const o = outlook(hand, isLead(v), RIVAL * rivals(v.bidding, v.seat));
  const n = o.skats.length;
  const games: BidAdvice['games'] = [];
  for (let kind = 0; kind < KINDS; kind++) {
    let win = 0;
    for (let i = 0; i < n; i++) win += o.win[i * KINDS + kind]! / n;
    games.push({
      game: gameOf(kind),
      win,
      value: worth(kind, hand, false),
      limit: highestBid(o, kind),
    });
  }
  // Null and open Null are one entry, and the hidden one is it unless open cards are clearly better on average.
  const { win, value, limit } = games.pop()!;
  const closed = games[NULL]!;
  if (expected(value, win) >= expected(closed.value, closed.win) + OPEN_MARGIN)
    games[NULL] = { ...closed, win, value, limit };
  else if (limit > closed.limit) closed.open = { win, value, limit };
  games.sort(
    (a, b) => b.limit - a.limit || expected(b.value, b.win) - expected(a.value, a.win) || b.win - a.win,
  );
  const byHand = handPlan(v, o, RIVAL * rivals(v.bidding, v.seat));
  const further = byHand ? floorBid(byHand.value) : 0;
  return { limit: Math.max(highestBid(o), further), games, ...(byHand ? { hand: byHand } : {}) };
}

/**
 * Playing by hand adds one step to the value. At least half of that step has to be left after counting the greater risk. Played both
 * ways, Grands with that much advantage brought 19 ± 3 points more without the skat (66 deals); smaller advantages brought
 * nothing (-11 ± 14, 64 deals).
 */
const ratherByHand = (hand: GameEstimate, pickupExpected: number): boolean =>
  hand.expected >= pickupExpected + (BASE[hand.contract.game] ?? 12) / 2;

/**
 * A hand is played without the skat because the estimate likes it so much, and part of that is luck, just as with discards: 160 such games,
 * played out by club players, were said to win 80 % and won 71 ± 4. The same line in log-odds makes 76 of the 80.
 */
const asPlayed = ({ contract: c, win }: GameEstimate): number => sigmoid(sober(c.game, logit(win)));

/**
 * The first number at which leaving the skat alone is the better plan, for hands that can afford it. The higher the bid, the less the skat can
 * do about it.
 */
function handPlan(v: View, o: Outlook, penalty: number): BidAdvice['hand'] {
  let hand = handGame({ ...v, bid: 18 }, penalty);
  for (const bid of BIDS) {
    if (hand && hand.value < bid) hand = handGame({ ...v, bid }, penalty);
    if (!hand || hand.value < bid) return undefined;
    const win = asPlayed(hand);
    if (win >= SAFE_HAND && ratherByHand(hand, averageScore(o, bid)))
      return { game: hand.contract.game, win, value: hand.value, from: bid };
  }
  return undefined;
}

/** Best game without looking at the skat. The two cards still count for the declarer in the end. */
function handGame(v: View, penalty: number): GameEstimate | null {
  const hand = toMask(v.hand);
  const lead = isLead(v);
  const unseen = DECK.filter((c) => !((hand >>> c) & 1));
  let best: GameEstimate | null = null;
  for (let kind = 0; kind < KINDS; kind++) {
    const game = gameOf(kind);
    let sum = 0;
    let win = 0;
    let n = 0;
    for (let i = 0; i < unseen.length; i++)
      for (let j = i + 1; j < unseen.length; j++, n++) {
        const skat = (1 << unseen[i]!) | (1 << unseen[j]!);
        const value = worth(kind, hand | skat, true);
        const p = sigmoid(winLogit(hand, skat, game, lead, maskPoints(skat), kind === OPEN_NULL) - penalty);
        const real =
          value >= v.bid ? p : kind < NULL && value + BASE[kind]! >= v.bid ? schneiderChance(p) : 0;
        win += real;
        sum += expected(Math.max(value, value >= v.bid ? 0 : overbidValue(kind, v.bid)), real);
      }
    const c = contract(game, { hand: true, ouvert: kind === OPEN_NULL });
    const value = worth(kind, hand, true);
    if (kind >= NULL && value < v.bid) continue;
    if (!best || sum / n > best.expected)
      best = { contract: c, discard: null, value, win: win / n, expected: sum / n };
  }
  return best;
}

export function adviseSkat(v: View): SkatAdvice {
  const penalty = RIVAL * rivals(v.bidding, v.seat);
  const o = outlook(toMask(v.hand), isLead(v), penalty);
  const pickupExpected = averageScore(o, Math.max(18, v.bid));
  const hand = handGame(v, penalty);
  const pickup = !hand || !ratherByHand(hand, pickupExpected);
  return { pickup, hand: hand && { ...hand, win: asPlayed(hand) }, pickupExpected };
}

export interface DeclareSettings {
  /** Declarations to check with the solver, layouts per check, and the time limit in milliseconds. */
  finalists: number;
  layouts: number;
  budget: number;
}

/** How much the fitted estimate counts against the sampled layouts, in layouts. */
const ESTIMATE_WEIGHT = 25;

/** Tries all discards and games for the twelve cards in hand; pauses while checking the best ones with the solver. */
export function* declareSteps(
  v: View,
  settings: DeclareSettings,
  random = rng(seedOf(v)),
  patience?: Patience,
): Generator<void, DeclareAdvice> {
  const twelve = toMask(v.hand);
  const lead = isLead(v);
  const penalty = RIVAL * rivals(v.bidding, v.seat);
  interface Option {
    kind: number;
    pair: number;
    value: number;
    covers: boolean;
    win: number;
    score: number;
  }
  const all: Option[] = [];
  for (let kind = 0; kind < KINDS; kind++) {
    const game = gameOf(kind);
    const value = worth(kind, twelve, false);
    const covers = value >= v.bid;
    if (kind >= NULL && !covers) continue;
    for (let i = 0; i < 12; i++)
      for (let j = i + 1; j < 12; j++) {
        const pair = (1 << v.hand[i]!) | (1 << v.hand[j]!);
        const raw = winLogit(twelve & ~pair, pair, game, lead, maskPoints(pair), kind === OPEN_NULL);
        const p = sigmoid(sober(kind, raw) - penalty);
        const cost = covers ? value : overbidValue(kind, v.bid);
        const win = covers ? p : cost - value <= BASE[kind]! ? schneiderChance(p) : 0;
        all.push({ kind, pair, value, covers, win, score: expected(cost, win) });
      }
  }
  all.sort((a, b) => b.score - a.score);
  // The best few overall, but never more than three discards for the same game, so that games are compared too.
  const finalists: Option[] = [];
  const perGame = new Array<number>(KINDS).fill(0);
  for (const o of all) {
    if (perGame[o.kind]! >= 3) continue;
    perGame[o.kind]!++;
    finalists.push(o);
    if (finalists.length >= settings.finalists) break;
  }
  yield* check(v, twelve, finalists, settings, random, patience);

  const chosen = new Set(finalists);
  const rest = all.filter((o) => !chosen.has(o)).slice(0, 6);
  const options = [...finalists, ...rest].map((o): GameEstimate => {
    const [a, b] = fromMask(o.pair) as [Card, Card];
    return {
      contract: contract(gameOf(o.kind), { ouvert: o.kind === OPEN_NULL }),
      discard: [a, b],
      value: o.value,
      win: o.win,
      expected: o.score,
    };
  });
  options.sort((a, b) => b.expected - a.expected);
  return { options: hiddenFirst(twelve, options) };
}

/**
 * An open Null with a hole in it comes first only if it is clearly better than the best hidden one. The hidden one then takes the first place
 * although it is worth a little less on average; everything else stays in order.
 */
function hiddenFirst(twelve: number, options: GameEstimate[]): GameEstimate[] {
  const [top] = options;
  if (top?.contract.game !== NULL || !top.contract.ouvert) return options;
  const put = top.discard ?? [];
  const hidden = options.find((o) => o.contract.game === NULL && !o.contract.ouvert);
  const watertight = !nullHoles(fromMask(twelve & ~toMask(put)), put).length;
  if (!hidden || watertight || top.expected >= hidden.expected + OPEN_MARGIN) return options;
  return [hidden, ...options.filter((o) => o !== hidden)];
}

export const adviseDeclare = (v: View, settings: DeclareSettings, random?: () => number): DeclareAdvice =>
  finish(declareSteps(v, settings, random));

/** Plays the finalists against the same sampled layouts with open cards and blends the result with the estimate. */
function* check(
  v: View,
  twelve: number,
  finalists: { kind: number; pair: number; value: number; covers: boolean; win: number; score: number }[],
  settings: DeclareSettings,
  random: () => number,
  patience?: Patience,
): Generator<void, void> {
  if (settings.layouts === 0) return;
  const unseen = DECK.filter((c) => !((twelve >>> c) & 1));
  const others = ([1, 2] as const).map((d) => ((v.seat + d) % 3) as Seat);
  const said = others.map((s) => bidRange(v.bidding, s));
  const first = forehand(v.dealer);
  const wins = finalists.map(() => 0);
  const end = performance.now() + settings.budget;
  let weight = 0;
  for (let n = 0; n < settings.layouts; n++) {
    if (n >= 4 && (patience?.hurry || performance.now() > end)) break;
    yield;
    // Two layouts, keep the one that fits the auction better: cheap, and good enough here.
    let a = 0;
    let b = 0;
    let w = -1;
    for (let t = 0; t < 4; t++) {
      let mask = 0;
      for (let x = 0; x < 10; x++) {
        const y = x + Math.floor(random() * (unseen.length - x));
        [unseen[x], unseen[y]] = [unseen[y]!, unseen[x]!];
        mask |= 1 << unseen[x]!;
      }
      const other = ~(twelve | mask);
      const u =
        auctionFit(mask, others[0]!, said[0]!, first) * auctionFit(other, others[1]!, said[1]!, first);
      if (w < 0 || random() * (w + u) < u) {
        a = mask;
        b = other;
      }
      w = Math.max(w, 0) + u;
    }
    weight++;
    finalists.forEach((o, i) => {
      const hands: [number, number, number] = [0, 0, 0];
      hands[v.seat] = twelve & ~o.pair;
      hands[others[0]!] = a;
      hands[others[1]!] = b;
      const game = gameOf(o.kind);
      load({ game, declarer: v.seat, hands, leader: first, trick: [], points: maskPoints(o.pair) });
      const need = game === NULL ? 1 : pointsNeeded(contract(game), v.bid, twelve);
      const made = game === NULL ? !reaches(1) : need <= 120 && reaches(need);
      if (made) wins[i]!++;
    });
  }
  finalists.forEach((o, i) => {
    const made = sigmoid(logit((wins[i]! + 0.5) / (weight + 1)) + atTheTable(o.kind));
    o.win = (ESTIMATE_WEIGHT * o.win + weight * made) / (ESTIMATE_WEIGHT + weight);
    o.score = expected(o.covers ? o.value : overbidValue(o.kind, v.bid), o.win);
  });
}

/** How well does a hand fit what its owner said in the auction? */
function auctionFit(ten: number, seat: Seat, said: { low: number; high: number }, first: Seat): number {
  let w = 1;
  if (said.low > 0) w *= wouldBid(handStrength(ten, said.low, seat === first));
  if (said.high < 200) w *= 1.02 - wouldBid(handStrength(ten, said.high, seat === first));
  return w;
}
