/** The bare table of the Ramsch simulation against the engine: same rules, same scores, same endings. */
import { describe, expect, it } from 'vitest';
import * as T from '../src/ai/ramschTable.ts';
import {
  type Card,
  cardText,
  fromMask,
  type GameState,
  legalCards,
  pointsOf,
  RAMSCH,
  rng,
  type Seat,
  settleRamsch,
  type Trick,
  toAct,
  winningIndex,
} from '../src/engine/index.ts';
import { layOut, playCard, playedDown, ramschDeal, SEATS } from './helpers/ramsch.ts';

describe('the bare table', () => {
  it('knows the same legal cards, winners, points and scores as the engine', () => {
    const random = rng(41);
    for (let seed = 0; seed < 250; seed++) {
      let g = ramschDeal(seed);
      layOut(g);
      while (g.phase === 'play') {
        const seat = toAct(g)!;
        const cards = legalCards(g.hands[seat], g.trick, RAMSCH);
        expect(T.toMove()).toBe(seat);
        expect(fromMask(T.legal())).toEqual([...cards].sort((a, b) => a - b));
        const card = cards[Math.floor(random() * cards.length)]!;
        T.put(card);
        g = playCard(g, card);
      }
      const result = g.ramsch!.result!;
      expect([...T.points], `deal ${seed}`).toEqual(result.points);
      expect(
        SEATS.map((s) => T.scoreOf(T.sheet(), s)),
        `deal ${seed}`,
      ).toEqual(result.scores);
    }
  });

  it('settles every split of the 120 points as the engine does, ties and hands without a trick included', () => {
    // Who took how many tricks matters only for a march and for players without any.
    const shares: [number, number, number][] = [
      [4, 3, 3],
      [5, 5, 0],
      [0, 1, 9],
      [10, 0, 0],
      [0, 0, 10],
    ];
    for (const share of shares)
      for (let a = 0; a <= 120; a++)
        for (let b = 0; a + b <= 120; b++) {
          const points = [a, b, 120 - a - b] as const;
          if (SEATS.some((s) => share[s] === 0 && points[s] > 0)) continue;
          T.points.set(points);
          T.tricks.set(share);
          // All points of a seat in its first trick, the rest worth nothing.
          const tricks = SEATS.flatMap((winner) =>
            Array.from(
              { length: share[winner] },
              (_, i): Trick => ({
                leader: winner,
                cards: [],
                winner,
                points: i === 0 ? points[winner] : 0,
              }),
            ),
          );
          const { scores } = settleRamsch(tricks, [], 0);
          expect(
            SEATS.map((s) => T.scoreOf(T.sheet(), s)),
            `${points.join(' ')} points in ${share.join(' ')} tricks`,
          ).toEqual(scores);
        }
  });

  it('counts the own score against the average of the two others', () => {
    // 60, 40 and 20 points: the first one pays, which is worth 30 points each to the others.
    T.points.set([60, 40, 20]);
    T.tricks.set([3, 3, 4]);
    expect(SEATS.map((s) => T.relative(T.sheet(), s) / 2)).toEqual([-60, 30, 30]);
  });

  it('goes back to the last save, also several steps deep', () => {
    const g = playedDown(ramschDeal(7), 6, rng(7));
    layOut(g);
    const picture = (): string => JSON.stringify([T.hands, T.points, T.tricks, T.at].map((x) => [...x]));
    const before = picture();
    T.save();
    T.put(T.lowest(T.legal()));
    const middle = picture();
    T.save();
    for (let i = 0; i < 7; i++) T.put(T.highest(T.legal()));
    expect(picture()).not.toBe(middle);
    T.restore();
    expect(picture()).toBe(middle);
    T.restore();
    expect(picture()).toBe(before);
  });

  it('tries only one of several equal cards, and never drops one that is different', () => {
    const random = rng(3);
    for (let seed = 0; seed < 150; seed++) {
      const g = playedDown(ramschDeal(seed), 2 + (seed % 9), random);
      layOut(g);
      const all = T.legal();
      const some = T.distinct(all);
      expect(some & ~all).toBe(0);
      const alive = [...g.hands.flat(), ...g.skat, ...g.trick];
      for (const c of fromMask(all & ~some)) {
        // The next lower card still around is ours, worth the same, and stands for both.
        const lane = (x: Card): number => ((x & 7) === 7 ? 4 : x >> 3);
        const next = Math.max(...alive.filter((x) => lane(x) === lane(c) && x < c));
        expect(fromMask(all), `deal ${seed}: ${cardText(c)}`).toContain(next);
        expect(pointsOf(next)).toBe(pointsOf(c));
      }
    }
  });
});

/** The same question with nothing but the rules of the engine: everything is tried, nothing is skipped. */
function reference(g: GameState, me: Seat, friends: boolean): boolean {
  const go = (
    hands: readonly (readonly Card[])[],
    leader: Seat,
    trick: readonly Card[],
    tricks: Trick[],
  ): boolean => {
    if (trick.length === 3) {
      const winner = ((leader + winningIndex(trick, RAMSCH)) % 3) as Seat;
      const points = trick.reduce((sum, c) => sum + pointsOf(c), 0);
      return go(hands, winner, [], [...tricks, { leader, cards: [...trick], winner, points }]);
    }
    const seat = ((leader + trick.length) % 3) as Seat;
    const hand = hands[seat]!;
    if (hand.length === 0) return settleRamsch(tricks, g.skat, 0).scores[me] >= 0;
    const results = legalCards(hand, trick, RAMSCH).map((c) =>
      go(
        hands.map((h, s) => (s === seat ? h.filter((x) => x !== c) : h)),
        leader,
        [...trick, c],
        tricks,
      ),
    );
    return friends || seat === me ? results.includes(true) : !results.includes(false);
  };
  return go(g.hands, g.leader, g.trick, g.tricks);
}

describe('the search for the last cards', () => {
  it('agrees with trying everything: safe against any play, and lost whatever anybody does', () => {
    const random = rng(2);
    const seen = { safe: 0, lost: 0, open: 0 };
    for (let seed = 0; seed < 180; seed++) {
      const g = playedDown(ramschDeal(1000 + seed), 2 + (seed % 2), random);
      for (const me of SEATS) {
        layOut(g);
        const safe = T.getsAway(me, false);
        const hope = T.getsAway(me, true);
        expect(safe, `deal ${1000 + seed}, seat ${me}, against`).toBe(reference(g, me, false));
        expect(hope, `deal ${1000 + seed}, seat ${me}, with help`).toBe(reference(g, me, true));
        seen[safe ? 'safe' : hope ? 'open' : 'lost']++;
      }
    }
    for (const n of Object.values(seen)) expect(n).toBeGreaterThan(20);
  });
});
