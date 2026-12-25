/** What annotated games and puzzles have to keep, whatever they are about. */
import { expect } from 'vitest';
import { openValues } from '../../src/ai/direct.ts';
import { load, solve } from '../../src/ai/solver.ts';
import { saying } from '../../src/content/sayings.ts';
import { gameAtQuestion, type Scenario } from '../../src/content/scenario.ts';
import { parseActions, startOf, type Walkthrough } from '../../src/content/walkthrough.ts';
import {
  type Action,
  apply,
  type Card,
  cardCode,
  parseCard,
  pointsBySide,
  SUIT_SYMBOL,
  sumPoints,
  toMask,
} from '../../src/engine/index.ts';

/** So many questions, each with one right answer: the card that is then played. And every saying exists. */
export function expectQuestionsAboutCards(game: Walkthrough, count: number): void {
  const asks = game.steps.filter((s) => s.ask);
  expect(asks).toHaveLength(count);
  for (const s of asks) {
    const right = s.ask!.options.filter((o) => o.right);
    expect(right).toHaveLength(1);
    const card = parseCard(s.do!.split(' ')[0]!);
    expect(right[0]!.text).toContain(SUIT_SYMBOL[card >> 3]! + cardCode(card).slice(1));
  }
  for (const s of game.steps) if (s.say) expect(() => saying(s.say!)).not.toThrow();
}

export interface Played {
  card: Card;
  /** Counted from 1. */
  trick: number;
  /** Points that the best card would have brought more, with all cards open. */
  lost: number;
  /** The cards that would have been best. */
  best: Card[];
}

/** Every card of a game, and what it costs the side that plays it. */
export function playedCards(game: Walkthrough): Played[] {
  const out: Played[] = [];
  let g = startOf(game);
  for (const a of game.steps.flatMap((s) => (s.do ? parseActions(s.do) : []))) {
    if (a.type === 'play') {
      const values = openValues(g);
      const all = values.map((v) => v.declarerPoints);
      const top = (g.leader + g.trick.length) % 3 === g.declarer ? Math.max(...all) : Math.min(...all);
      out.push({
        card: a.card,
        trick: g.tricks.length + 1,
        lost: Math.abs(values.find((v) => v.card === a.card)!.declarerPoints - top),
        best: values.filter((v) => v.declarerPoints === top).map((v) => v.card),
      });
    }
    g = apply(g, a);
  }
  return out;
}

/** Final declarer points with all cards open and best play by everybody after this step. */
export function openPoints(s: Scenario, a: Action): number {
  const g = apply(gameAtQuestion(s), a);
  load({
    game: g.contract!.game,
    declarer: g.declarer!,
    hands: g.hands.map(toMask) as [number, number, number],
    leader: g.leader,
    trick: g.trick,
    points: pointsBySide(g).declarer + sumPoints(g.skat),
  });
  return solve();
}
