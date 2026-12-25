/**
 * Ramsch by sampling. Deal out the hidden cards in many ways that fit what has been seen, try every card in every layout,
 * let the fast player finish the deal for everybody, and take the card with the best average result.
 *
 * What counts is the own score minus the average of the two others: when a pub evening is settled, everybody pays or
 * gets the differences, so a deal in which somebody else pays 60 is worth more than one in which somebody pays 45.
 */
import {
  type Card,
  forehand,
  isJack,
  type Knowledge,
  knowledge,
  nextSeat,
  type Pair,
  RAMSCH,
  rng,
  type Seat,
  seatTally,
  toMask,
  type View,
  winningIndex,
} from '../engine/index.ts';
import { dealLayouts, drawLayouts, handStrength, type Layouts, maskPoints, wouldBid } from './layouts.ts';
import { finish, type Patience, seedOf } from './play.ts';
import { favorite, liking, playOut } from './ramschPolicy.ts';
import * as T from './ramschTable.ts';
import type { PlayAdvice, PlayOption, PushAdvice } from './types.ts';

export interface RamschSettings {
  /** Layouts to play out at most. */
  layouts: number;
  /** Stop after about this many milliseconds, but not before `atLeast` layouts. */
  budget: number;
  atLeast: number;
  /** Random deals from which the plausible layouts are drawn. */
  deals: number;
}

export const RAMSCH_MASTER: RamschSettings = { layouts: 600, budget: 900, atLeast: 20, deals: 4000 };
export const RAMSCH_CLUB: RamschSettings = { layouts: 12, budget: 300, atLeast: 6, deals: 200 };

const SEATS: readonly Seat[] = [0, 1, 2];

/** Everybody has passed, so hands that would have bid are unlikely. After a push nobody holds the hand they judged. */
function passedWeights(v: View, l: Layouts): void {
  if (v.rules.ramsch === 'push') return;
  const played = playedBy(v);
  const first = forehand(v.dealer);
  for (const s of SEATS) {
    if (s === v.seat) continue;
    for (let i = 0; i < l.count; i++)
      l.weight[i]! *= 1.02 - wouldBid(handStrength(l.hands[s][i]! | played[s], 18, s === first));
  }
}

/** Share of cards that nobody can explain. Keeps one odd card from ruling out what is true. */
const ODD = 0.1;
/** exp(-x / 25) for whole x: `liking` counts 25 to a factor of e. */
const FADE = Float64Array.from({ length: 1200 }, (_, x) => Math.exp(-x / 25));

/**
 * Reads the cards played so far. Would somebody with these cards have played them? The fast player knows what people like to
 * play from a given hand, so each layout is played again from the first card, and every choice of the two others counts with
 * the chance that they would have made it. Without this the player is far too hopeful: 74 % said, 66 % true.
 */
function readPlay(v: View, l: Layouts): void {
  const cards = [...v.tricks.flatMap((t) => t.cards), ...v.trick];
  if (cards.length === 0) return;
  const played = playedBy(v);
  for (let i = 0; i < l.count; i++) {
    for (const s of SEATS) {
      T.hands[s] = l.hands[s][i]! | played[s];
      T.points[s] = 0;
      T.tricks[s] = 0;
    }
    T.at.fill(0);
    T.at[T.LEADER] = forehand(v.dealer);
    T.at[T.LEFT] = T.hands[0]! | T.hands[1]! | T.hands[2]! | l.skat[i]!;
    let odds = 1;
    for (const c of cards) {
      const moves = T.legal();
      if (T.toMove() !== v.seat && (moves & (moves - 1)) !== 0) {
        const top = liking[favorite(moves)]!;
        let sum = 0;
        for (let m = moves; m; m &= m - 1) sum += FADE[top - liking[T.lowest(m)]!]!;
        odds *= ((1 - ODD) * FADE[top - liking[c]!]!) / sum + ODD / T.count(moves);
      }
      T.put(c);
    }
    l.weight[i]! *= odds;
  }
}

/** The cards each seat has played so far. */
function playedBy(v: View): [number, number, number] {
  const played: [number, number, number] = [0, 0, 0];
  const see = (leader: Seat, cards: readonly Card[]): void =>
    cards.forEach((c, i) => {
      played[((leader + i) % 3) as Seat] |= 1 << c;
    });
  for (const t of v.tricks) see(t.leader, t.cards);
  see(v.leader, v.trick);
  return played;
}

/** Running averages for the choices under comparison, by index. */
class Averages {
  readonly value: Float64Array;
  readonly own: Float64Array;
  readonly pays: Float64Array;
  readonly points: Float64Array;
  share = 0;

  constructor(size: number) {
    this.value = new Float64Array(size);
    this.own = new Float64Array(size);
    this.pays = new Float64Array(size);
    this.points = new Float64Array(size);
  }

