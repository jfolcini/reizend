import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { openValues } from '../../src/ai/direct.ts';
import { load, movesReaching, moveValues, type OpenPosition, reaches, solve } from '../../src/ai/solver.ts';
import {
  apply,
  type Card,
  card,
  cardsCode,
  DECK,
  deal,
  fromMask,
  GAME_NAME,
  type Game,
  type GameState,
  GRAND,
  isJack,
  legalCards,
  NULL,
  pointsBySide,
  rankOf,
  type Suit,
  suitOf,
  sumPoints,
  toAct,
  toMask,
} from '../../src/engine/index.ts';
import { anyGame, DECLARED, decks, played, SEATS, seats, TRUMP_GAMES } from './arbitraries.ts';
import { bruteForce } from './bruteforce.ts';
import { forAll, shown } from './property.ts';

const inWords = (p: OpenPosition): string =>
  `${GAME_NAME[p.game]}, ${SEATS.map((s) => `${s}${s === p.declarer ? ' alone' : ''}: ${cardsCode(fromMask(p.hands[s]))}`).join(' | ')}, ` +
  `${p.leader} leads ${cardsCode(p.trick) || 'now'}, ${p.points} points before`;

/** The end of a deal: up to `most` cards for everybody, in any game, up to two of them on the table already. */
const endings = (most: number, games: readonly Game[] = DECLARED): fc.Arbitrary<OpenPosition> =>
  fc
    .tuple(
      decks(),
      fc.integer({ min: 1, max: most }),
      anyGame(games),
      seats(),
      seats(),
      fc.array(fc.nat({ max: 99 }), { maxLength: 2 }),
      fc.nat({ max: 60 }),
    )
    .map(([deck, size, game, declarer, leader, plays, points]) => {
      const hands = SEATS.map((s) => deck.slice(s * size, (s + 1) * size));
      const trick: Card[] = [];
      for (const n of plays) {
        const seat = (leader + trick.length) % 3;
        const legal = legalCards(hands[seat]!, trick, game);
        const c = legal[n % legal.length]!;
        hands[seat] = hands[seat]!.filter((x) => x !== c);
        trick.push(c);
      }
      const masks = hands.map(toMask) as [number, number, number];
      return shown({ game, declarer, hands: masks, leader, trick, points }, inWords);
    });

const worthOf = (p: OpenPosition): number => {
  load(p);
  return solve();
};
/** The value after each legal card, and -1 for every other card. */
const worthOfEach = (p: OpenPosition): Int32Array => {
  const out = new Int32Array(32).fill(-1);
  load(p);
  moveValues(out);
  return out;
};
const legalIn = (p: OpenPosition): Card[] =>
  legalCards(fromMask(p.hands[(p.leader + p.trick.length) % 3]!), p.trick, p.game);
/** Every number of points a question can be about. */
const TARGETS = Array.from({ length: 122 }, (_, i) => i);

