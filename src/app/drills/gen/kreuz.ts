/** Level 4: the trump countdown, the running count of points, and the plan for 61. */
import {
  type Card,
  type Contract,
  cardText,
  DECK,
  type Game,
  type GameState,
  isSuitGame,
  isTrump,
  knowledge,
  leadOf,
  mySideHas,
  pointsOf,
  type Seat,
  SUITS,
  sortHand,
  strength,
  sumPoints,
  type Trick,
  viewOf,
} from '../../../engine/index.ts';
import { cap, chance, int, list, numberChoices, type Random, stream, sumChoices, word } from './common.ts';
import { nextDeal, playTricks } from './sim.ts';

/** Tricks somebody has watched from seat 0. */
export interface Watched {
  contract: Contract;
  declarer: Seat;
  /** Your ten cards before the first trick, sorted for the game. */
  hand: Card[];
  /** The two cards you put away, if you play alone. */
  skat: Card[] | null;
  tricks: Trick[];
}

function watched(states: readonly GameState[]): Watched {
  const first = states[0]!;
  const v = viewOf(first, 0);
  const game = first.contract!.game;
  return {
    contract: first.contract!,
    declarer: first.declarer!,
    hand: sortHand(first.hands[0], game),
    skat: v.skat && sortHand(v.skat, game),
    tricks: states.at(-1)!.tricks,
  };
}

/** Where the learner sits: alone on the first step, later mostly defending, as in real life. */
const whoPlays = (r: Random, step: number): readonly Seat[] => (step <= 1 || chance(r, 0.4) ? [0] : [1, 2]);

// ----------------------------------------------------------------------------------------- trump countdown

export interface CountdownQuestion extends Watched {
  /** Trumps you cannot see: before the first trick, then after every trick. */
  counts: number[];
  answer: number;
  /** The trumps still out, strongest first. */
  left: Card[];
}

const TRUMP_TRICKS: readonly [number, number][] = [
  [2, 3],
  [4, 5],
  [5, 7],
];

export function countdownQuestion(seed: number, step: number): CountdownQuestion {
  const r = stream('trump-countdown', seed);
  const [lo, hi] = TRUMP_TRICKS[Math.min(step, 3) - 1]!;
  for (;;) {
    const g = nextDeal(r, { declarer: whoPlays(r, step) });
    if (!isSuitGame(g.contract!.game)) continue;
    const n = int(r, lo, hi);
    const states = playTricks(g, n);
    if (states.length <= n || states.at(-1)!.phase !== 'play') continue;
    const outs = states.map((s) => knowledge(viewOf(s, 0)).trumpsOut);
    const counts = outs.map((o) => o.length);
    const answer = counts.at(-1)!;
    // Trumps have to fall, and they should still fall late, or there is nothing to keep track of.
    if (counts[0]! - answer < (step <= 1 ? 2 : 3)) continue;
    if (counts.at(-3) === answer) continue;
    if (answer === 0 && chance(r, 0.6)) continue;
    const { game } = g.contract!;
    const left = [...outs.at(-1)!].sort((a, b) => strength(b, game) - strength(a, game));
    return { ...watched(states), counts, answer, left };
  }
}

export function whyCountdown(q: CountdownQuestion): string {
  const mine = 11 - q.counts[0]!;
  const falls = q.counts.slice(1).map((c, i) => q.counts[i]! - c);
  const when = falls.flatMap((n, i) => (n > 0 ? [{ n, trick: i + 1 }] : []));
  const fell = when.map((x, i) => `${word(x.n)}${i === 0 ? ' fell' : ''} in trick ${x.trick}`);
  const start = `You held ${word(mine)} of the eleven, so ${word(q.counts[0]!)} were out. ${cap(list(fell))}.`;
  if (q.answer === 0)
    return `${start} **None left**${q.declarer === 0 ? ': nobody can trump your aces any more' : ' outside your own hand'}.`;
  return `${start} **${cap(word(q.answer))} left**: ${list(q.left.map((c) => cardText(c)))}.`;
}

// ------------------------------------------------------------------------------------------ running points

export interface PointsQuestion extends Watched {
  /** Points of your side: before the first trick, then after every trick. */
  sums: number[];
  answer: number;
  options: number[];
}

const POINT_TRICKS: readonly [number, number][] = [
  [3, 3],
  [4, 5],
  [6, 8],
];

