import { describe, expect, it } from 'vitest';
import { checkScenario, layoutSource, sampleLayouts } from '../scripts/check-scenarios.ts';
import { load, solve } from '../src/ai/solver.ts';
import { pickCards, positionOf, type Scenario } from '../src/content/scenario.ts';
import { HERZ_SCENARIOS } from '../src/content/scenarios/herz.ts';
import { KARO_SCENARIOS } from '../src/content/scenarios/karo.ts';
import { KREUZ_SCENARIOS } from '../src/content/scenarios/kreuz.ts';
import { PIK_SCENARIOS } from '../src/content/scenarios/pik.ts';
import {
  type Action,
  apply,
  type Card,
  contract,
  type Game,
  type GameState,
  gameValue,
  isVoid,
  knowledge,
  leadOf,
  parseCard,
  parseCards,
  pointsBySide,
  rng,
  type Seat,
  sumPoints,
  toMask,
  viewOf,
} from '../src/engine/index.ts';

const LEVELS: [string, Scenario[], number][] = [
  ['karo', KARO_SCENARIOS, 6],
  ['herz', HERZ_SCENARIOS, 7],
  ['pik', PIK_SCENARIOS, 9],
  ['kreuz', KREUZ_SCENARIOS, 11],
];
const ALL = LEVELS.flatMap(([, list]) => list);
const find = (id: string): Scenario => ALL.find((s) => s.id === id)!;

describe.each(LEVELS)('puzzles of level %s', (level, list, count) => {
  it('are complete', () => {
    expect(list).toHaveLength(count);
    expect(list.every((s) => s.level === level)).toBe(true);
  });
  it.each(list.map((s) => [s.id, s] as const))('%s: rules, texts and numbers hold', (_, s) => {
    expect(checkScenario(s, { samples: 40, quick: true }).problems).toEqual([]);
  });
});

