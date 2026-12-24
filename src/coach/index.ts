/**
 * The coach. Placeholder implementation so that the screens can be built; the real one replaces the
 * bodies, not the signatures.
 */
import type { BidAdvice, DeclareAdvice, PlayAdvice } from '../ai/types.ts';
import { type Card, type Contract, cardText, GAME_NAME, knowledge, type View } from '../engine/index.ts';
import type { CoachNote, MoveReview } from './types.ts';

export * from './types.ts';

/** What the player should have in mind right now, as short facts: trumps out, points, who sits where. */
export function situation(v: View): string[] {
  const k = knowledge(v);
  return [
    `Trumps still out: **${k.trumpsOut.length}**`,
    `Your side has **${v.seat === v.declarer ? k.declarerPoints : k.defenderPoints}** points in tricks`,
  ];
}

export function explainPlay(_v: View, advice: PlayAdvice): CoachNote {
  return { headline: cardText(advice.options[0]!.card), reasons: [], thinking: [] };
}

export function reviewPlay(_v: View, chosen: Card, advice: PlayAdvice): MoveReview {
  const best = advice.options[0]!;
  const mine = advice.options.find((o) => o.card === chosen) ?? best;
  const lost = Math.max(0, best.win - mine.win);
  return {
    verdict:
      chosen === best.card
        ? 'best'
        : lost < 0.03
          ? 'good'
          : lost < 0.1
            ? 'slip'
            : lost < 0.25
              ? 'mistake'
              : 'blunder',
    lost,
    lostPoints: Math.max(0, best.points - mine.points),
    text: chosen === best.card ? 'That is the card.' : `${cardText(best.card)} was stronger.`,
    better: best.card,
    reasons: [],
  };
}

export function explainBid(_v: View, advice: BidAdvice): CoachNote {
  return { headline: advice.limit ? `Up to ${advice.limit}` : 'Pass', reasons: [], thinking: [] };
}

export function explainDeclare(_v: View, advice: DeclareAdvice): CoachNote {
  const best = advice.options[0]!;
  return { headline: `${GAME_NAME[best.contract.game]}`, reasons: [], thinking: [] };
}

export function reviewDeclare(
  _v: View,
  _chosen: { contract: Contract; discard: [Card, Card] | null },
  advice: DeclareAdvice,
): MoveReview {
  return {
    verdict: 'good',
    lost: 0,
    lostPoints: 0,
    text: `The coach prefers ${GAME_NAME[advice.options[0]!.contract.game]}.`,
    reasons: [],
  };
}
