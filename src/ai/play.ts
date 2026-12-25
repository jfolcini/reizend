/**
 * Card play by sampling ("perfect information Monte Carlo"). Deal the hidden cards in many plausible ways, let the
 * open-card solver say for each layout which cards reach the goal, and play the card that works most often. Points
 * and the habits of the table decide between cards that are about equally good.
 */
import {
  type Card,
  type Contract,
  forehand,
  type Knowledge,
  knowledge,
  legalCards,
  NULL,
  rng,
  type Seat,
  toMask,
  type View,
} from '../engine/index.ts';
import { convention } from './conventions.ts';
import { dealLayouts, drawLayouts, type Layouts, maskPoints, plausibility, runLength } from './layouts.ts';
import { load, movesReaching, moveValues, type OpenPosition } from './solver.ts';
import type { PlayAdvice, PlayOption } from './types.ts';

export interface PlaySettings {
  /** Layouts to solve at most. */
  layouts: number;
  /** Stop after about this many milliseconds, but not before `atLeast` layouts. */
  budget: number;
  atLeast: number;
  /** Random deals from which the plausible layouts are drawn. */
  deals: number;
  /** Layouts for which every card is solved to the exact number of points, not just to "won or lost". */
  exact: number;
}

export const MASTER: PlaySettings = { layouts: 90, budget: 900, atLeast: 4, deals: 4000, exact: 8 };
export const CLUB: PlaySettings = { layouts: 10, budget: 400, atLeast: 4, deals: 500, exact: 2 };

/** Shared between a thinker and whoever waits: set `hurry` to get the answer soon, with what has been found so far. */
export interface Patience {
  hurry: boolean;
}

/** More than any number of card points: every trick is needed. */
export const EVERY_TRICK = 121;
const BASE = [9, 10, 11, 12, 24];

/**
 * Card points the declarer needs with these twelve cards. Normally 61. An announced Schneider needs 90, and so does a
 * game that was overbid by one step, because Schneider adds the missing step.
 */
export function pointsNeeded(c: Contract, bid: number, twelve: number): number {
  if (c.schwarzAnnounced) return EVERY_TRICK;
  const base = BASE[c.game]!;
  const value = base * (runLength(twelve, c.game) + 1 + (c.hand ? 1 : 0) + (c.schneiderAnnounced ? 2 : 0));
  if (value >= bid) return c.schneiderAnnounced ? 90 : 61;
  if (!c.schneiderAnnounced && value + base >= bid) return 90;
  if (value + base * (c.schneiderAnnounced ? 1 : 2) >= bid) return EVERY_TRICK;
  return 61; // Beyond rescue.
}

/**
 * Solving with open cards lets the defenders find every killing lead, which people at a table do not. How much the declarer's
 * chances are better than the count says: a shift in log-odds at the first trick, fading out towards the last. Measured on
 * 1,850 (suit) and 1,370 (Grand) decisions of defenders and 1,000 and 800 of declarers, cross-validated; see docs/ai.md. For
 * declarers in suit games and in Null no correction improved the forecast.
 */
const KINDER = { suit: { declarer: 0, defender: 1.3 }, grand: { declarer: 1.4, defender: 2.8 } } as const;

/** Turns "wins in this share of n layouts" into a forecast for the declarer. */
export function forecast(
  share: number,
  n: number,
  game: number,
  declarerThinks: boolean,
  tricks: number,
): number {
  if (game === NULL) return share;
  const q = (share * n + 0.5) / (n + 1);
  const shift =
    KINDER[game < 4 ? 'suit' : 'grand'][declarerThinks ? 'declarer' : 'defender'] * (1 - tricks / 10);
  return 1 / (1 + ((1 - q) / q) * Math.exp(-shift));
}

/** Weights of the lesser goals, measured in win chance. */
const SCHNEIDER = 0.1;
const PER_POINT = 0.0025;

