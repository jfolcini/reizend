import { describe, expect, it } from 'vitest';
import { load, movesReaching, moveValues, type OpenPosition, reaches, solve } from '../src/ai/solver.ts';
import {
  beats,
  type Card,
  DECK,
  deal,
  fromMask,
  type Game,
  GRAND,
  leadOf,
  legalCards,
  NULL,
  parseCards,
  rng,
  type Seat,
  shuffled,
  sumPoints,
  toMask,
  trickPoints,
} from '../src/engine/index.ts';

/**
 * The reference: plain minimax over whole tricks, rules taken from the engine, no pruning, no tricks. It shares nothing
 * with the solver. Returns the final declarer points (Null: 1 if the declarer takes a trick), optionally after a given card.
 */
function reference(p: OpenPosition): (first?: Card) => number {
  const memo = new Map<string, number>();
  const better = DECK.map((a) => DECK.map((b) => beats(b, a, p.game)));
  const lead = DECK.map((c) => leadOf(c, p.game));
  const value = (hands: number[], leader: number, trick: Card[]): number => {
    if (trick.length === 3) {
      let w = 0;
      for (let i = 1; i < 3; i++) if (better[trick[w]!]![trick[i]!]) w = i;
      const seat = (leader + w) % 3;
      if (p.game === NULL) return seat === p.declarer ? 1 : value(hands, seat, []);
      return (seat === p.declarer ? trickPoints(trick) : 0) + value(hands, seat, []);
    }
    const seat = (leader + trick.length) % 3;
    if (hands[seat] === 0) return 0;
    const key = trick.length === 0 ? `${hands.join(' ')} ${leader}` : '';
    const known = key ? memo.get(key) : undefined;
    if (known !== undefined) return known;
    const max = (seat === p.declarer) !== (p.game === NULL);
    let cards = fromMask(hands[seat]!);
    const follow = trick.length ? cards.filter((c) => lead[c] === lead[trick[0]!]) : [];
    if (follow.length) cards = follow;
    let best = max ? -1 : 999;
    for (const c of cards) {
      const rest = [...hands];
      rest[seat]! &= ~(1 << c);
      const v = value(rest, leader, [...trick, c]);
      if (max ? v > best : v < best) best = v;
    }
    if (key) memo.set(key, best);
    return best;
  };
  return (first) => {
    const hands = [...p.hands];
    const trick = [...p.trick];
    if (first !== undefined) {
      hands[(p.leader + trick.length) % 3]! &= ~(1 << first);
      trick.push(first);
    }
    return (p.game === NULL ? 0 : p.points) + value(hands, p.leader, trick);
  };
}

/** `size` cards each, any game, any leader, with 0, 1 or 2 cards already on the table. */
function endgame(random: () => number, size: number, game: Game): OpenPosition {
  const d = shuffled(DECK, random);
  const hands = [d.slice(0, size), d.slice(size, 2 * size), d.slice(2 * size, 3 * size)];
  const leader = Math.floor(random() * 3) as Seat;
  const trick: Card[] = [];
  const onTable = Math.floor(random() * 3);
  for (let i = 0; i < onTable; i++) {
    const s = (leader + i) % 3;
    const legal = legalCards(hands[s]!, trick, game);
    const c = legal[Math.floor(random() * legal.length)]!;
    trick.push(c);
    hands[s] = hands[s]!.filter((x) => x !== c);
  }
  return {
    game,
    declarer: Math.floor(random() * 3) as Seat,
    hands: [toMask(hands[0]!), toMask(hands[1]!), toMask(hands[2]!)],
    leader,
    trick,
    points: Math.floor(random() * 40),
  };
}