/** Final declarer points with all cards open and best play by everybody after this step. */
function openPoints(s: Scenario, a: Action): number {
  const g: GameState = apply(positionOf(s), a);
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

describe('numbers quoted in the texts', () => {
  it.each([
    ['fifteen-on-the-table', 'SQ', 57],
    ['last-trump-against-you', 'SK', 52],
    ['a-small-diamond', 'H8', 55],
    ['thirty-nine-points', 'H7', 39],
    ['ace-and-king', 'SK', 67],
    ['ace-and-king', 'SA', 53],
    ['an-empty-trick', 'H9', 55],
    ['two-jacks', 'DJ', 68],
    ['two-jacks', 'CJ', 53],
    ['who-opens-spades', 'SA', 58],
    ['both-black-jacks', 'DA', 59],
    ['two-cards-left', 'CJ', 67],
    ['two-cards-left', 'C7', 60],
  ])('%s: after %s the declarer ends at %i', (id, card, points) => {
    expect(openPoints(find(id), { type: 'play', card: parseCard(card) })).toBe(points);
  });
  it.each([
    ['four-and-four', 'DK C9', 2, 54],
    ['another-ten', 'H10 S8', 0, 60],
    ['six-hearts', 'DQ C9', 1, 88],
  ])('%s: with %s away the best play brings %i', (id, away, game, points) => {
    const discard = parseCards(away) as [Card, Card];
    const a: Action = { type: 'declare', contract: contract(game as Game), discard };
    expect(openPoints(find(id), a)).toBe(points);
  });
  it('the other claims about these deals', () => {
    // ♣A decides the first puzzle: the defenders get 60 without it and miss them with it.
    const first = find('king-nine-and-you');
    expect(openPoints(first, { type: 'play', card: parseCard('C7') })).toBeLessThanOrEqual(60);
    expect(openPoints(first, { type: 'play', card: parseCard('CA') })).toBeGreaterThanOrEqual(61);
    // Diamonds instead of Null: not even out of Schneider.
    const discard = parseCards('C10 HQ') as [Card, Card];
    const diamonds: Action = { type: 'declare', contract: contract(0), discard };
    expect(openPoints(find('nothing-fits'), diamonds)).toBeLessThanOrEqual(30);
    // One pair open in two suits loses this deal, one closed suit wins it.
    const away = (cards: string): Action => ({
      type: 'declare',
      contract: contract(3),
      discard: parseCards(cards) as [Card, Card],
    });
    expect(openPoints(find('four-loose-cards'), away('SK DQ'))).toBeLessThan(61);
    expect(openPoints(find('four-loose-cards'), away('DQ D9'))).toBeGreaterThanOrEqual(61);
    // Hand: enough for the game, not for an announced Schneider.
    const hand: Action = { type: 'declare', contract: contract(1, { hand: true }) };
    expect(openPoints(find('look-or-leave-it'), hand)).toBe(85);
  });
  it('game values', () => {
    const value = (cards: string, game: Game, extra = {}): number =>
      gameValue(parseCards(cards), contract(game, extra)).value;
    const jacks = 'SJ HJ DJ CA CK C8 C7 HA H9 D7';
    expect(find('three-jacks').hands[0]).toBe(jacks);
    expect(value(jacks, 3)).toBe(24);
    expect(value(`${jacks} CJ S7`, 3)).toBe(72);
    const wanted = find('unwanted-jack');
    expect(value(wanted.hands[0], 1)).toBe(30);
    expect(value(`${wanted.hands[0]} ${wanted.skat}`, 1)).toBe(20);
    expect(value(`${wanted.hands[0]} ${wanted.skat}`, 4)).toBe(48);
    const promise = find('six-hearts');
    const twelve = `${promise.hands[0]} ${promise.skat}`;
    expect([value(twelve, 2), value(twelve, 1), value(twelve, 4)]).toEqual([22, 20, 48]);
    const alone = find('look-or-leave-it');
    expect(value(alone.hands[0], 1, { hand: true })).toBe(40);
    expect(value(alone.hands[0], 1)).toBe(30);
    expect(value(alone.hands[0], 1, { hand: true, schneiderAnnounced: true })).toBe(60);
  });
  it('exact odds', () => {
    const choose = (n: number, k: number): number =>
      Array.from({ length: k }, (_, i) => (n - i) / (i + 1)).reduce((a, b) => a * b, 1);
    // One particular card of 22 in the skat; at least one of two.
    expect(1 - choose(21, 2) / choose(22, 2)).toBeCloseTo(1 / 11, 10);
    expect(100 * (1 - choose(20, 2) / choose(22, 2))).toBeCloseTo(17.7, 0);
    // Four clubs among nineteen unseen cards, ten of them on the left: none there.
    expect(100 * (choose(15, 10) / choose(19, 10))).toBeCloseTo(3.25, 1);
  });
});

describe('layouts for the check', () => {
  it('give nobody a card they cannot have', () => {
    for (const s of ALL.filter((x) => x.kind === 'play')) {
      const v = viewOf(positionOf(s), 0);
      const k = knowledge(v);
      for (const l of sampleLayouts(v, 10, 5)) {
        const all = [...l.hands.flat(), ...l.skat].sort((a, b) => a - b);
        const hidden = v.seat === v.declarer ? 0 : 2;
        expect(new Set(all).size).toBe(all.length);
        expect(l.skat).toHaveLength(2);
        for (const seat of [1, 2] as Seat[]) {
          expect(l.hands[seat]).toHaveLength(k.cardsLeft[seat]);
          for (const c of l.hands[seat]) {
            expect(isVoid(k, seat, leadOf(c, k.game))).toBe(false);
            expect(k.unseen).toContain(c);
          }
        }
        expect(l.skat.filter((c) => k.unseen.includes(c))).toHaveLength(hidden);
      }
    }
  });
  it('are drawn evenly before anything is weighed', () => {
    // Both black jacks missing: at least one of them lies in the skat in 17.7 percent of all deals.
    const s = find('three-aces');
    const next = layoutSource(viewOf(positionOf(s), 0), rng(7));
    const n = 8000;
    let hits = 0;
    for (let i = 0; i < n; i++) if (next().skat.some((c) => pickCards('CJ SJ').includes(c))) hits++;
    expect(Math.abs(hits / n - 0.1775)).toBeLessThan(0.015);
  });
});
