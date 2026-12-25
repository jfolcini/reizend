/**
 * Two cards that no rule tells apart still differ in something: who gets the trick, what it costs, what stays in the hand.
 * This file says in what. For a Ramsch see ramschContrast.ts.
 */
import type { PlayAdvice } from '../ai/types.ts';
import { type Card, isJack, pointsOf, suitOf } from '../engine/index.ts';
import { aceOf, isGuard, lineOf, looseTen, tenOf } from './judge.ts';
import { keyCard, keyText, keyThoughts, LAYOUT_DEPTH } from './layouts.ts';
import { optionOf } from './numbers.ts';
import { outlook } from './outlook.ts';
import { after, isBoss, isNull, isTrumpCard, type Pos, sameCard } from './read.ts';
import type { Reason } from './types.ts';
import { howOften, odds, onlyOdds, pts, suitName, suitOne, t } from './words.ts';

/** A reason with the thoughts that go with it. */
export interface Thought extends Reason {
  think: string[];
}

/** A difference in chance, or in points, that is worth a sentence. */
const CLEAR = 0.1;
const SOME = 2;

const oddsOfTrick = (p: Pos, b: Card, x: Card): Thought | null => {
  const [mine, other] = [outlook(p, b).ours, outlook(p, x).ours];
  if (mine - other < CLEAR) return null;
  const goes = (u: number, often = odds(u)): string =>
    howOften(u, 'goes', p.solo ? 'to you' : 'to your side', often);
  const lost = after(p, x).lost;
  const [card, rival] = [t(b), t(x)];
  const text = after(p, b).sure
    ? `${card} wins this trick for certain. ${lost ? `${rival} gives it away` : `With ${rival} it ${goes(other, onlyOdds(other))}`}.`
    : `With ${card} this trick ${goes(mine)}, with ${rival} ${lost ? 'never' : odds(other) === odds(mine) ? 'less often' : odds(other)}.`;
  return {
    id: 'better-odds',
    text,
    weight: 0.2,
    think: [`Which card gets ${p.solo ? 'me' : 'us'} this trick more often? ${card} rather than ${rival}.`],
  };
};

/** The trick goes the same way with both, and one brings more or gives less. */
const pointsOfTrick = (p: Pos, b: Card, x: Card): Thought | null => {
  const [mine, other] = [outlook(p, b), outlook(p, x)];
  if (mine.points - other.points < SOME) return null;
  const [n, m] = [pointsOf(b), pointsOf(x)];
  const them = p.solo ? 'The defenders' : 'The declarer';
  const thought = (text: string, think: string): Thought => ({
    id: 'cheaper',
    text,
    weight: 0.2,
    think: [think],
  });
  if (n > m && mine.ours >= 0.5) {
    const sure = after(p, b).sure && after(p, x).sure;
    return thought(
      `${p.solo ? 'You' : 'Your side'} ${sure ? 'get' : 'probably get'}${p.solo ? '' : 's'} this trick either way. ${t(b)} brings ${n} points along, ${t(x)} ${m ? `only ${m}` : 'none'}.`,
      `This trick is ${sure ? '' : 'probably '}${p.solo ? 'mine' : 'ours'} with either card. Then the one with more points: ${t(b)}.`,
    );
  }
  if (n < m && mine.ours < 0.5)
    return thought(
      `${them} probably get${p.solo ? '' : 's'} this trick either way. ${t(x)} gives ${m} points away, ${t(b)} ${n ? `only ${n}` : 'none'}.`,
      `This trick probably goes to ${p.solo ? 'them' : 'the declarer'}. Then as little as possible: ${t(b)}.`,
    );
  return null;
};

