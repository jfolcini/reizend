import { describe, expect, it } from 'vitest';
import { checkScenario, sampleLayouts } from '../scripts/check-scenarios.ts';
import { load, solve } from '../src/ai/solver.ts';
import { positionOf, type Scenario } from '../src/content/scenario.ts';
import { GRAND_SCENARIOS } from '../src/content/scenarios/grand.ts';
import { KONTRA_SCENARIOS } from '../src/content/scenarios/kontra.ts';
import { OUVERT_SCENARIOS } from '../src/content/scenarios/ouvert.ts';
import { parseActions } from '../src/content/walkthrough.ts';
import {
  type Action,
  apply,
  type Card,
  cardText,
  contract,
  type Game,
  type GameState,
  gameValue,
  isTrump,
  knowledge,
  legalCards,
  NULL,
  parseCard,
  parseCards,
  pointsBySide,
  pointsOf,
  type Seat,
  sortHand,
  sumPoints,
  toAct,
  toMask,
  viewOf,
  winningIndex,
} from '../src/engine/index.ts';

const LEVELS: [string, Scenario[], number][] = [
  ['kontra', KONTRA_SCENARIOS, 13],
  ['grand', GRAND_SCENARIOS, 10],
  ['ouvert', OUVERT_SCENARIOS, 10],
];
const ALL = LEVELS.flatMap(([, list]) => list);
const find = (id: string): Scenario => ALL.find((s) => s.id === id)!;
const texts = (cards: readonly Card[]): string[] => cards.map((c) => cardText(c)).sort();
const named = (cards: string): string[] => texts(parseCards(cards));

