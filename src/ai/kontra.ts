/**
 * Kontra and Re: how likely is it that the declarer wins the game that has just been named?
 *
 * Count the plausible layouts in which the game is won with open cards, add what the evaluator thinks of the hands a
 * declarer may have for this game, and correct both to what happens at a table. A lost game counts twice, so doubling
 * breaks even at two wins in three, and it takes a margin on top because the word itself tells the other side something.
 */
import {
  type Contract,
  forehand,
  type Knowledge,
  knowledge,
  NULL,
  rng,
  type Seat,
  toMask,
  type View,
} from '../engine/index.ts';
import { winLogit } from './handEval.ts';
import { dealLayouts, drawLayouts, maskPoints, plausibility } from './layouts.ts';
import { EVERY_TRICK, type Patience, pointsNeeded, seedOf } from './play.ts';
import { load, type OpenPosition, reaches } from './solver.ts';

export interface KontraSettings {
  /** Layouts to solve at most. */
  layouts: number;
  /** Stop after about this many milliseconds, but not before `atLeast` layouts. */
  budget: number;
  atLeast: number;
  /** Random deals from which the plausible layouts are drawn. */
  deals: number;
}

export interface Outlook {
  /** Share of the layouts in which the declarer wins with open cards. */
  open: number;
  /** Log-odds of the evaluator for the declarer's cards, averaged over the plausible layouts. */
  hands: number;
  samples: number;
}

/** Cards somebody has played so far. */
const playedBy = (v: View, seat: Seat): number =>
  v.trick.reduce((m, c, i) => ((v.leader + i) % 3 === seat ? m | (1 << c) : m), 0);

/** Looks at the game before it has really begun: no trick is finished yet. */
export function* outlook(
  v: View,
  settings: KontraSettings,
  random: () => number = rng(seedOf(v)),
  patience?: Patience,
): Generator<void, Outlook> {
  const { contract, declarer } = v;
  if (!contract || declarer === null) throw new Error('No game is being played.');
  const k: Knowledge = knowledge(v);
  const l = dealLayouts(v, k, settings.deals, random);
  plausibility(v, k, l);
  const queue = drawLayouts(l, settings.layouts, random);
  const out = playedBy(v, declarer);
  const lead = declarer === forehand(v.dealer);
  const hands: [number, number, number] = [0, 0, 0];
  const start = performance.now();
  let share = 0;
  let open = 0;
  let judged = 0;
  let samples = 0;
  for (const { index, share: weight } of queue) {
    if (samples >= settings.atLeast && (patience?.hurry || performance.now() - start >= settings.budget))
      break;
    for (const s of [0, 1, 2] as const) hands[s] = l.hands[s][index]!;
    const skat = l.skat[index]!;
    const ten = hands[declarer] | out;
    if (declarerWins(v, contract, { hands, skat, ten })) open += weight;
    judged += weight * judge(contract, ten, skat, lead);
    share += weight;
    samples++;
    yield;
  }
  return { open: open / (share || 1), hands: judged / (share || 1), samples };
}

interface Layout {
  hands: readonly [number, number, number];
  skat: number;
  /** The declarer's hand of ten, with the card that may already lie on the table. */
  ten: number;
}

function declarerWins(v: View, c: Contract, l: Layout): boolean {
  const position: OpenPosition = {
    game: c.game,
    declarer: v.declarer ?? 0,
    hands: l.hands,
    leader: v.leader,
    trick: v.trick,
    points: maskPoints(l.skat),
  };
  if (c.game === NULL) {
    load(position);
    return !reaches(1);
  }
  const need = pointsNeeded(c, v.bid, l.ten | l.skat);
  if (need < EVERY_TRICK) {
    load(position);
    return reaches(need);
  }
  // Every trick is needed, so count tricks: all cards still in play, one point each.
  load({ ...position, points: 0 }, true);
  return reaches(30);
}

/** What the evaluator thinks of ten cards for this game. The skat is only known after picking up. */
function judge(c: Contract, ten: number, skat: number, lead: boolean): number {
  const x = winLogit(ten, c.hand ? 0 : skat, c.game, lead, c.hand ? 8 : maskPoints(skat), c.ouvert);
  return Math.max(-6, Math.min(6, x));
}

export const handOf = (v: View): number => toMask(v.hand);