describe('the open-card solver', () => {
  forAll(
    'finds what trying everything finds',
    [endings(4)],
    (p) => {
      expect(worthOf(p)).toBe(bruteForce(p));
    },
    { runs: 300 },
  );

  forAll(
    'answers "can the declarer still get that many?" with yes up to the value, and no from there on',
    [endings(5)],
    (p) => {
      const value = worthOf(p);
      load(p);
      const answers = TARGETS.map(reaches);
      expect(answers).toEqual(TARGETS.map((t) => (p.game === NULL ? value === 1 : t <= value)));
    },
  );

  forAll(
    'gives every legal card a value and no other card, and the best of them is that of the position',
    [endings(5)],
    (p) => {
      const values = worthOfEach(p);
      const legal = legalIn(p);
      expect(DECK.filter((c) => values[c]! >= 0)).toEqual([...legal].sort((a, b) => a - b));
      const all = legal.map((c) => values[c]!);
      const declarers = (p.leader + p.trick.length) % 3 === p.declarer;
      expect(worthOf(p)).toBe(declarers !== (p.game === NULL) ? Math.max(...all) : Math.min(...all));
    },
  );

  forAll(
    'names exactly the cards after which a number of points can still be reached',
    [endings(5), fc.nat({ max: 121 })],
    (p, target) => {
      const values = worthOfEach(p);
      load(p);
      const enough = DECK.filter((c) => values[c]! >= (p.game === NULL ? 1 : target));
      expect(fromMask(movesReaching(target))).toEqual(
        p.game === NULL || target > p.points ? enough : legalIn(p).sort((a, b) => a - b),
      );
    },
  );

  forAll(
    'adds what the declarer has already won, and never promises more than there is',
    [endings(6, TRUMP_GAMES), fc.nat({ max: 60 })],
    (p, more) => {
      const value = worthOf(p);
      const left = sumPoints([...[...p.hands].flatMap(fromMask), ...p.trick]);
      expect(value).toBeGreaterThanOrEqual(p.points);
      expect(value).toBeLessThanOrEqual(p.points + left);
      expect(worthOf({ ...p, points: p.points + more })).toBe(value + more);
    },
  );

  /** Other names for the suits. The jacks keep theirs, except in Null: between them the suit decides who is higher. */
  const renamed = (p: OpenPosition, names: readonly Suit[]): OpenPosition => {
    const name = (c: Card): Card => (isJack(c) && p.game !== NULL ? c : card(names[suitOf(c)]!, rankOf(c)));
    const masks = [...p.hands].map((h) => toMask(fromMask(h).map(name))) as [number, number, number];
    const game = p.game < GRAND ? (names[p.game]! as Game) : p.game;
    return { ...p, game, hands: masks, trick: p.trick.map(name) };
  };
  const newNames = fc.shuffledSubarray<Suit>([0, 1, 2, 3], { minLength: 4, maxLength: 4 });
  forAll('does not care what the suits are called', [endings(7), newNames], (p, suits) => {
    expect(worthOf(renamed(p, suits))).toBe(worthOf(p));
  });

  forAll('does not mix up what it has looked at before', [endings(6), endings(6)], (p, q) => {
    const [first, second] = [worthOf(p), worthOf(q)];
    expect([worthOf(q), worthOf(p), worthOf(q)]).toEqual([second, first, second]);
  });

  it('still knows right from wrong when its memory has been wiped after some eight thousand positions', () => {
    const d = deal(4711, 0);
    const p: OpenPosition = {
      game: GRAND,
      declarer: 1,
      hands: [toMask(d.hands[0].slice(5)), toMask(d.hands[1].slice(5)), toMask(d.hands[2].slice(5))],
      leader: 0,
      trick: [],
      points: 0,
    };
    const value = worthOf(p);
    for (let i = 0; i < 8200; i++) {
      load(p);
      if (i > 8100) expect(solve()).toBe(value);
    }
  });
});

describe('a real position, up to full hands,', () => {
  /** What the declarer ends up with. In Null: 1 for a trick, 0 for none. */
  const outcome = (g: GameState): number => {
    const { game } = g.contract!;
    if (g.phase === 'done') return game === NULL ? Number(!g.result!.won) : g.result!.declarerPoints;
    return worthOf({
      game,
      declarer: g.declarer!,
      hands: g.hands.map(toMask) as [number, number, number],
      leader: g.leader,
      trick: g.trick,
      points: pointsBySide(g).declarer + sumPoints(g.skat),
    });
  };
  const alone = () => played({ auction: 'alone', stop: 'play', sense: true, jumps: false });

  forAll(
    'is worth what the best card makes of it, and every card what comes after it',
    [alone()],
    ({ game: g }) => {
      const values = openValues(g);
      expect(values.map((v) => v.card)).toEqual(
        [...legalCards(g.hands[toAct(g)!], g.trick, g.contract!.game)].sort((a, b) => a - b),
      );
      for (const v of values)
        expect(outcome(apply(g, { type: 'play', card: v.card }))).toBe(v.declarerPoints);
      const all = values.map((v) => v.declarerPoints);
      const wantsMore = (toAct(g) === g.declarer) !== (g.contract!.game === NULL);
      expect(outcome(g)).toBe(wantsMore ? Math.max(...all) : Math.min(...all));
    },
    { runs: 15 },
  );
});