/** What the other card could still do. */
const whatStays = (p: Pos, b: Card, x: Card): Thought | null => {
  const keep = (reason: string, think: string): Thought => ({
    id: 'keeps-more',
    text: `Keep ${t(x)}: ${reason}. ${t(b)} you can spare.`,
    weight: 0.2,
    think: [`What do I need later? ${think} So ${t(b)} goes.`],
  });
  if (after(p, b).mine !== after(p, x).mine) return null;
  if (isJack(x) && !isJack(b)) return keep('a jack can still take a trick', `${t(x)}, for a better trick.`);
  if (isTrumpCard(p, x) && !isTrumpCard(p, b))
    return keep('a trump can still take a trick', `My trump ${t(x)}.`);
  if (isGuard(p, x))
    return keep(
      `it guards ${t(tenOf(x))} as long as ${t(aceOf(x))} is out`,
      `${t(x)}, or ${t(tenOf(x))} stands alone.`,
    );
  if (isBoss(p, x) && !isBoss(p, b) && lineOf(p, x).out.length)
    return keep(
      'nothing out there beats it, so it can still win a trick',
      `${t(x)}, the highest ${suitOne(suitOf(x))} left.`,
    );
  return null;
};

/** What speaks for getting rid of the better card. */
const whatGoes = (p: Pos, b: Card, x: Card): Thought | null => {
  if (p.turn === 0 || isTrumpCard(p, b) || after(p, b).mine || after(p, x).mine) return null;
  const line = lineOf(p, b);
  if (looseTen(p, b) && !looseTen(p, x))
    return {
      id: 'loose-ten',
      text: `${t(aceOf(b))} is still out and would catch ${t(b)} later. ${t(x)} is in no danger.`,
      weight: 0.2,
      think: [`Which of the two would I lose later? ${t(b)}, to ${t(aceOf(b))}.`],
    };
  if (line.mine.length === 1 && p.trumps.length && !p.mustFollow && lineOf(p, x).mine.length > 1)
    return {
      id: 'last-of-the-suit',
      text: `${t(b)} is your only ${suitOne(line.suit)}. Without it you can trump ${suitName(line.suit)}.`,
      weight: 0.2,
      think: [`${t(b)} stands alone. If it goes, I can trump ${suitName(line.suit)}.`],
    };
  return null;
};

/** On lead: a card that costs points if it is beaten, and one that does not. */
const whatIsAtRisk = (p: Pos, b: Card, x: Card): Thought | null => {
  if (p.turn !== 0 || isTrumpCard(p, x) || isBoss(p, x) || pointsOf(x) - pointsOf(b) < SOME) return null;
  return {
    id: 'less-at-risk',
    text: `${t(x)} can be beaten, and then ${pts(pointsOf(x))} of your own are gone. ${t(b)} risks ${pointsOf(b) ? `only ${pointsOf(b)}` : 'nothing'}.`,
    weight: 0.2,
    think: [
      `What do I lose if somebody beats it? ${pts(pointsOf(x))} with ${t(x)}, ${pts(pointsOf(b))} with ${t(b)}.`,
    ],
  };
};

/** The first difference that speaks for one card and against another. */
export function compare(p: Pos, better: Card, other: Card): Thought | null {
  if (isNull(p) || sameCard(p, better, other)) return null;
  for (const test of [oddsOfTrick, pointsOfTrick, whatStays, whatGoes, whatIsAtRisk]) {
    const found = test(p, better, other);
    if (found) return found;
  }
  return null;
}

/** Near the end: the hidden card that decides between two of mine, if the simulation sees a real difference. */
export function deciding(p: Pos, a: PlayAdvice, best: Card, other: Card): Thought | null {
  if (!a.samples || p.left > LAYOUT_DEPTH || sameCard(p, best, other)) return null;
  const [x, y] = [optionOf(a, best), optionOf(a, other)];
  if (!x || !y || x.win - y.win < 0.05) return null;
  const key = keyCard(p, best, other);
  return (
    key && {
      id: 'layout-decides',
      text: keyText(p, key, best, other),
      weight: 0.45,
      think: keyThoughts(p, key, best),
    }
  );
}
