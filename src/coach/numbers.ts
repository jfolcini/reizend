/** What the simulation says about cards in a game with a declarer, and how far it can be trusted. */
import type { PlayAdvice, PlayOption } from '../ai/types.ts';
import type { Card } from '../engine/index.ts';
import type { Found } from './reasons.ts';

/** A share as a whole number of 100. */
export const per100 = (x: number): number => Math.round(100 * x);

/**
 * How likely the deal is to be won after this card, for everybody to see: beside the bars, in the texts and in the exercises.
 * `win` counts layouts played with open cards and is right for comparing two cards; as a forecast it is too gloomy for the
 * declarer, so what is shown is `chance` if there is one.
 */
export const forecast = (o: PlayOption): number => o.chance ?? o.win;

/** How far two win rates may differ by chance alone, given the number of layouts looked at. */
export const noise = (samples: number): number =>
  samples > 0 ? Math.min(0.06, 0.3 / Math.sqrt(samples)) : 0.03;

/** Points that are worth a word: the difference between a queen and nothing. */
const SOME_POINTS = 3;

/** The simulation cannot tell these two apart, neither in the numbers it compares nor in those that are shown. */
const tied = (samples: number, x: PlayOption, y: PlayOption): boolean => {
  const slack = Math.max(0.015, noise(samples));
  return (
    Math.abs(x.win - y.win) <= slack &&
    Math.abs(forecast(x) - forecast(y)) <= slack &&
    Math.abs(x.points - y.points) < SOME_POINTS
  );
};

/** Every card does as well as any other. */
export const level = (a: PlayAdvice): boolean => {
  const [best, ...rest] = a.options;
  return (
    a.samples > 0 &&
    best !== undefined &&
    rest.every((o) => best.win - o.win < 0.015 && Math.abs(best.points - o.points) < 1.5)
  );
};

/** From this weight on a rule names the card that players would call the usual one. */
export const USUAL = 0.4;

/**
 * Puts the card in front that the coach recommends: the best one, or one that a rule speaks for if the simulation cannot tell
 * the two apart. A learner can use the rule again tomorrow.
 */
export function favorRules<P>(a: PlayAdvice, found: readonly Found<P>[]): PlayAdvice {
  const [top] = a.options;
  if (!top || found.some((f) => f.weight >= USUAL && f.hit.pro.includes(top.card))) return a;
  for (const f of found) {
    if (f.weight < USUAL) continue;
    const ruled = a.options.find((o) => f.hit.pro.includes(o.card));
    if (ruled && tied(a.samples, top, ruled)) return inFront(a, ruled);
  }
  return a;
}
export const inFront = (a: PlayAdvice, first: PlayOption): PlayAdvice => ({
  ...a,
  options: [first, ...a.options.filter((o) => o !== first)],
});

export const optionOf = (a: PlayAdvice, c: Card): PlayOption | undefined =>
  a.options.find((o) => o.card === c);
