/** What comes of a position if everybody sees all cards and nobody errs, found by trying everything. Slow, and too simple to be wrong. */
import type { OpenPosition } from '../../src/ai/solver.ts';
import { type Card, fromMask, legalCards, NULL, sumPoints, winningIndex } from '../../src/engine/index.ts';

/** Final points of the declarer. In Null: 1 if the declarer has to take a trick, 0 if not. */
export function bruteForce(p: OpenPosition): number {
  const isNull = p.game === NULL;
  const known = new Map<string, number>();
  /** Points still to come for the declarer. */
  const rest = (hands: readonly Card[][], leader: number, trick: readonly Card[]): number => {
    if (trick.length === 3) {
      const winner = (leader + winningIndex(trick, p.game)) % 3;
      if (isNull) return winner === p.declarer ? 1 : rest(hands, winner, []);
      return (winner === p.declarer ? sumPoints(trick) : 0) + rest(hands, winner, []);
    }
    const seat = (leader + trick.length) % 3;
    const hand = hands[seat]!;
    if (hand.length === 0) return 0;
    const key = `${hands.join('|')} ${leader} ${trick.join()}`;
    const before = known.get(key);
    if (before !== undefined) return before;
    const values = legalCards(hand, trick, p.game).map((c) =>
      rest(
        hands.map((h, s) => (s === seat ? h.filter((x) => x !== c) : h)),
        leader,
        [...trick, c],
      ),
    );
    // The declarer wants points, except in Null.
    const best = (seat === p.declarer) !== isNull ? Math.max(...values) : Math.min(...values);
    known.set(key, best);
    return best;
  };
  return (isNull ? 0 : p.points) + rest([...p.hands].map(fromMask), p.leader, p.trick);
}
