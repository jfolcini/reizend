/** Puzzles of level 8: judged by the computer players, and every number in their texts counted again. */
import { describe, expect, it } from 'vitest';
import { checkScenario } from '../scripts/check-scenarios.ts';
import { positionOf, type Scenario } from '../src/content/scenario.ts';
import { SCENARIOS } from '../src/content/scenarios/index.ts';
import { RAMSCH_SCENARIOS } from '../src/content/scenarios/ramsch.ts';
import {
  type Card,
  cardCode,
  isJack,
  knowledge,
  parseCards,
  RAMSCH,
  seatTally,
  strength,
  suitOf,
  sumPoints,
  viewOf,
} from '../src/engine/index.ts';

const find = (id: string): Scenario => RAMSCH_SCENARIOS.find((s) => s.id === id)!;
const position = (id: string) => positionOf(find(id));
/** What you cannot place in this suit, lowest first. */
const outIn = (id: string, card: Card): Card[] =>
  knowledge(viewOf(position(id), 0))
    .unseen.filter((c) => !isJack(c) && suitOf(c) === suitOf(card))
    .sort((a, b) => strength(a, RAMSCH) - strength(b, RAMSCH));
const codes = (cards: readonly Card[]): string => cards.map(cardCode).sort().join(' ');
const named = (cards: string): string => codes(parseCards(cards));

describe('puzzles of level ramsch', () => {
  it('are complete, and no id is used twice', () => {
    expect(RAMSCH_SCENARIOS.every((s) => s.level === 'ramsch' && s.rules)).toBe(true);
    expect(new Set(SCENARIOS.map((s) => s.id)).size).toBe(SCENARIOS.length);
  });

  it.each(RAMSCH_SCENARIOS.map((s) => [s.id, s] as const))(
    '%s: rules, texts and numbers hold',
    (_, s) => {
      expect(checkScenario(s, { samples: 100, quick: true }).problems).toEqual([]);
    },
    30_000,
  );

  it('give the count that the table shows', () => {
    const counts: [string, number[]][] = [
      ['four-aces', [3, 16, 4]],
      ['three-points-on-the-table', [0, 13, 25]],
      ['three-diamonds', [0, 0, 7]],
      ['exactly-forty', [40, 17, 17]],
      ['fifty-three-points', [53, 9, 7]],
    ];
    for (const [id, points] of counts) expect(seatTally(position(id).tricks).points, id).toEqual(points);
  });
});

describe('numbers quoted in the texts', () => {
  it('exactly forty: what is still out, and how often it lies in the skat', () => {
    const [seven, nine, ten] = parseCards('D7 C9 H10') as [Card, Card, Card];
    expect(codes(knowledge(viewOf(position('exactly-forty'), 0)).unseen)).toBe(
      named('CA SA SK S9 H9 H8 D10 D9'),
    );
    expect(codes(outIn('exactly-forty', seven))).toBe(named('D10 D9'));
    expect(codes(outIn('exactly-forty', nine))).toBe('CA');
    expect(outIn('exactly-forty', ten).every((c) => strength(c, RAMSCH) < strength(ten, RAMSCH))).toBe(true);
    // Eight cards are hidden, two of them in the skat.
    const pairs = (8 * 7) / 2;
    expect(2 / 8).toBe(0.25);
    expect(pairs).toBe(28);
  });

  it('fifty-three points: 51 are still to come', () => {
    const g = position('fifty-three-points');
    const v = viewOf(g, 0);
    expect(codes(v.hand)).toBe(named('DJ SK'));
    expect(120 - 53 - 9 - 7).toBe(51);
    expect(sumPoints([...g.hands[0], ...g.hands[1], ...g.hands[2], ...g.skat])).toBe(51);
    const { unseen } = knowledge(v);
    expect(codes(unseen.filter(isJack))).toBe(named('CJ HJ'));
    expect(codes(unseen.filter((c) => suitOf(c) === 2 && !isJack(c)))).toBe('S10');
  });

  it('three points on the table: seven with the king', () => {
    expect(sumPoints([...position('three-points-on-the-table').trick, ...parseCards('DK')])).toBe(7);
  });
});
