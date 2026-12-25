/** Puzzles of level 8: judged by the computer players, and every number in their texts counted again. */
import { describe, expect, it } from 'vitest';
import { checkScenario } from '../scripts/check-scenarios.ts';
import { gameAtQuestion, type Scenario } from '../src/content/scenario.ts';
import { SCENARIOS } from '../src/content/scenarios/index.ts';
import { RAMSCH_SCENARIOS } from '../src/content/scenarios/ramsch.ts';
import {
  type Card,
  cardCode,
  HEARTS,
  isJack,
  isTrump,
  knowledge,
  parseCards,
  RAMSCH,
  refusedAtOnce,
  seatTally,
  strength,
  suitOf,
  sumPoints,
  viewOf,
} from '../src/engine/index.ts';

const find = (id: string): Scenario => RAMSCH_SCENARIOS.find((s) => s.id === id)!;
const position = (id: string) => gameAtQuestion(find(id));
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
    120_000,
  );

  it('give the count that the table shows', () => {
    const counts: [string, number[]][] = [
      ['four-aces', [3, 16, 4]],
      ['three-points-on-the-table', [0, 13, 25]],
      ['three-diamonds', [0, 0, 7]],
      ['exactly-forty', [40, 17, 17]],
      ['nothing-in-it', [18, 18, 14]],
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
    // Eight cards are hidden: three with Left, three with Right, two in the skat. Left has no clubs since the second trick.
    const hidden = parseCards('CA SA SK S9 H9 H8 D10 D9');
    let all = 0;
    let ace = 0;
    let diamonds = 0;
    for (let left = 0; left < 256; left++)
      for (let right = 0; right < 256; right++) {
        const holds = (mask: number): Card[] => hidden.filter((_, i) => (mask >> i) & 1);
        if (left & right || holds(left).length !== 3 || holds(right).length !== 3) continue;
        if (holds(left).includes(nine + 4)) continue;
        const skat = codes(holds(255 & ~left & ~right));
        all++;
        if (skat.includes('CA')) ace++;
        if (skat === named('D10 D9')) diamonds++;
      }
    expect(ace / all).toBeCloseTo(2 / 5);
    expect(diamonds / all).toBeCloseTo(1 / 35);
  });

  it('four aces: nobody else has a spade left, and nobody has forgotten the diamonds', () => {
    const [spade, diamond] = parseCards('SA DA') as [Card, Card];
    expect(outIn('four-aces', spade)).toEqual([]);
    expect(outIn('four-aces', diamond).length).toBeGreaterThan(4);
  });

  it('Kontra: what it costs, and why you may say it', () => {
    const grand = position('pushed-to-forty-eight');
    expect(grand.bid).toBe(48);
    const hearts = position('two-aces-and-the-old-one');
    expect(refusedAtOnce(hearts.bidding, 0, hearts.dealer)).toBe(20);
    expect(hearts.hands[0].filter((c) => isTrump(c, HEARTS))).toHaveLength(3);
    // Five of the eleven trumps are neither in your hand nor in what you have put away.
    const re = position('right-does-not-believe-it');
    const mine = [...re.hands[0], ...re.skat].filter((c) => isTrump(c, HEARTS));
    expect(11 - mine.length).toBe(5);
    expect(re.kontra).toMatchObject({ by: 2, re: false });
  });

  it('nothing in it: no points, one jack gone, and both sevens are ways out', () => {
    const g = position('nothing-in-it');
    expect(sumPoints(g.trick)).toBe(0);
    expect(g.trick).toHaveLength(2);
    expect(
      g.tricks
        .flatMap((t) => t.cards)
        .filter(isJack)
        .map(cardCode),
    ).toEqual(['DJ']);
    const [heart, spade] = parseCards('H7 S7') as [Card, Card];
    expect(codes(outIn('nothing-in-it', heart))).toBe(named('H8 HA'));
    expect(outIn('nothing-in-it', spade).every((c) => c > spade)).toBe(true);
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