  /** Books a finished deal, which must still lie on the table of ramschTable.ts. */
  add(i: number, sheet: number, seat: Seat, share: number): void {
    const own = T.scoreOf(sheet, seat);
    // `relative` is twice the difference to the average of the others.
    this.value[i]! += (share * T.relative(sheet, seat)) / 2;
    this.own[i]! += share * own;
    if (own < 0) this.pays[i]! += share;
    this.points[i]! += share * T.points[seat]!;
  }
}

/** Thinks about one card. Call `step` until it returns false or patience runs out, then read `advice`. */
export class RamschThinker {
  private readonly v: View;
  private readonly settings: RamschSettings;
  private readonly k: Knowledge;
  private readonly layouts: Layouts;
  private readonly queue: { index: number; share: number }[];
  private readonly sum = new Averages(32);
  private moves = 0;
  private done = 0;

  constructor(v: View, settings: RamschSettings, random: () => number = rng(seedOf(v))) {
    this.v = v;
    this.settings = settings;
    this.k = knowledge(v);
    this.layouts = dealLayouts(v, this.k, settings.deals, random);
    passedWeights(v, this.layouts);
    readPlay(v, this.layouts);
    this.queue = drawLayouts(this.layouts, settings.layouts, random);
  }

  /** Puts a layout on the table. */
  private lay(index: number): void {
    const { v, layouts: l } = this;
    const tally = seatTally(v.tricks);
    for (const s of SEATS) {
      T.hands[s] = l.hands[s][index]!;
      T.points[s] = tally.points[s];
      T.tricks[s] = tally.tricks[s];
    }
    const skat = l.skat[index]!;
    T.at[T.LEADER] = v.leader;
    T.at[T.PLACE] = v.trick.length;
    T.at[T.FIRST] = v.trick[0] ?? 0;
    T.at[T.SECOND] = v.trick[1] ?? 0;
    T.at[T.LEFT] = T.hands[0]! | T.hands[1]! | T.hands[2]! | skat;
    T.at[T.SKAT] = maskPoints(skat);
  }

  step(): boolean {
    const next = this.queue[this.done];
    if (!next) return false;
    this.done++;
    this.sum.share += next.share;
    this.lay(next.index);
    this.moves = T.distinct(T.legal());
    for (let m = this.moves; m; m &= m - 1) {
      const c = T.lowest(m);
      T.save();
      T.put(c);
      this.sum.add(c, playOut(), this.v.seat, next.share);
      T.restore();
    }
    return this.done < this.queue.length;
  }

  *run(patience?: Patience): Generator<void, PlayAdvice> {
    const { budget, atLeast } = this.settings;
    const start = performance.now();
    while (this.step()) {
      yield;
      if (this.done >= atLeast && (patience?.hurry || performance.now() - start >= budget)) break;
    }
    return this.advice();
  }

  advice(): PlayAdvice {
    const { sum, moves } = this;
    const total = sum.share || 1;
    const factor = 2 ** this.v.shoved.length;
    this.lay(this.queue[0]!.index);
    const options: PlayOption[] = [];
    for (let m = T.legal(); m; m &= m - 1) {
      const card = T.lowest(m);
      // Equal cards were tried only once. The numbers of the lowest hold for all of them.
      let i = card;
      while (!((moves >>> i) & 1)) i--;
      options.push({
        card,
        win: 1 - sum.pays[i]! / total,
        points: sum.points[i]! / total,
        expected: (factor * sum.own[i]!) / total,
        score: sum.value[i]! / total,
      });
    }
    options.sort((a, b) => b.score - a.score);
    return { options, samples: this.done };
  }
}

export function ramschSteps(
  v: View,
  settings: RamschSettings,
  random?: () => number,
  patience?: Patience,
): Generator<void, PlayAdvice> {
  return new RamschThinker(v, settings, random).run(patience);
}
export const adviseRamsch = (v: View, settings: RamschSettings, random?: () => number): PlayAdvice =>
  finish(ramschSteps(v, settings, random));

/** A card a club player might play instead: the second or third choice if it costs little, and nothing silly. */
export function ramschSlip(v: View, advice: PlayAdvice): Card {
  const [best, ...others] = advice.options;
  if (!best) throw new Error('There is no card to play.');
  for (const o of others.slice(0, 2)) {
    if (best.score - o.score > 5) continue;
    const free = v.trick.length > 0 && winningIndex([...v.trick, o.card], RAMSCH) !== v.trick.length;
    // Whoever can throw something away does not throw a small card and keep the ace.
    if (free && isDud(o.card) && !isDud(best.card)) continue;
    return o.card;
  }
  return best.card;
}
const isDud = (c: Card): boolean => T.POINTS[c] === 0;