/** Thinks about one card. Call `step` until it returns false (or until patience runs out), then read `advice`. */
export class PlayThinker {
  private readonly v: View;
  private readonly settings: PlaySettings;
  private readonly k: Knowledge;
  private readonly legal: Card[];
  private readonly legalMask: number;
  private readonly layouts: Layouts;
  private readonly queue: { index: number; share: number }[];
  private readonly wins = new Float64Array(32);
  private readonly tailor = new Float64Array(32);
  private readonly points = new Float64Array(32);
  private readonly values = new Int32Array(32);
  private readonly position: OpenPosition;
  private readonly declarerPlayed: number;
  private readonly defendersHaveTrick: boolean;
  private readonly hands = new Int32Array(3);
  private readonly basePoints: number;
  private readonly cardsInPlay: number;
  private share = 0;
  private exactShare = 0;
  private done = 0;
  private exactDone = 0;
  private guess = 61;

  constructor(v: View, settings: PlaySettings, random: () => number = rng(seedOf(v))) {
    this.v = v;
    this.settings = settings;
    if (!v.contract || v.declarer === null) throw new Error('No game is being played.');
    this.k = knowledge(v);
    this.legal = legalCards(v.hand, v.trick, v.contract.game);
    this.legalMask = toMask(this.legal);
    this.layouts = dealLayouts(v, this.k, settings.deals, random);
    plausibility(v, this.k, this.layouts);
    this.queue = drawLayouts(this.layouts, settings.layouts, random);
    let played = 0;
    const see = (leader: Seat, cards: readonly Card[]): void =>
      cards.forEach((c, i) => {
        if ((leader + i) % 3 === v.declarer) played |= 1 << c;
      });
    for (const t of v.tricks) see(t.leader, t.cards);
    see(v.leader, v.trick);
    this.declarerPlayed = played;
    this.defendersHaveTrick = v.tricks.some((t) => t.winner !== v.declarer);
    this.basePoints = this.k.declarerPoints;
    this.cardsInPlay = this.k.cardsLeft[0] + this.k.cardsLeft[1] + this.k.cardsLeft[2] + v.trick.length;
    this.position = {
      game: v.contract.game,
      declarer: v.declarer,
      hands: this.hands,
      leader: v.leader,
      trick: v.trick,
      points: 0,
    };
  }

  /** Solves one more layout, with `exact` to the number of points for every card. Returns false when none is left. */
  step(exact: boolean): boolean {
    const next = this.queue[this.done];
    if (!next) return false;
    this.done++;
    this.share += next.share;
    const { index, share } = next;
    const { layouts: l, hands, position, v } = this;
    const c = v.contract!;
    for (let s = 0; s < 3; s++) hands[s] = l.hands[s as Seat][index]!;
    const skat = l.skat[index]!;
    position.points = this.basePoints + maskPoints(skat);

    if (c.game === NULL) {
      load(position);
      this.count(this.wins, movesReaching(1), share);
      return this.done < this.queue.length;
    }
    const need = pointsNeeded(c, v.bid, hands[v.declarer!]! | this.declarerPlayed | skat);
    if (need === EVERY_TRICK) {
      if (!this.defendersHaveTrick) {
        position.points = 0;
        load(position, true);
        this.count(this.wins, movesReaching(this.cardsInPlay), share);
      }
      return this.done < this.queue.length;
    }
    load(position);
    if (exact) {
      // The points also say who wins and whether somebody is Schneider.
      moveValues(this.values, this.guess);
      this.exactDone++;
      this.exactShare += share;
      let sum = 0;
      for (const card of this.legal) {
        const p = this.values[card]!;
        sum += p;
        this.points[card]! += share * p;
        if (p >= need) this.wins[card]! += share;
        if (p >= 90) this.tailor[card]! += share;
        else if (p <= 30) this.tailor[card]! -= share;
      }
      this.guess = Math.round(sum / this.legal.length);
    } else {
      const won = movesReaching(need) & this.legalMask;
      this.count(this.wins, won, share);
      // If the card does not matter for winning, it may matter for Schneider.
      if (won === this.legalMask && need < 90) this.count(this.tailor, movesReaching(90), share);
      else if (won === 0) this.count(this.tailor, this.legalMask & ~movesReaching(31), -share);
    }
    return this.done < this.queue.length;
  }