describe.each(LEVELS)('puzzles of level %s', (level, list, count) => {
  it('are complete', () => {
    expect(list).toHaveLength(count);
    expect(list.every((s) => s.level === level)).toBe(true);
    expect(new Set(ALL.map((s) => s.id)).size).toBe(ALL.length);
  });
  it.each(list.map((s) => [s.id, s] as const))(
    '%s: rules, texts and numbers hold',
    (_, s) => {
      expect(checkScenario(s, { samples: 100, quick: true }).problems).toEqual([]);
    },
    30_000,
  );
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

/** The deal played on as the puzzle shows it. */
function shownEnd(s: Scenario): GameState {
  return parseActions(s.after!).reduce<GameState>((g, a) => apply(g, a), positionOf(s));
}

describe('numbers quoted in the texts', () => {
  it.each([
    ['a-ten-from-your-partner', 'C10', 60],
    ['a-ten-from-your-partner', 'HK', 66],
    ['a-ten-from-your-partner', 'C9', 70],
    ['your-partner-plays-next', 'D8', 57],
    ['your-partner-plays-next', 'C7', 66],
    ['your-partner-plays-next', 'CA', 70],
    ['the-declarer-plays-next', 'H8', 56],
    ['the-declarer-plays-next', 'S7', 63],
    ['the-queen-of-diamonds', 'D10', 55],
    ['the-queen-of-diamonds', 'D9', 72],
    ['your-first-trick', 'S10', 52],
    ['your-first-trick', 'DA', 66],
    ['the-seven-of-spades', 'HA', 53],
    ['the-seven-of-spades', 'DJ', 79],
    ['fifty-one-points', 'S9', 49],
    ['fifty-one-points', 'D10', 69],
    ['what-is-left-to-lead', 'C9', 59],
    ['what-is-left-to-lead', 'DQ', 63],
    ['your-partner-leads-a-queen', 'H10', 57],
    ['your-partner-leads-a-queen', 'H7', 67],
    ['one-card-has-to-go', 'CQ', 56],
    ['one-card-has-to-go', 'S7', 69],
    ['one-card-has-to-go', 'HA', 63],
    ['the-highest-trump', 'DQ', 52],
    ['the-highest-trump', 'CJ', 81],
    ['the-highest-trump', 'HA', 71],
    ['twenty-one-points-missing', 'H10', 60],
    ['twenty-one-points-missing', 'HK', 66],
    ['twenty-one-points-missing', 'HQ', 67],
    ['five-points-to-go', 'SJ', 58],
    ['one-jack-is-out', 'DJ', 43],
    ['one-jack-is-out', 'CK', 29],
    ['your-partners-eight-wins', 'S10', 78],
    ['your-partners-eight-wins', 'S7', 65],
    ['your-partners-eight-wins', 'HK', 60],
    ['your-partner-throws-a-heart', 'C10', 79],
    ['five-cards-and-the-lead', 'D7', 81],
    ['the-eleventh-trump', 'CJ', 42],
    ['the-eleventh-trump', 'SA', 67],
    ['the-eleventh-trump', 'HQ', 74],
    ['two-trumps-against-one', 'DQ', 62],
    ['two-trumps-against-one', 'DK', 61],
    ['two-trumps-against-one', 'SA', 54],
    ['two-trumps-against-one', 'C8', 54],
    ['one-trump-against-one', 'C9', 70],
    ['one-trump-against-one', 'H10', 36],
    ['your-partner-trumps-an-ace', 'DQ', 50],
    ['your-partner-trumps-an-ace', 'D10', 64],
    ['king-or-ace', 'CK', 83],
    ['king-or-ace', 'CA', 58],
    ['the-first-two-tricks', 'DQ', 57],
    ['the-first-two-tricks', 'D7', 71],
    ['three-hidden-cards', 'H9', 64],
    ['three-hidden-cards', 'CA', 58],
    ['three-hidden-cards', 'C9', 47],
    ['five-cards-on-a-safe-trick', 'S8', 49],
    ['five-cards-on-a-safe-trick', 'HK', 59],
    ['five-cards-on-a-safe-trick', 'H9', 59],
    ['five-cards-on-a-safe-trick', 'SA', 84],
  ])('%s: after %s the declarer ends at %i', (id, card, points) => {
    expect(openPoints(find(id), { type: 'play', card: parseCard(card) })).toBe(points);
  });

  it.each([
    ['a-ten-from-your-partner', 40],
    ['the-queen-of-diamonds', 28],
    ['your-first-trick', 0],
    ['the-seven-of-spades', 0],
    ['fifty-one-points', 51],
    ['what-is-left-to-lead', 31],
    ['your-partner-leads-a-queen', 33],
    ['one-card-has-to-go', 15],
    ['a-nine-from-your-partner', 35],
    ['the-highest-trump', 37],
    ['twenty-one-points-missing', 39],
    ['your-partners-eight-wins', 28],
    ['five-points-to-go', 56],
    ['one-jack-is-out', 18],
    ['five-cards-and-the-lead', 39],
    ['the-eleventh-trump', 23],
    ['two-trumps-against-one', 30],
    ['one-trump-against-one', 36],
    ['your-partner-trumps-an-ace', 18],
    ['the-first-two-tricks', 41],
    ['three-hidden-cards', 43],
    ['five-cards-on-a-safe-trick', 14],
  ])('%s: your side has %i points when the question is asked', (id, points) => {
    const g = positionOf(find(id));
    const { declarer, defenders } = pointsBySide(g);
    expect(g.declarer === 0 ? declarer + sumPoints(g.skat) : defenders).toBe(points);
  });

  it('a waiting game against a Grand loses it, an ace beats it', () => {
    const s = find('first-lead-against-a-grand');
    const ends = (card: string): number => openPoints(s, { type: 'play', card: parseCard(card) });
    expect(ends('HA')).toBeLessThanOrEqual(60);
    expect(ends('SA')).toBeGreaterThanOrEqual(61);
    expect(ends('S7')).toBeGreaterThanOrEqual(61);
  });

  it('one jack is out: three fulls are home before it trumps', () => {
    const s = find('one-jack-is-out');
    const g = shownEnd(s);
    const mine = g.tricks.slice(0, 4);
    expect(mine.every((t) => t.winner === 0)).toBe(true);
    expect(mine.reduce((sum, t) => sum + t.points, sumPoints(g.skat))).toBe(64);
    expect(texts(g.tricks[4]!.cards)).toContain(cardText(parseCard('HJ')));
  });

  it('game values', () => {
    const value = (cards: string, game: Game): number => gameValue(parseCards(cards), contract(game)).value;
    const twelve = `${find('twelve-cards-two-jacks').hands[0]} ${find('twelve-cards-two-jacks').skat}`;
    expect([value(twelve, 1), value(twelve, 4)]).toEqual([20, 48]);
    // Spades with one and without two: what a partner who stops at 22 has, and what they do not have.
    expect(value('CJ SA S10 SQ S9 S7', 2)).toBe(22);
    expect(value('HJ SA S10 SQ S9 S7', 2)).toBe(33);
  });
});

describe('what the texts say about the cards', () => {
  it.each([
    ['fifty-one-points', 'C8'],
    ['the-highest-trump', 'SJ HK H8 H7'],
    ['twenty-one-points-missing', 'S7'],
    ['five-points-to-go', ''],
    ['one-jack-is-out', 'HJ'],
    ['five-cards-and-the-lead', ''],
    ['the-eleventh-trump', 'DA'],
    ['two-trumps-against-one', 'DJ'],
    ['one-trump-against-one', 'CJ'],
    ['three-hidden-cards', 'DJ'],
    ['five-cards-on-a-safe-trick', 'C7'],
  ])('%s: trumps still out: %s', (id, cards) => {
    const v = viewOf(positionOf(find(id)), 0);
    expect(texts(knowledge(v).trumpsOut)).toEqual(cards ? named(cards) : []);
  });

  it.each([
    ['a-nine-from-your-partner', 0, 'DA'],
    ['jack-or-nine', 1, 'H10'],
    ['three-spades-and-a-king', 0, 'D10 D9'],
    ['two-trumps-against-one', 2, ''],
    ['one-trump-against-one', 3, 'C7'],
    ['king-or-ace', 3, 'C10 CQ'],
  ])('%s: what is left of suit %i: %s', (id, suit, cards) => {
    const v = viewOf(positionOf(find(id)), 0);
    expect(texts(knowledge(v).suitOut[suit]!)).toEqual(cards ? named(cards) : []);
  });

  it('hidden cards that can lie in one place only', () => {
    const everywhere = (id: string, seat: Seat, cards: string, exactly = false): void => {
      const v = viewOf(positionOf(find(id)), 0);
      for (const l of sampleLayouts(v, 60, 3)) {
        const hand = texts(l.hands[seat]);
        if (exactly) expect(hand).toEqual(named(cards));
        else expect(hand).toEqual(expect.arrayContaining(named(cards)));
      }
    };
    everywhere('three-hidden-cards', 1, 'DJ S10 S9', true);
    everywhere('king-or-ace', 2, 'C10 CQ');
    everywhere('two-trumps-against-one', 2, 'DJ');
    everywhere('your-partner-trumps-an-ace', 1, 'DK D9');
  });

  it.each([
    // A partner who stops at 22 has the jack of clubs.
    ['the-missing-jack', 1, 'CJ', 0.95],
    // A partner who gives the king of trumps away does not have the seven.
    ['twenty-one-points-missing', 1, 'S7', 0.6],
  ] as const)('%s: player %i probably has %s', (id, seat, card, share) => {
    const layouts = sampleLayouts(viewOf(positionOf(find(id)), 0), 400, 3);
    const c = parseCard(card);
    expect(layouts.filter((l) => l.hands[seat].includes(c)).length / layouts.length).toBeGreaterThan(share);
  });
});

describe('the deals as they are shown', () => {
  const shown = ALL.filter((s) => s.after);
  it.each(shown.map((s) => [s.id, s] as const))('%s: ends well for the right card', (_, s) => {
    const g = shownEnd(s);
    if (g.contract!.game === NULL) {
      const taken = g.tricks.filter((t) => t.winner === g.declarer).length;
      if (g.declarer === 0) expect([g.phase, taken]).toEqual(['done', 0]);
      else expect(taken).toBeGreaterThan(0);
      return;
    }
    expect(g.phase).toBe('done');
    const { declarerPoints } = g.result!;
    if (g.declarer === 0) expect(declarerPoints).toBeGreaterThanOrEqual(61);
    else expect(declarerPoints).toBeLessThanOrEqual(60);
  });

  it('whoever plays last on a trick of the own side pays in', () => {
    const kept: string[] = [];
    for (const s of shown) {
      let g = positionOf(s);
      parseActions(s.after!).forEach((a, i) => {
        if (i > 0 && a.type === 'play' && g.trick.length === 2 && g.contract!.game !== NULL) {
          const seat = toAct(g)!;
          const winner = (g.leader + winningIndex(g.trick, g.contract!.game)) % 3;
          const side = legalCards(g.hands[seat], g.trick, g.contract!.game).filter(
            (c) => !isTrump(c, g.contract!.game),
          );
          if (
            seat !== g.declarer &&
            winner !== g.declarer &&
            side.some((c) => pointsOf(c) > pointsOf(a.card))
          )
            kept.push(`${s.id} ${cardText(a.card)}`);
        }
        g = apply(g, a);
      });
    }
    // The nine wins the trick itself, the seven is the lesson, and an ace that will win stays at home.
    expect(kept).toEqual(['your-first-trick ♦9', 'one-card-has-to-go ♠7', 'five-points-to-go ♦10']);
  });

  /** Puzzles in which the game has been named. */
  const NAMED = ALL.flatMap((s) => {
    const g = positionOf(s);
    return g.contract && g.declarer !== null
      ? [{ id: s.id, g, contract: g.contract, declarer: g.declarer }]
      : [];
  });
  it.each(NAMED)('$id: the game covers the bid', ({ g, contract: announced, declarer: alone }) => {
    const played = [...g.tricks, { leader: g.leader, cards: g.trick }].flatMap((t) =>
      t.cards.filter((_card, i) => (t.leader + i) % 3 === alone),
    );
    const twelve = sortHand([...g.hands[alone], ...played, ...g.skat], announced.game);
    expect(gameValue(twelve, announced).value).toBeGreaterThanOrEqual(g.bid);
    // Nobody puts trumps away, and nobody but a Null player an ace.
    if (announced.game !== NULL) expect(g.skat.some((c) => isTrump(c, announced.game))).toBe(false);
  });
});
