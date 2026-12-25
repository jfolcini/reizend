/**
 * Kontra and Re: how likely is it that the declarer wins the game that has just been named?
 *
 * A defender looks at the own ten cards (defense.ts). Counting imagined deals on top of that added nothing, so this answer
 * comes at once. The declarer knows twelve cards and does better with both: the evaluator's opinion of the hand, and the
 * share of plausible layouts in which the game is won with open cards. Then comes the news in the Kontra itself.
 */
import {
  type Contract,
  forehand,
  GRAND,
  type Knowledge,
  knowledge,
  NULL,
  rng,
  toMask,
  type View,
  whyNotKontra,
  whyNotRe,
} from '../engine/index.ts';
import { declarerChance, EVEN, heardBy, SAY_BELOW } from './defense.ts';
import { winLogit } from './handEval.ts';
import { dealLayouts, drawLayouts, maskPoints, plausibility, playedCards } from './layouts.ts';
import { EVERY_TRICK, type Patience, pointsNeeded, seedOf } from './play.ts';
import { load, type OpenPosition, reaches } from './solver.ts';
import type { KontraAdvice } from './types.ts';

/** A Re has to be worth more than pride: doubling again only from here on. */
const RE_ABOVE = 0.75;

export interface KontraSettings {
  /** Layouts the declarer solves at most before a Re. */
  layouts: number;
  /** Stop after about this many milliseconds, but not before `atLeast` layouts. */
  budget: number;
  atLeast: number;
}
export const KONTRA_MASTER: KontraSettings = { layouts: 80, budget: 350, atLeast: 8 };
export const KONTRA_CLUB: KontraSettings = { layouts: 10, budget: 150, atLeast: 5 };

const sigmoid = (x: number): number => 1 / (1 + Math.exp(-x));

/** What a defender thinks of the game that has just been named. It takes ten cards and no time. */
export function defenderKontra(v: View, { game }: Contract): KontraAdvice {
  if (v.declarer === null) throw new Error('No game is being played.');
  const ten = toMask(v.hand) | playedCards(v)[v.seat];
  const chance = declarerChance(ten, game, heardBy(v, v.seat, v.declarer));
  return {
    say: whyNotKontra(v) === null && chance < SAY_BELOW,
    declarerWins: chance,
    even: EVEN,
    samples: 0,
  };
}

/** Should this player double, and how do things stand? */
export function* kontraSteps(
  v: View,
  settings: KontraSettings,
  random: () => number = rng(seedOf(v)),
  patience?: Patience,
): Generator<void, KontraAdvice> {
  const { contract, declarer } = v;
  if (!contract || declarer === null) throw new Error('No game is being played.');
  if (v.seat !== declarer) return defenderKontra(v, contract);
  const ten = toMask(v.hand) | playedCards(v)[v.seat];
  const { open, samples } = yield* countWins(v, contract, settings, random, patience);
  const chance = ownChance(v, contract, ten, open, samples);
  return { say: whyNotRe(v) === null && chance > RE_ABOVE, declarerWins: chance, even: EVEN, samples };
}

/**
 * How the declarer's own view turns into a chance: a constant, the evaluator's log-odds, and the log-odds of the open-card count.
 * Fitted on 1,338 games between our players. A Kontra takes this much off the log-odds: fitted on the games of the lab, if the defenders
 * say it as ours do. Against a Null nearly every defender should say it, so there it tells little.
 */
const OWN = { suit: [0.61, 0.57, 0.19], grand: [0, 0.65, 0.35], null: [0, 0.98, 0.22] } as const;
const SHAKEN = { suit: 1.39, grand: 0.99, null: 0.3 } as const;

function ownChance(v: View, c: Contract, ten: number, open: number, samples: number): number {
  const skat = v.skat ? toMask(v.skat) : 0;
  const lead = v.seat === forehand(v.dealer);
  const cards = winLogit(ten, skat, c.game, lead, v.skat ? maskPoints(skat) : 8, c.ouvert);
  const share = (open * samples + 0.5) / (samples + 1);
  const kind = c.game === NULL ? 'null' : c.game === GRAND ? 'grand' : 'suit';
  const shaken = v.kontra ? SHAKEN[kind] : 0;
  const [base, own, count] = OWN[kind];
  return sigmoid(base + own * cards + count * Math.log(share / (1 - share)) - shaken);
}

/** Share of the plausible layouts in which the declarer wins with open cards. The Kontra is left out; it is weighed separately. */
function* countWins(
  v: View,
  contract: Contract,
  settings: KontraSettings,
  random: () => number,
  patience?: Patience,
): Generator<void, { open: number; samples: number }> {
  const quiet: View = { ...v, kontra: null, rules: { ...v.rules, kontra: 'off' } };
  const k = knowledge(quiet);
  const l = dealLayouts(quiet, k, settings.layouts * 10, random);
  plausibility(quiet, k, l);
  const start = performance.now();
  let share = 0;
  let open = 0;
  let samples = 0;
  for (const { index, share: weight } of drawLayouts(l, settings.layouts, random)) {
    if (samples >= settings.atLeast && (patience?.hurry || performance.now() - start >= settings.budget))
      break;
    const hands = [l.hands[0][index]!, l.hands[1][index]!, l.hands[2][index]!] as const;
    if (declarerWins(v, contract, k, hands, l.skat[index]!)) open += weight;
    share += weight;
    samples++;
    yield;
  }
  return { open: share > 0 ? open / share : 0.5, samples };
}

/** With all cards open, from where the deal stands. That may be after a whole trick: Re can wait until the declarer's next card. */
function declarerWins(
  v: View,
  c: Contract,
  k: Knowledge,
  hands: readonly [number, number, number],
  skat: number,
): boolean {
  const position: OpenPosition = {
    game: c.game,
    declarer: v.seat,
    hands,
    leader: v.leader,
    trick: v.trick,
    points: k.declarerPoints + maskPoints(skat),
  };
  if (c.game === NULL) {
    load(position);
    return !reaches(1);
  }
  const need = pointsNeeded(c, v.bid, toMask(v.hand) | playedCards(v)[v.seat] | skat);
  if (need < EVERY_TRICK) {
    load(position);
    return reaches(need);
  }
  if (v.tricks.some((t) => t.winner !== v.seat)) return false;
  // Every trick is needed, so count tricks: one point for each card still in play.
  load({ ...position, points: 0 }, true);
  return reaches(v.trick.length + k.cardsLeft[0] + k.cardsLeft[1] + k.cardsLeft[2]);
}
