import * as fc from 'fast-check';
import { describe, expect } from 'vitest';
import { load, solve } from '../../src/ai/solver.ts';
import {
  beats,
  type Card,
  cardCode,
  cardsCode,
  DECK,
  fromMask,
  GAME_NAME,
  type Game,
  isJack,
  isTrump,
  leadOf,
  legalCards,
  NULL,
  nullHoles,
  parseCard,
  type Seat,
  SUITS,
  sortHand,
  strength,
  suitOf,
  TRUMP,
  toMask,
  trickPoints,
  trumpMask,
  trumpOrder,
  whyIllegal,
  winningIndex,
} from '../../src/engine/index.ts';
import { ALL_GAMES, anyGame, cards } from './arbitraries.ts';
import { forAll, forEvery, shown } from './property.ts';

const PAIRS = ALL_GAMES.flatMap((game) =>
  DECK.flatMap((a) => DECK.filter((b) => b !== a).map((b) => ({ game, a, b }))),
);

describe('of two cards in the same trick', () => {
  forEvery('exactly one is stronger if both are trumps or both of one suit', PAIRS, ({ game, a, b }) => {
    if (leadOf(a, game) !== leadOf(b, game)) return;
    expect(beats(a, b, game)).toBe(!beats(b, a, game));
    expect(beats(a, b, game)).toBe(strength(a, game) > strength(b, game));
  });

  forEvery(
    'a trump beats every plain card, and a plain card none of another suit',
    PAIRS,
    ({ game, a, b }) => {
      if (leadOf(a, game) === leadOf(b, game)) return;
      expect(beats(a, b, game)).toBe(isTrump(a, game));
    },
  );
});

describe('the trumps of a game', () => {
  forEvery(
    'are the same as a list, as a mask and card by card, from the strongest down',
    ALL_GAMES,
    (game) => {
      const order = trumpOrder(game);
      expect(order).toHaveLength(game === NULL ? 0 : game < 4 ? 11 : 4);
      expect(new Set(order)).toEqual(new Set(DECK.filter((c) => isTrump(c, game))));
      expect(fromMask(trumpMask(game))).toEqual([...order].sort((a, b) => a - b));
      order.slice(1).forEach((c, i) => {
        expect(beats(order[i]!, c, game)).toBe(true);
      });
    },
  );
});

describe('a trick', () => {
  /** Said the way a player would: the highest trump, and if there is none, the highest card of the suit that was led. */
  const taker = (trick: readonly Card[], game: Game): Card => {
    const trumps = trick.filter((c) => isTrump(c, game));
    const led = trick.filter((c) => suitOf(c) === suitOf(trick[0]!) && !isTrump(c, game));
    const all = trumps.length > 0 ? trumps : led;
    return all.reduce((best, c) => (strength(c, game) > strength(best, game) ? c : best));
  };

  forAll(
    'goes to the highest trump or else to the highest card of the suit led',
    [cards(1, 3), anyGame()],
    (trick, game) => {
      expect(trick[winningIndex(trick, game)]).toBe(taker(trick, game));
    },
  );

  forAll(
    'has one winner, which neither of the other two can beat',
    [cards(3, 3), anyGame()],
    (trick, game) => {
      const best = trick[winningIndex(trick, game)]!;
      for (const c of trick) if (c !== best) expect(beats(c, best, game)).toBe(false);
    },
  );

  forAll('stays with its winner unless the last card beats it', [cards(3, 3), anyGame()], (trick, game) => {
    const before = winningIndex(trick.slice(0, 2), game);
    expect(winningIndex(trick, game)).toBe(beats(trick[2]!, trick[before]!, game) ? 2 : before);
  });

  forAll('is worth the points of its cards, in any order', [cards(3, 3)], ([a, b, c]) => {
    expect(trickPoints([a!, b!, c!])).toBe(trickPoints([c!, a!, b!]));
  });
});

interface Turn {
  hand: Card[];
  trick: Card[];
  game: Game;
}
/** Somebody is to play a card: up to twelve in the hand, none, one or two on the table. */
const turn = (): fc.Arbitrary<Turn> =>
  fc.tuple(cards(1, 14), fc.nat({ max: 2 }), anyGame()).map(([cs, n, game]) => {
    const onTable = Math.min(n, cs.length - 1);
    return shown(
      { hand: cs.slice(onTable), trick: cs.slice(0, onTable), game },
      (t) =>
        `${GAME_NAME[game]}, ${cardsCode(t.trick) || 'nothing'} on the table, ${cardsCode(t.hand)} in the hand`,
    );
  });