  private count(into: Float64Array, cards: number, share: number): void {
    for (const c of this.legal) if ((cards >>> c) & 1) into[c]! += share;
  }

  /** Runs until all layouts are solved, the budget is used up or somebody is in a hurry. Pauses after each layout. */
  *run(patience?: Patience): Generator<void, PlayAdvice> {
    const { budget, atLeast, exact } = this.settings;
    const start = performance.now();
    for (;;) {
      // Exact points cost about five times as much as "won or lost". So they have to wait for the first few layouts, and
      // on a slow device they may be skipped. In the second half of the deal they are cheap.
      const spent = performance.now() - start;
      const small = this.cardsInPlay <= 15;
      const more = this.step(
        small || (this.done >= atLeast && this.exactDone < exact && spent < 0.4 * budget),
      );
      if (!more) break;
      yield;
      if (this.done >= atLeast && (patience?.hurry || performance.now() - start >= budget)) break;
    }
    return this.advice();
  }

  advice(): PlayAdvice {
    const { v, k } = this;
    const isNull = k.game === NULL;
    const mine = v.seat === v.declarer;
    const total = this.share || 1;
    // Near the end all possible layouts may have been solved. Then there is nothing left to guess.
    const certain = this.layouts.complete && this.done >= this.queue.length;
    const n = certain ? 1000 : this.done;
    // With few layouts the count is noisy, so habit speaks louder.
    const habit = 0.01 * (1 + 30 / (n + 5));
    const options: PlayOption[] = this.legal.map((card) => {
      // In Null `wins` counts the layouts in which the declarer has to take a trick.
      const declarer = isNull ? 1 - this.wins[card]! / total : this.wins[card]! / total;
      const win = mine ? declarer : 1 - declarer;
      const declarerPoints = this.exactShare ? this.points[card]! / this.exactShare : 60;
      const points = isNull ? 0 : mine ? declarerPoints : 120 - declarerPoints;
      const tailor = ((mine ? 1 : -1) * this.tailor[card]!) / total;
      const score = win + SCHNEIDER * tailor + PER_POINT * (points - 60) + habit * convention(v, k, card);
      const ahead = certain ? declarer : forecast(declarer, this.done || 1, k.game, mine, k.tricksPlayed);
      return { card, win, chance: mine ? ahead : 1 - ahead, points, score };
    });
    options.sort((a, b) => b.score - a.score);
    return { options, samples: this.done };
  }
}

/** The same view always leads to the same thoughts, which makes games reproducible. */
export function seedOf(v: View): number {
  let h = 0x811c9dc5 ^ (v.seat + 3 * forehand(v.dealer));
  const mix = (x: number): void => {
    h = Math.imul(h ^ x, 0x01000193);
  };
  for (const c of v.hand) mix(c + 1);
  for (const t of v.tricks) for (const c of t.cards) mix(c + 64);
  for (const c of v.trick) mix(c + 128);
  mix(v.bid);
  return h >>> 0;
}

/** Thinks about a card step by step. With only one legal card a glance is enough, for the win chance on display. */
export function playSteps(
  v: View,
  settings: PlaySettings,
  random?: () => number,
  patience?: Patience,
): Generator<void, PlayAdvice> {
  if (!v.contract) throw new Error('No game is being played.');
  const forced = legalCards(v.hand, v.trick, v.contract.game).length === 1;
  // A share of the budget and not a number of milliseconds, so that somebody with all the time in the world always gets the same answer.
  const s = forced
    ? {
        ...settings,
        layouts: Math.min(settings.layouts, 12),
        budget: settings.budget / 20,
        atLeast: 2,
        exact: 1,
      }
    : settings;
  return new PlayThinker(v, s, random).run(patience);
}

/** The same without pauses. */
export const advisePlay = (v: View, settings: PlaySettings, random?: () => number): PlayAdvice =>
  finish(playSteps(v, settings, random));

/** Runs a stepwise computation to its end. */
export function finish<T>(steps: Generator<void, T>): T {
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
  }
}
