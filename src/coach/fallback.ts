/** For positions no rule covers: what can be said about the best card all the same. */

import type { PlayAdvice, PlayOption } from '../ai/types.ts';
import type { Card } from '../engine/index.ts';
import { cap } from '../engine/index.ts';
import { compare, type Thought } from './compare.ts';
import { forecast, level, per100, USUAL } from './numbers.ts';
import { decided, stake } from './points.ts';
import { isNull, type Pos, sameCard } from './read.ts';
import type { Found } from './reasons.ts';
import { cards, lower, t } from './words.ts';

/** The best card, and the one to compare it with: the card that was played, or the best that is really another card. */
export function rivals(
  p: Pos,
  a: PlayAdvice,
  played?: Card,
): [PlayOption | undefined, PlayOption | undefined] {
  const best = a.options[0];
  return [
    best,
    a.options.find((o) =>
      played === undefined ? best && !sameCard(p, o.card, best.card) : o.card === played,
    ),
  ];
}

const thought = (id: string, text: string, ...think: string[]): Thought => ({ id, text, weight: 0.2, think });

/** What the simulation says about two cards, in one sentence, with the numbers that everybody sees. */
export function numbers(
  p: Pos,
  a: PlayAdvice,
  best: PlayOption,
  next: PlayOption | undefined,
): string | null {
  if (!a.samples || !next) return null;
  const [b, n] = [per100(forecast(best)), per100(forecast(next))];
  if (b - n < 2) {
    const more = Math.round(best.points - next.points);
    return !isNull(p) && more >= 2
      ? `In the simulation ${t(best.card)} and ${t(next.card)} win equally often, but ${t(best.card)} brings ${more} points more.`
      : `In the simulation ${t(best.card)} and ${t(next.card)} come out level.`;
  }
  return isNull(p) && !p.solo
    ? `In the simulation ${t(best.card)} breaks ${b} of 100 such games, ${t(next.card)} ${n}.`
    : `In the simulation ${t(best.card)} wins ${b} of 100 such deals, ${t(next.card)} ${n}.`;
}

/** The game is over but for the counting. */
function whenDecided(p: Pos, a: PlayAdvice): Thought | null {
  const state = decided(p);
  if (!state || (stake(p) !== 'nothing' && !level(a))) return null;
  const text =
    state === 'won'
      ? `${p.solo ? 'You have' : 'You two have'} your ${p.target}. Nothing can go wrong any more.`
      : `The ${p.solo ? 'defenders have' : 'declarer has'} enough. The game is gone, whatever you play.`;
  return thought(
    'nothing-at-stake',
    text,
    'Nothing left to play for in this deal. A good moment to guess who holds what.',
  );
}

const whenLevel = (a: PlayAdvice): Thought | null =>
  level(a)
    ? thought(
        'no-difference',
        'Any card will do here. They all come out the same.',
        'Does it matter which card I play? Not this time.',
      )
    : null;

/** A rule asks for another card, and the simulation sees a real difference. */
function exception(p: Pos, a: PlayAdvice, found: readonly Found<Pos>[]): Thought | null {
  const best = a.options[0]!;
  const usual = found.find((f) => f.weight >= USUAL && f.hit.pro.length && !f.hit.pro.includes(best.card));
  // The favored card that does best is the fair comparison.
  const o = usual && a.options.find(({ card }) => usual.hit.pro.includes(card));
  if (!usual || !o) return null;
  const [b, u] = [t(best.card), t(o.card)];
  const [x, y] = [per100(forecast(best)), per100(forecast(o))];
  const points = Math.round(best.points - o.points);
  const by =
    a.samples && x - y >= 2
      ? `: it wins ${x} of 100 such deals, ${u} ${y}`
      : a.samples && points >= 2 && !isNull(p)
        ? `: it brings about ${points} points more`
        : '';
  const why = compare(p, best.card, o.card);
  return thought(
    'exception',
    `${u} would be the usual card: ${lower(usual.maxim.rule)} This time ${b} is better${by}.${why ? ` ${why.text}` : ''}`,
    `My first idea is ${u}: ${lower(usual.maxim.rule)}`,
    why
      ? `But this time: ${lower(why.think[0]!)}`
      : `But this time ${b} does better. A rule is only right most of the time.`,
  );
}

/** Many equal cards and a few bad ones: then the news is what not to play. */
function avoid(a: PlayAdvice): Thought | null {
  const best = a.options[0]!;
  const bad = a.options.filter((o) => best.win - o.win >= 0.05).map((o) => o.card);
  const same = a.options.filter((o) => best.win - o.win < 0.015 && best.points - o.points < 2);
  if (!a.samples || !bad.length || bad.length > 3 || same.length < 3) return null;
  if (bad.length + same.length !== a.options.length) return null;
  return thought(
    'avoid',
    `Several cards do equally well here. Only ${cards(bad)} would be ${bad.length === 1 ? 'a mistake' : 'mistakes'}.`,
    `Which card must I not play? ${cap(cards(bad, 'or'))}. The others come out the same.`,
  );
}

/** The best thing to say about the first card of the advice, against the card that was played or the next best one. */
export function fallback(p: Pos, a: PlayAdvice, found: readonly Found<Pos>[], played?: Card): Thought {
  const [best, next] = rivals(p, a, played) as [PlayOption, PlayOption | undefined];
  const known =
    whenDecided(p, a) ??
    whenLevel(a) ??
    exception(p, a, found) ??
    (played === undefined ? avoid(a) : null) ??
    (next && compare(p, best.card, next.card));
  if (known) return known;
  const b = t(best.card);
  return thought(
    'numbers',
    numbers(p, a, best, next) ?? `No rule of thumb covers this. ${b} is a good guess.`,
    'No rule I know fits here, so I go through the cards one by one.',
    best.win < 0.005 ? `${b} is the best of what is left.` : `${b} leaves me the most ways to win.`,
  );
}