// ---------------------------------------------------------------------------------------------------------------
// The push

/** The two cards somebody hands on without much thought: those most likely to take a trick, and expensive. */
export function quickPush(twelve: number): number {
  let first = -1;
  let second = -1;
  let a = -1;
  let b = -1;
  for (let m = twelve; m; m &= m - 1) {
    const c = T.lowest(m);
    if ((c & 7) === 7) continue;
    const lane = T.LANE[c]!;
    const covered = T.count(T.below(lane, c) & twelve);
    const v = 20 + (c & 7) + T.POINTS[c]! / 2 - 2.5 * covered + (T.count(lane & twelve) <= 2 ? 2 : 0);
    if (v > a) {
      b = a;
      second = first;
      a = v;
      first = c;
    } else if (v > b) {
      b = v;
      second = c;
    }
  }
  return (1 << first) | (1 << second);
}

interface Exchange {
  hands: Int32Array;
  skat: number;
}

/** The players after `seat` exchange cards with the skat in turn. */
function passOn(e: Exchange, seat: Seat, dealer: Seat): void {
  for (let s = seat; s !== dealer; ) {
    s = nextSeat(s);
    const twelve = e.hands[s]! | e.skat;
    e.skat = quickPush(twelve);
    e.hands[s] = twelve & ~e.skat;
  }
}

/** Plays the deal out from the first card and books the result. */
function deal(e: Exchange, v: View, sum: Averages, i: number, share: number): void {
  for (const s of SEATS) {
    T.hands[s] = e.hands[s]!;
    T.points[s] = 0;
    T.tricks[s] = 0;
  }
  T.at.fill(0);
  T.at[T.LEADER] = forehand(v.dealer);
  T.at[T.LEFT] = e.hands[0]! | e.hands[1]! | e.hands[2]! | e.skat;
  T.at[T.SKAT] = maskPoints(e.skat);
  sum.add(i, playOut(), v.seat, share);
}

/** What to do with the skat. Before looking: look or shove. Afterwards: every pair that may be handed on, best first. */
export function* pushSteps(
  v: View,
  settings: RamschSettings,
  random: () => number = rng(seedOf(v)),
  patience?: Patience,
): Generator<void, PushAdvice> {
  const mine = toMask(v.hand);
  const looked = v.hand.length > 10;
  const plain = v.hand.filter((c) => !isJack(c));
  const pairs: Pair[] = looked ? plain.flatMap((a, i) => plain.slice(i + 1).map((b): Pair => [a, b])) : [];
  const next = nextSeat(v.seat);
  const last = nextSeat(next);
  const unseen = Array.from({ length: 32 }, (_, c) => c).filter((c) => !((mine >>> c) & 1));
  const sum = new Averages(Math.max(2, pairs.length));
  const e: Exchange = { hands: new Int32Array(3), skat: 0 };
  const start = performance.now();
  for (let n = 0; n < settings.layouts; n++) {
    if (n >= settings.atLeast && (patience?.hurry || performance.now() - start >= settings.budget)) break;
    for (let x = unseen.length - 1; x > 0; x--) {
      const y = Math.floor(random() * (x + 1));
      [unseen[x], unseen[y]] = [unseen[y]!, unseen[x]!];
    }
    const a = toMask(unseen.slice(0, 10));
    const b = toMask(unseen.slice(10, 20));
    const skat = toMask(unseen.slice(20));
    const lay = (hand: number, away: number): void => {
      e.hands[v.seat] = hand;
      e.hands[next] = a;
      e.hands[last] = b;
      e.skat = away;
      passOn(e, v.seat, v.dealer);
    };
    if (looked)
      pairs.forEach((pair, i) => {
        const away = toMask(pair);
        lay(mine & ~away, away);
        deal(e, v, sum, i, 1);
      });
    else {
      const away = quickPush(mine | skat);
      lay((mine | skat) & ~away, away);
      deal(e, v, sum, 0, 1);
      lay(mine, skat);
      // Whoever does not look doubles the deal.
      deal(e, v, sum, 1, 2);
    }
    sum.share++;
    yield;
  }
  const total = sum.share || 1;
  if (!looked) return { look: sum.value[0]! >= sum.value[1]!, options: [] };
  const factor = 2 ** v.shoved.length;
  const order = pairs.map((_, i) => i).sort((x, y) => sum.value[y]! - sum.value[x]!);
  return {
    look: true,
    options: order.map((i) => ({
      cards: pairs[i]!,
      win: 1 - sum.pays[i]! / total,
      expected: (factor * sum.own[i]!) / total,
    })),
  };
}
export const advisePush = (v: View, settings: RamschSettings, random?: () => number): PushAdvice =>
  finish(pushSteps(v, settings, random));