export function pointsQuestion(seed: number, step: number): PointsQuestion {
  const r = stream('running-points', seed);
  const [lo, hi] = POINT_TRICKS[Math.min(step, 3) - 1]!;
  for (;;) {
    // First as a defender: only tricks. Later also as declarer, who starts with the skat.
    const alone = step >= 2 && chance(r, 0.5);
    const g = nextDeal(r, { declarer: alone ? [0] : [1, 2] });
    const n = int(r, lo, hi);
    const states = playTricks(g, n);
    if (states.length <= n || states.at(-1)!.phase !== 'play') continue;
    const sums = states.map((s) => {
      const v = viewOf(s, 0);
      return mySideHas(v, knowledge(v));
    });
    const answer = sums.at(-1)!;
    const scoring = sums.slice(1).filter((x, i) => x > sums[i]!).length;
    const tricks = states.at(-1)!.tricks;
    // At least one trick goes to the others, so that there is something to leave out.
    const theirTricks = tricks.filter((t) => (t.winner === g.declarer) !== alone).length;
    if (scoring < 2 || theirTricks < 1) continue;
    const steps = sums.slice(1).map((x, i) => x - sums[i]!);
    const theirs = tricks.reduce((sum, t) => sum + t.points, 0) - (answer - sums[0]!);
    const others = tricks.filter((_, i) => steps[i] === 0).map((t) => t.points);
    const mistakes = [
      answer - sums[0]!, // skat forgotten
      theirs,
      ...steps.map((x) => answer - x), // one trick missed
      ...others.map((x) => answer + x), // one trick of the others counted
      answer + 10,
      answer - 10,
    ];
    return { ...watched(states), sums, answer, options: sumChoices(answer, r, mistakes) };
  }
}

export function whyPoints(q: PointsQuestion): string {
  const steps = q.sums.slice(1).map((x, i) => x - q.sums[i]!);
  const parts = steps.filter((x) => x > 0).map(String);
  const chain = [...(q.skat ? [`${q.sums[0]} in the skat`] : []), ...parts].join(' + ');
  return `${chain} = **${q.answer}**.`;
}

/** A word on a typical slip, if the chosen number is one. */
export function pointsSlip(q: PointsQuestion, chosen: number): string | null {
  if (chosen === q.answer) return null;
  if (q.skat && q.sums[0]! > 0 && chosen === q.answer - q.sums[0]!)
    return `${chosen} is without the skat. It counts from the start.`;
  const steps = q.sums.slice(1).map((x, i) => x - q.sums[i]!);
  const missed = steps.findIndex((x) => x > 0 && chosen === q.answer - x);
  if (missed >= 0) return `${chosen} is what you get without trick ${missed + 1}.`;
  const extra = q.tricks.findIndex(
    (t, i) => steps[i] === 0 && t.points > 0 && chosen === q.answer + t.points,
  );
  if (extra >= 0) return `${chosen} includes trick ${extra + 1}, and that one went to the other side.`;
  return null;
}

// --------------------------------------------------------------------------------------------- plan for 61

export interface PlanQuestion {
  game: Game;
  hand: Card[];
  skat: Card[];
  /** Trumps the defenders hold. */
  out: Card[];
  outOptions: number[];
  /** Points in the skat: yours for certain. */
  safe: number;
  safeOptions: number[];
  /** Side cards that do not win from the top. */
  losers: Card[];
  loserOptions: number[];
  /** Asked from step 2: the richest cards the defenders can put on those losers once trumps are gone. */
  worst: Card[];
  cost: number;
  costOptions: number[];
  /** Tricks their trumps will take on top of that, if they split evenly with the high ones together. */
  trumpTricks: number;
}

/** Side cards that are neither an ace nor follow down from one without a gap. */
export function sideLosers(hand: readonly Card[], game: Game, gone: readonly Card[] = []): Card[] {
  const out: Card[] = [];
  for (const s of SUITS) {
    if (s === game) continue;
    const lane = DECK.filter((c) => leadOf(c, game) === s && !gone.includes(c)).sort(
      (a, b) => strength(b, game) - strength(a, game),
    );
    let running = true;
    for (const c of lane) {
      if (!hand.includes(c)) running = false;
      else if (!running) out.push(c);
    }
  }
  return out;
}

/**
 * The most tricks a suit can cost if you keep playing it: every missing card takes at most one of your lower
 * ones. Used to keep out suits like 10-K-7, where counting cards and counting tricks differ.
 */
