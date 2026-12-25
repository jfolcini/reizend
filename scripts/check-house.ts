/**
 * Puzzles with the rules of the pub, judged by machine: a card in a Ramsch and the two cards handed on before it. There are no
 * sides here, so choices are compared by what they bring on the sheet: the own score minus the average of the two others.
 */
import { adviseRamsch, type RamschSettings } from '../src/ai/ramschPlay.ts';
import { advisePush } from '../src/ai/ramschPush.ts';
import { pickCards, type Scenario } from '../src/content/scenario.ts';
import {
  apply,
  type Card,
  cardText,
  type GameState,
  type Pair,
  RAMSCH,
  sortHand,
  toAct,
  viewOf,
  whyNotPush,
} from '../src/engine/index.ts';
import type { Layout, Report, Row } from './check-scenarios.ts';

const thinking = (layouts: number): RamschSettings => ({
  layouts,
  budget: 60_000,
  atLeast: layouts,
});
const names = (cards: readonly Card[]): string => cards.map((c) => cardText(c)).join(' ');
const sum = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0);

/** Everybody goes on as the computer players do, from the exchange of cards to the last trick. */
export function playOut(start: GameState, layouts: number): GameState {
  let g = start;
  for (;;) {
    const seat = toAct(g);
    if (seat === null || (g.phase !== 'push' && g.phase !== 'play')) return g;
    const v = viewOf(g, seat);
    if (g.phase === 'play')
      g = apply(g, { type: 'play', card: adviseRamsch(v, thinking(layouts)).options[0]!.card });
    else if (v.hand.length === 10) g = apply(g, { type: 'pickup' });
    else g = apply(g, { type: 'push', cards: advisePush(v, thinking(layouts)).options[0]!.cards });
  }
}

/** The score of seat 0 against the average of the others, and whether it has to pay. */
export function sheet(g: GameState): { score: number; pays: boolean } {
  const r = g.ramsch?.result;
  if (!r) throw new Error('The Ramsch is not over.');
  const [mine, left, right] = r.scores;
  return { score: mine - (left + right) / 2, pays: r.losers.includes(0) };
}

/** What may be called bad or fine, in points on the sheet. */
const BAD = 5;
const FINE = 9;

/** `noise`: differences below this prove nothing. */
export function judgeSheets(
  rows: readonly Row[],
  noise: number,
  r: Pick<Report, 'problems' | 'notes'>,
): void {
  const best = rows.find((x) => x.verdict === 'best');
  if (!best) return;
  for (const row of rows) {
    if (row === best) continue;
    const cost = best.score! - row.score!;
    const says = `${row.label} costs ${cost.toFixed(1)} against ${best.label}`;
    if (cost < -noise) r.problems.push(`${says}, so it is better than the best choice`);
    if (row.verdict === 'bad' && cost < BAD)
      (cost + noise < BAD ? r.problems : r.notes).push(`${says} and is called bad`);
    if (row.verdict === 'fine' && cost > FINE)
      (cost - noise > FINE ? r.problems : r.notes).push(`${says} and is called fine`);
    if (!row.verdict && cost < 2) r.notes.push(`${says} and has no option of its own`);
  }
}

export function checkRamschCard(s: Scenario, g: GameState, samples: number, r: Report): void {
  const { options } = adviseRamsch(viewOf(g, 0), thinking(samples * 3));
  r.samples = samples * 3;
  r.rows = options.map((o) => ({
    label: cardText(o.card),
    win: o.win,
    points: o.points,
    score: o.score,
    wins: [],
  }));
  for (const o of s.options) {
    const row = r.rows.find((x) => x.label === names(pickCards(o.pick)));
    if (row) row.verdict = o.verdict;
    else r.problems.push(`option ${o.pick} is not a legal card`);
  }
  if (!s.otherwise && options.length > s.options.length) r.problems.push('"otherwise" is missing');
  judgeSheets(r.rows, 45 / Math.sqrt(r.samples), r);
}

/** Every pair of the puzzle, handed on in the same deals. `layoutsOf` deals the hidden cards. */
export function checkPush(s: Scenario, g: GameState, layouts: readonly Layout[], r: Report): void {
  if (g.phase !== 'push') throw new Error('Nobody is handing cards on.');
  r.samples = layouts.length;
  for (const o of s.options) {
    const cards = pickCards(o.pick);
    const problem = whyNotPush(g.hands[0], cards);
    if (problem) {
      r.problems.push(`option ${o.pick}: ${problem}`);
      continue;
    }
    const pair: Pair = [cards[0]!, cards[1]!];
    const ends = layouts.map((l) => {
      const start: GameState = { ...g, hands: [g.hands[0], l.hands[1], l.hands[2]] };
      return sheet(playOut(apply(start, { type: 'push', cards: pair }), 16));
    });
    r.rows.push({
      label: names(sortHand(cards, RAMSCH)),
      verdict: o.verdict,
      win: 1 - ends.filter((e) => e.pays).length / ends.length,
      points: 0,
      score: sum(ends.map((e) => e.score)) / ends.length,
      wins: [],
    });
  }
  if (!s.otherwise) r.problems.push('"otherwise" is missing');
  judgeSheets(r.rows, 90 / Math.sqrt(layouts.length), r);
}

/** Cards of a Ramsch that cost whoever played them more than a little, over all three seats. */
export function weakCard(g: GameState, played: Card, samples: number): string | null {
  const { options } = adviseRamsch(viewOf(g, toAct(g)!), thinking(samples));
  const best = options[0]!;
  const cost = best.score - options.find((o) => o.card === played)!.score;
  if (cost <= 5) return null;
  return `trick ${g.tricks.length + 1}, seat ${toAct(g)} ${cardText(played)}: ${cardText(best.card)} is better by ${cost.toFixed(0)}`;
}