describe('the cards that may be played', () => {
  forAll('are never none', [turn()], ({ hand, trick, game }) => legalCards(hand, trick, game).length > 0);

  forAll(
    'are the cards of the suit that was led, or all of them if there is none',
    [turn()],
    ({ hand, trick, game }) => {
      const legal = legalCards(hand, trick, game);
      const led = trick.length > 0 ? hand.filter((c) => leadOf(c, game) === leadOf(trick[0]!, game)) : [];
      expect(legal).toEqual(led.length > 0 ? led : hand);
    },
  );

  forAll('are exactly those that need no explanation', [turn()], ({ hand, trick, game }) => {
    const legal = legalCards(hand, trick, game);
    for (const c of DECK) expect(whyIllegal(c, hand, trick, game) === null).toBe(legal.includes(c));
  });

  forAll('are explained truly if they are refused', [turn()], ({ hand, trick, game }) => {
    for (const c of hand) {
      const why = whyIllegal(c, hand, trick, game);
      if (why === null) continue;
      expect(why.startsWith('Trump was led')).toBe(leadOf(trick[0]!, game) === TRUMP);
      expect(why.includes('A jack is a trump')).toBe(isJack(c) && game !== NULL);
    }
  });
});

describe('a sorted hand', () => {
  forAll(
    'has the same cards, whatever order they came in',
    [cards(), cards(32, 32), anyGame()],
    (hand, order, game) => {
      const sorted = sortHand(hand, game);
      expect(toMask(sorted)).toBe(toMask(hand));
      expect(sorted).toHaveLength(hand.length);
      expect(
        sortHand(
          order.filter((c) => hand.includes(c)),
          game,
        ),
      ).toEqual(sorted);
    },
  );

  forAll(
    'starts with the trumps and keeps every suit together, from high to low',
    [cards(), anyGame()],
    (hand, game) => {
      const sorted = sortHand(hand, game);
      const classes = sorted.map((c) => leadOf(c, game));
      if (classes.includes(TRUMP)) expect(classes[0]).toBe(TRUMP);
      expect(classes.filter((l, i) => l !== classes[i - 1])).toHaveLength(new Set(classes).size);
      sorted.slice(1).forEach((c, i) => {
        if (classes[i] === classes[i + 1]) expect(beats(sorted[i]!, c, game)).toBe(true);
      });
    },
  );
});

describe('a Null hand', () => {
  const nullGame = (hand: readonly Card[], rest: readonly Card[], leader: Seat): number => {
    load({
      game: NULL,
      declarer: 0,
      hands: [toMask(hand), toMask(rest.slice(0, 10)), toMask(rest.slice(10, 20))],
      leader,
      trick: [],
      points: 0,
    });
    return solve();
  };

  forAll(
    'without a hole survives every lead, wherever the other cards are',
    [cards(32, 32), fc.constantFrom<Seat>(1, 2)],
    (deck, leader) => {
      // Of random cards the ones that leave no hole: every suit from below, with at most as many gaps as cards.
      const hand: Card[] = [];
      for (const c of deck) if (hand.length < 10 && nullHoles([...hand, c]).length === 0) hand.push(c);
      fc.pre(hand.length === 10);
      expect(
        nullGame(
          hand,
          deck.filter((c) => !hand.includes(c)),
          leader,
        ),
      ).toBe(0);
    },
    { runs: 60 },
  );

  forAll(
    'with a hole is caught by a defender who leads and holds the rest of that suit',
    [cards(10, 10), cards(32, 32)],
    (hand, order) => {
      const [hole] = nullHoles(hand);
      fc.pre(hole !== undefined);
      const out = order.filter((c) => !hand.includes(c));
      const suit = out.filter((c) => suitOf(c) === suitOf(hole));
      expect(nullGame(hand, [...suit, ...out.filter((c) => !suit.includes(c))], 1)).toBe(1);
    },
    { runs: 60 },
  );

  forAll(
    'has a hole where the defenders hold more of the lower cards than the declarer, whatever lies in the skat',
    [cards(12, 12), fc.boolean()],
    (twelve, known) => {
      const [hand, skat] = [twelve.slice(0, 10), known ? twelve.slice(10) : []];
      const ranks = ['7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
      const isHole = (c: Card): boolean => {
        const name = cardCode(c);
        const lower = ranks
          .slice(0, ranks.indexOf(name.slice(1)))
          .map((r) => parseCard(name.slice(0, 1) + r));
        const mine = lower.filter((x) => hand.includes(x)).length;
        return lower.filter((x) => !hand.includes(x) && !skat.includes(x)).length > mine;
      };
      expect(new Set(nullHoles(hand, skat))).toEqual(new Set(hand.filter(isHole)));
    },
  );

  forAll('has no more holes when dangerous cards are in the skat', [cards(12, 12)], (twelve) => {
    const [hand, skat] = [twelve.slice(0, 10), twelve.slice(10)];
    for (const c of nullHoles(hand, skat)) expect(nullHoles(hand)).toContain(c);
  });

  forEvery('of one card is safe only with a seven', DECK, (c) => {
    expect(nullHoles([c])).toEqual(SUITS.some((s) => c === s * 8) ? [] : [c]);
  });
});