export function mostTricksLost(mine: readonly Card[], theirs: readonly Card[], game: Game): number {
  const rest = [...theirs].sort((a, b) => strength(b, game) - strength(a, game));
  let lost = 0;
  for (const c of [...mine].sort((a, b) => strength(b, game) - strength(a, game))) {
    if (rest.length && strength(rest[0]!, game) > strength(c, game)) {
      rest.shift();
      lost++;
    }
  }
  return lost;
}

/**
 * Tricks the defenders' trumps will take when you keep drawing: split as evenly as possible, the strongest ones
 * in the longer hand. Each of those either falls under a better trump of yours or takes a trick.
 */
export function trumpTricksLost(mine: readonly Card[], out: readonly Card[], game: Game): number {
  const strongest = (cs: readonly Card[]): number[] => cs.map((c) => strength(c, game)).sort((a, b) => b - a);
  const long = strongest(out).slice(0, Math.ceil(out.length / 2));
  const own = strongest(mine);
  let lost = 0;
  for (const s of long) {
    if (own.length && own[0]! > s) own.shift();
    else lost++;
  }
  return lost;
}

export function planQuestion(seed: number, step: number): PlanQuestion {
  const r = stream('plan-61', seed);
  for (;;) {
    const g = nextDeal(r, { declarer: [0] });
    const { game } = g.contract!;
    if (!isSuitGame(game)) continue;
    const hand = sortHand(g.hands[0], game);
    const skat = sortHand(g.skat, game);
    const known = [...hand, ...skat];
    const theirs = DECK.filter((c) => !known.includes(c));
    const out = theirs.filter((c) => isTrump(c, game)).sort((a, b) => strength(b, game) - strength(a, game));
    const losers = sortHand(sideLosers(hand, game, skat), game);
    const crisp = SUITS.filter((s) => s !== game).every((s) => {
      const mine = hand.filter((c) => leadOf(c, game) === s);
      const cards = theirs.filter((c) => leadOf(c, game) === s);
      return mostTricksLost(mine, cards, game) === losers.filter((c) => leadOf(c, game) === s).length;
    });
    if (!crisp || losers.length < 1 || losers.length > (step >= 3 ? 5 : 4)) continue;
    const trumpTricks = trumpTricksLost(
      hand.filter((c) => isTrump(c, game)),
      out,
      game,
    );
    // The first step stays with strong trumps and losers in one or two suits.
    if (step <= 1 && (trumpTricks > 1 || new Set(losers.map((c) => leadOf(c, game))).size > 2)) continue;
    if (trumpTricks > 2) continue;
    const side = theirs.filter((c) => !isTrump(c, game)).sort((a, b) => pointsOf(b) - pointsOf(a) || b - a);
    const worst = side.slice(0, 2 * losers.length);
    const cost = sumPoints(losers) + sumPoints(worst);
    const safe = sumPoints(skat);
    return {
      game,
      hand,
      skat,
      out,
      outOptions: numberChoices(out.length, r, { n: 5, min: 1, max: 9 }),
      safe,
      safeOptions: numberChoices(safe, r, { n: 5, min: 0, max: 22, likely: [safe + 1, safe - 1] }),
      losers,
      loserOptions: numberChoices(losers.length, r, { n: 5, min: 0, max: 7 }),
      worst,
      cost,
      costOptions: sumChoices(cost, r, [cost - 11, cost - 21, cost + 10, cost + 20, cost - 10, cost + 14]),
      trumpTricks,
    };
  }
}

/** Points a lost trick costs on average in a suit game, see data/lab/lost-tricks.json. */
export const PER_TRICK = 10;

/** The plan in one or two sentences, from the numbers just collected. */
export function planVerdict(q: PlanQuestion): string {
  const n = q.losers.length;
  if (q.cost < 60 && q.trumpTricks === 0)
    return `Even if their best cards fall on your ${n === 1 ? 'loser' : 'losers'}, that is **${q.cost}**, under 60. Draw trumps: if they split evenly, you are home.`;
  const usual = PER_TRICK * (n + q.trumpTricks);
  const what = `${cap(word(n))} ${n === 1 ? 'loser' : 'losers'}${q.trumpTricks ? ` and ${q.trumpTricks === 1 ? 'a trump trick' : 'two trump tricks'}` : ''}`;
  const sum = `${what} at about ${PER_TRICK} points each make **${usual}**`;
  if (usual < 50) return `${sum}, well under 60. That is a plan: draw trumps first.`;
  if (usual < 60) return `${sum}, just under 60. It works, but nothing may go wrong.`;
  return `${sum}. Too much: one of the losers has to go on a cheap trick you give away anyway.`;
}