function compare(p: OpenPosition, target: number): void {
  const ref = reference(p);
  const want = ref();
  const where = JSON.stringify(p);
  load(p);
  expect(solve(), where).toBe(want);
  load(p);
  expect(reaches(target), where).toBe(p.game === NULL ? want === 1 : want >= target);
  const seat = (p.leader + p.trick.length) % 3;
  const legal = legalCards(fromMask(p.hands[seat]!), p.trick, p.game);
  const values = new Int32Array(32).fill(-1);
  load(p);
  moveValues(values);
  load(p);
  const reaching = movesReaching(target);
  for (const c of DECK) {
    const v = legal.includes(c) ? ref(c) : -1;
    expect(values[c], `${where} card ${c}`).toBe(v);
    expect((reaching >>> c) & 1, `${where} card ${c}`).toBe(v >= (p.game === NULL ? 1 : target) ? 1 : 0);
  }
}

describe('open-card solver', () => {
  for (const [name, games] of [
    ['suit games', [0, 1, 2, 3]],
    ['Grand', [GRAND]],
    ['Null', [NULL]],
  ] as [string, Game[]][])
    it(`agrees with brute force in ${name}: values, bounds and every single card`, () => {
      const random = rng(4711 + games[0]!);
      for (const [size, count] of [
        [1, 40],
        [2, 250],
        [3, 350],
        [4, 350],
        [5, 40],
        [6, 4],
      ] as const)
        for (let i = 0; i < count; i++)
          compare(endgame(random, size, games[i % games.length]!), 1 + Math.floor(random() * 119));
    });

  it('knows when a side takes every trick', () => {
    const random = rng(99);
    for (let i = 0; i < 300; i++) {
      const p = { ...endgame(random, 3, (i % 5) as Game), points: 0 };
      // The reference with one point per card: all points means all tricks.
      const cards = 9;
      load(p, true);
      const all = reaches(cards);
      const ref = (hands: number[], leader: number, trick: Card[]): boolean => {
        if (trick.length === 3) {
          let w = 0;
          for (let k = 1; k < 3; k++) if (beats(trick[k]!, trick[w]!, p.game)) w = k;
          const seat = (leader + w) % 3;
          return seat === p.declarer && ref(hands, seat, []);
        }
        const seat = (leader + trick.length) % 3;
        if (hands[seat] === 0) return true;
        const out = legalCards(fromMask(hands[seat]!), trick, p.game).map((c) => {
          const rest = [...hands];
          rest[seat]! &= ~(1 << c);
          return ref(rest, leader, [...trick, c]);
        });
        return seat === p.declarer ? out.some(Boolean) : out.every(Boolean);
      };
      expect(all, JSON.stringify(p)).toBe(ref([...p.hands], p.leader, [...p.trick]));
    }
  });

  it('gives consistent answers on full deals', () => {
    for (let i = 0; i < 12; i++) {
      const d = deal(100 + i, 0);
      const p: OpenPosition = {
        game: (i % 5) as Game,
        declarer: (i % 3) as Seat,
        hands: [toMask(d.hands[0]), toMask(d.hands[1]), toMask(d.hands[2])],
        leader: 1,
        trick: [],
        points: sumPoints(d.skat),
      };
      load(p);
      const v = solve();
      load(p);
      expect(reaches(v)).toBe(true);
      expect(reaches(v + 1)).toBe(false);
      const values = new Int32Array(32).fill(-1);
      moveValues(values);
      const legal = d.hands[1].map((c) => values[c]!);
      expect(p.declarer === 1 ? Math.max(...legal) : Math.min(...legal)).toBe(v);
    }
  });

  it('plays a watertight Null safely and finds the hole in a leaky one', () => {
    const position = (declarer: string, left: string, right: string): OpenPosition => ({
      game: NULL,
      declarer: 0,
      hands: [toMask(parseCards(declarer)), toMask(parseCards(left)), toMask(parseCards(right))],
      leader: 1,
      trick: [],
      points: 0,
    });
    load(position('H7 H9 HJ', 'H8 H10 HQ', 'S7 S8 S9'));
    expect(solve()).toBe(0);
    // A lone eight is lost to the seven when the other defender cannot help out.
    load(position('H8 S7 S9', 'H7 S8 S10', 'D7 D8 D9'));
    expect(solve()).toBe(1);
  });
});
