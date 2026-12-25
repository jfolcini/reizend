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
  type Knowledge,
  knowledge,
  RAMSCH,
  rng,
  type Seat,
  seatTally,
  type View,
  winningIndex,
} from '../engine/index.ts';
import {
  dealLayouts,
  drawLayouts,
  handStrength,
  type Layouts,
  maskPoints,
  playedCards,
  wouldBid,
} from './layouts.ts';
import { finish, type Patience, seedOf } from './play.ts';
import { favorite, liking, playOut } from './ramschPolicy.ts';
import { RamschSum } from './ramschSum.ts';
import * as T from './ramschTable.ts';
import type { PlayAdvice, PlayOption } from './types.ts';

export interface RamschSettings {
  /** Layouts to play out at most. */
  layouts: number;
  /** Stop after about this many milliseconds, but not before `atLeast` layouts. */
  budget: number;
  atLeast: number;
}

export const RAMSCH_MASTER: RamschSettings = { layouts: 1500, budget: 900, atLeast: 20 };
export const RAMSCH_CLUB: RamschSettings = { layouts: 12, budget: 300, atLeast: 6 };

/** Hidden cards are dealt in blocks of this many, and one in five is played out: the most plausible ones. */
const BLOCK = 300;
const DRAWN = 60;
/** With so few cards in hand there are at most 560 ways to deal the rest. They are all looked at, and searched to the end. */
const FEW = 3;
const ALL = 600;

const SEATS: readonly Seat[] = [0, 1, 2];

/** Everybody has passed, so hands that would have bid are unlikely. After a push nobody holds the hand they judged. */
function passedWeights(v: View, l: Layouts): void {
  if (v.rules.ramsch === 'push') return;
  const played = playedCards(v);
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
  const played = playedCards(v);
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

/**
 * Even so the player stays a little too hopeful, the more so the later in the deal: he reads the others as average people, and they are
 * not. A shift in log-odds makes the forecast honest (measured on 12,000 cards of self-play, cross-validated; docs/ai.md). Whoever
 * pays more often than they think also ends up with more points, in the same measure.
 */
function sober(win: number, layouts: number, tricks: number): number {
  const q = (win * layouts + 0.5) / (layouts + 1);
  return 1 / (1 + ((1 - q) / q) * Math.exp(0.12 + 0.064 * tricks));
}
/** Own points at the end, and points on the sheet, per unit of win chance that has to be taken back. */
const MORE_POINTS = 36;
const LESS_ON_SHEET = 88;
/** What it is worth to get away for certain, in points. The others may always play better than expected. */
const CERTAINTY = 3;

/** Thinks about one card. Call `step` until it returns false or patience runs out, then read `advice`. */
class RamschThinker {
  private readonly v: View;
  private readonly settings: RamschSettings;
  private readonly k: Knowledge;
  private readonly random: () => number;
  private readonly sum = new RamschSum(32);
  private readonly few: boolean;
  private layouts: Layouts;
  private queue: { index: number; share: number }[] = [];
  /** Total weight of the present block: how plausible its layouts are, all in all. */
  private weight = 0;
  private next = 0;
  private moves = 0;
  private done = 0;

  constructor(v: View, settings: RamschSettings, random: () => number = rng(seedOf(v))) {
    this.v = v;
    this.settings = settings;
    this.k = knowledge(v);
    this.random = random;
    this.few = v.hand.length <= FEW;
    this.layouts = this.deal();
  }

  /** Deals out another block of hidden cards and draws the layouts to play. */
  private deal(): Layouts {
    const { v, k, random, settings } = this;
    const l = dealLayouts(v, k, this.few ? ALL : BLOCK, random);
    passedWeights(v, l);
    readPlay(v, l);
    this.weight = l.weight.reduce((a, b) => a + b, 0) / l.count;
    this.queue = drawLayouts(l, Math.min(settings.layouts, l.complete ? l.count : DRAWN), random);
    this.next = 0;
    return l;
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

  /** Plays one more layout out with every card. Returns false when there is nothing left to do. */
  step(): boolean {
    if (this.next >= this.queue.length) {
      if (this.layouts.complete || this.done >= this.settings.layouts) return false;
      this.layouts = this.deal();
    }
    const { sum } = this;
    const { seat } = this.v;
    const { index, share } = this.queue[this.next++]!;
    const weight = share * this.weight;
    this.done++;
    sum.share += weight;
    this.lay(index);
    this.moves = T.distinct(T.legal());
    for (let m = this.moves; m; m &= m - 1) {
      const c = T.lowest(m);
      T.save();
      T.put(c);
      if (this.few) {
        if (T.getsAway(seat, false)) sum.safe[c]! += weight;
        else if (!T.getsAway(seat, true)) sum.lost[c]! += weight;
      }
      sum.add(c, playOut(), seat, weight);
      T.restore();
    }
    return this.done < this.settings.layouts;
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

  /**
   * Chance that somebody else pays: the part that no play can change, and a forecast for the part that depends on people. Before the last
   * few cards, or if there was no time to look at every layout, all of it is a forecast.
   */
  private forecast(i: number, count: number): number {
    const { sum, done, queue, layouts, v } = this;
    const tricks = v.tricks.length;
    const everything =
      this.few && layouts.complete && queue.length === layouts.count && done === queue.length;
    if (!everything) return sober(count, done, tricks);
    const safe = sum.safe[i]! / sum.share;
    const open = 1 - safe - sum.lost[i]! / sum.share;
    // Rounding errors are far smaller than the least likely layout.
    if (open < 1e-9) return safe;
    return safe + open * sober(Math.max(0, (count - safe) / open), done, tricks);
  }

  advice(): PlayAdvice {
    const { sum, moves, v } = this;
    const total = sum.share || 1;
    const factor = 2 ** v.shoved.length;
    this.lay(this.queue[0]!.index);
    const options: PlayOption[] = [];
    for (let m = T.legal(); m; m &= m - 1) {
      const card = T.lowest(m);
      // Equal cards were tried only once. The numbers of the lowest hold for all of them.
      const i = T.standIn(moves, card);
      const count = 1 - sum.pays[i]! / total;
      const win = this.forecast(i, count);
      options.push({
        card,
        win,
        // There are 120 points, also in a march that the forecast does not quite believe in.
        points: Math.min(120, sum.points[i]! / total + MORE_POINTS * (count - win)),
        expected: factor * (sum.own[i]! / total - LESS_ON_SHEET * (count - win)),
        score: sum.value[i]! / total + (CERTAINTY * sum.safe[i]!) / total,
      });
    }
    // Of equal cards the higher one goes first: a seven kept is worth more than an eight, if only to the eye.
    options.sort((a, b) => b.score - a.score || b.card - a.card);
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
