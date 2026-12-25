/** Before a Schieberamsch: look at the skat or shove it on, and which two cards to hand on. */
import type { PushAdvice } from '../ai/types.ts';
import {
  type Action,
  type Card,
  forehand,
  isFull,
  isJack,
  nextSeat,
  type Pair,
  RAMSCH,
  sortHand,
  suitOf,
  sumPoints,
  type View,
} from '../engine/index.ts';
import type { CoachNote, MoveReview, Names, Reason } from './types.ts';
import { cap, cards, list, pts, seated, suitName } from './words.ts';

const isLast = (v: View): boolean => v.seat === v.dealer;
const looked = (v: View): boolean => v.hand.length > 10;
const samePair = (a: Pair, b: Pair): boolean => a.every((c) => b.includes(c));
const ordered = (cs: readonly Card[]): Card[] => sortHand(cs, RAMSCH);
const plain = (cs: readonly Card[], s: number): Card[] => cs.filter((c) => suitOf(c) === s && !isJack(c));

export function pushFacts(v: View, names?: Names): string[] {
  const out = [
    '*Schieberamsch*: everybody may pick up the skat once and hand on two cards. Jacks stay in your hand.',
  ];
  if (v.shoved.length)
    out.push(
      `${cap(list(v.shoved.map((s) => seated(names, v.seat, s))))} handed the skat on without looking: the deal counts ${v.shoved.length === 1 ? 'double' : 'four times'}.`,
    );
  out.push(
    isLast(v)
      ? 'You are the last. What you hand on becomes the skat, and it goes to whoever takes the last trick.'
      : `${cap(seated(names, v.seat, nextSeat(v.seat)))} gets what you hand on${v.seat === forehand(v.dealer) ? ', and two more exchanges follow' : ' and exchanges once more'}.`,
  );
  const fulls = ordered(v.hand.filter(isFull));
  out.push(
    fulls.length
      ? `Aces and tens in your hand: ${cards(fulls)}, ${sumPoints(fulls)} points.`
      : 'You hold no ace and no ten.',
  );
  const jacks = ordered(v.hand.filter(isJack));
  out.push(jacks.length ? `Your jacks: ${cards(jacks)}.` : 'You hold no jack.');
  return out;
}

/** What handing on these two cards does for the hand. */
function pairReasons(v: View, pair: Pair, names?: Names): Reason[] {
  const out: Reason[] = [];
  const away = ordered(pair);
  const fulls = away.filter(isFull);
  if (fulls.length)
    out.push({
      id: 'push-fulls',
      text: `${cards(fulls)} ${fulls.length === 1 ? 'is' : 'are'} ballast in a Ramsch: ${sumPoints(fulls)} points that would sooner or later end up in your own tricks.`,
      weight: 0.8,
    });
  const emptied = [3, 2, 1, 0].filter(
    (s) => plain(pair, s).length > 0 && plain(v.hand, s).length === plain(pair, s).length,
  );
  if (emptied.length)
    out.push({
      id: 'push-empty-a-suit',
      text: `That leaves you without ${list(emptied.map((s) => suitName(s as 0)))}. Every time somebody leads ${emptied.length === 1 ? 'one' : 'those'}, you can throw a dangerous card away.`,
      weight: 0.7,
    });
  out.push(
    isLast(v)
      ? {
          id: 'push-to-the-skat',
          text: `These two become the skat, ${pts(sumPoints(pair))}, and go to whoever takes the last trick.`,
          weight: 0.5,
        }
      : {
          id: 'push-to-the-next',
          text: `${cap(seated(names, v.seat, nextSeat(v.seat)))} has to find a place for them.`,
          weight: 0.4,
        },
  );
  return out;
}

export function explainPush(v: View, advice: PushAdvice, names?: Names): CoachNote {
  const best = advice.options[0];
  if (looked(v) && best) {
    const away = ordered(best.cards);
    const reasons = pairReasons(v, best.cards, names).sort((a, b) => b.weight - a.weight);
    return {
      headline: `Hand on ${cards(away)}`,
      reasons,
      thinking: [
        'Which cards take tricks later, and which cost most when they do?',
        `${cards(away)} would hurt me most, so they go.`,
      ],
    };
  }
  const fulls = ordered(v.hand.filter(isFull));
  if (advice.look)
    return {
      headline: 'Pick up the skat and hand on two cards',
      reasons: [
        {
          id: 'push-look',
          text: fulls.length
            ? `You hold ${cards(fulls)}. Looking lets you hand on two of your worst cards, and shoving would double the deal on top.`
            : 'Two more cards to choose from, and the two worst go on. Shoving unseen would double the deal.',
          weight: 0.7,
        },
      ],
      thinking: [
        'Is my hand so harmless that I want this deal to count double? No.',
        'Then I look, and my two worst cards go on.',
      ],
    };
  return {
    headline: 'Shove it on without looking',
    reasons: [
      {
        id: 'push-shove',
        text: 'Your cards are low enough to stay out of trouble as they are. Handing the skat on unseen, *schieben*, doubles the deal, and somebody else will probably pay for it.',
        weight: 0.7,
      },
    ],
    thinking: ['What could I improve? Hardly anything.', 'Then the deal may count double.'],
  };
}

export function reviewPush(v: View, action: Action, advice: PushAdvice, names?: Names): MoveReview {
  const base = { lost: 0, lostPoints: 0 };
  if (action.type === 'push') {
    const best = advice.options[0];
    const mine = advice.options.find((o) => samePair(o.cards, action.cards));
    if (!best || !mine)
      return { ...base, verdict: 'good', text: `${cards(ordered(action.cards))} may go.`, reasons: [] };
    const gap = Math.max(0, best.expected - mine.expected);
    const same = samePair(best.cards, mine.cards);
    const verdict = same
      ? 'best'
      : gap <= 1.5
        ? 'good'
        : gap <= 5
          ? 'slip'
          : gap <= 12
            ? 'mistake'
            : 'blunder';
    const reasons = pairReasons(v, same || verdict === 'good' ? mine.cards : best.cards, names);
    const lost = Math.max(0, best.win - mine.win);
    if (verdict === 'best' || verdict === 'good')
      return {
        ...base,
        lost,
        verdict,
        text: `${verdict === 'best' ? 'Right.' : 'Good enough.'} ${reasons[0]!.text}`,
        reasons,
      };
    return {
      ...base,
      lost,
      verdict,
      text: `Better was ${cards(ordered(best.cards))}. ${reasons[0]!.text}`,
      reasons,
      broke: ['ramsch-push'],
    };
  }
  const did = action.type === 'pickup';
  const right = did === advice.look;
  const reasons = explainPush(v, advice, names).reasons;
  return {
    ...base,
    verdict: right ? 'best' : did ? 'good' : 'slip',
    text: right
      ? `Right. ${reasons[0]?.text ?? ''}`.trim()
      : did
        ? 'Fine. Your hand was good enough to shove, but looking costs nothing.'
        : 'Shoving doubles the deal, and this hand is one of those that pay. Looking would have let you hand on two bad cards.',
    reasons,
  };
}
