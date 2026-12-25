/** Brings the maxims and the simulation together: which card to recommend, and why. What was wrong with a card: review.ts. */

import type { PlayAdvice } from '../ai/types.ts';
import type { Card, View } from '../engine/index.ts';
import { cap } from '../engine/index.ts';
import {
  bringItHome,
  bringPoints,
  cashWinners,
  cheapOnLost,
  clearSuit,
  enoughToWin,
  forceOutAce,
  guardTen,
  keepUseful,
  lowestEqual,
  underTheAce,
} from './both.ts';
import { deciding } from './compare.ts';
import { DECLARER } from './declarer.ts';
import { DEFENSE } from './defense.ts';
import { fallback, rivals } from './fallback.ts';
import type { Maxim } from './maxim.ts';
import { NULL_MAXIMS } from './null.ts';
import { favorRules } from './numbers.ts';
import { decided, POINTS } from './points.ts';
import { explainRamsch, settleRamsch } from './ramsch.ts';
import { isRamsch } from './ramschRead.ts';
import { RAMSCH_MAXIMS } from './ramschRules.ts';
import { isNull, type Pos, read, sameCard } from './read.ts';
import { type Found, firstSaying, gather, toReason } from './reasons.ts';
import type { CoachNote, Names } from './types.ts';
import { cards, count, lower, nameOf, num, t, vary, whoI } from './words.ts';

const BOTH = [
  cashWinners,
  forceOutAce,
  cheapOnLost,
  keepUseful,
  enoughToWin,
  lowestEqual,
  bringItHome,
  bringPoints,
  guardTen,
  clearSuit,
  underTheAce,
];
export const MAXIMS: readonly Maxim[] = [...POINTS, ...BOTH, ...DEFENSE, ...DECLARER, ...NULL_MAXIMS];
/** What a summary needs of a rule, whatever kind of position it is about. */
export type Lesson = Pick<Maxim, 'id' | 'rule' | 'level' | 'saying'>;
const BY_ID = new Map<string, Lesson>([...MAXIMS, ...RAMSCH_MAXIMS].map((m) => [m.id, m]));
export const maxim = (id: string): Lesson | undefined => BY_ID.get(id);

/** Every maxim that has something to say about this position, strongest first. */
export const consult = (p: Pos): Found<Pos>[] => gather(p, MAXIMS, p.legal, (a, b) => sameCard(p, a, b));

/**
 * The advice with the card in front that the coach recommends. Whoever shows the numbers next to a note asks here first, so
 * that both talk about the same card.
 */
export function settle(v: View, advice: PlayAdvice): PlayAdvice {
  if (isRamsch(v)) return settleRamsch(v, advice);
  const p = read(v);
  return p.legal.length > 1 ? favorRules(advice, consult(p)) : advice;
}

/** Where the player stands, in the first person: the thought every decision starts with. */
function stand(p: Pos): string {
  if (isNull(p))
    return p.solo
      ? `Null: not a single trick for me. ${cap(num(p.left))} more to survive.`
      : `Null: one trick for the declarer and we have won. ${cap(num(p.left))} left to manage that.`;
  const state = decided(p);
  const we = p.solo ? 'I' : 'We';
  if (state === 'won') return `${we} have ${p.have}. The game is ${p.solo ? 'won' : 'ours'}.`;
  if (state === 'lost')
    return `${p.solo ? 'The defenders have' : 'The declarer has'} ${p.theirs}. The game is gone.`;
  if (p.v.tricks.length === 0) {
    const led = p.solo ? null : nameOf(p.names, p.v.leader);
    if (p.solo)
      return p.k.skatPoints === null
        ? 'First trick. What lies in the skat I do not know.'
        : `First trick. ${p.have ? `${p.have} points are safe in the skat, so ${p.need} are missing.` : 'Nothing in the skat, so I need all 61 from tricks.'}`;
    return p.turn === 0
      ? 'First trick, and the lead is mine.'
      : `First trick. ${cap(whoI(p, p.v.leader))}${led ? `, ${led},` : ''} led ${t(p.v.trick[0]!)}.`;
  }
  const left = `${cap(count(p.left, 'trick is', 'tricks are'))} left.`;
  // In a hand game the two cards in the skat count for me, but I do not know them.
  if (p.solo && p.k.skatPoints === null)
    return `I have ${p.have} and the skat, which I have not seen. Without it ${p.need} are missing. ${left}`;
  const have = p.have
    ? `${we} have ${p.have} and need ${p.need} more`
    : `${we} have nothing yet and need ${p.need}`;
  return `${have}. ${left}`;
}

/** Cards that are the same card here: nothing to decide, but the reason is worth a line. */
const sameForAll = (p: Pos): CoachNote => ({
  headline: `${cards(p.legal, 'or')}, it is the same card here`,
  reasons: [
    {
      id: 'same-card',
      text: `${cards(p.legal)} ${p.legal.length === 2 ? 'are neighbors' : 'follow each other'} with nothing left in between, so they do the same job.`,
      weight: 0.2,
    },
  ],
  thinking: [],
});

export function explainPlay(v: View, given: PlayAdvice, names?: Names): CoachNote {
  if (isRamsch(v)) return explainRamsch(v, given, names);
  const p = read(v, names);
  const [first] = given.options;
  if (!first) return { headline: 'Nothing to decide', reasons: [], thinking: [] };
  if (p.legal.length === 1)
    return { headline: `${t(first.card)}, your only legal card`, reasons: [], thinking: [] };
  if (p.legal.every((c) => sameCard(p, c, first.card))) return sameForAll(p);
  const found = consult(p);
  const advice = favorRules(given, found);
  const top = advice.options[0]!.card;
  // Of two cards that do the same job, talk about the one the rule would name.
  const speaker = found.find((f) => f.hit.pro.includes(top) && f.hit.why(top));
  const twin = speaker?.named.find((c) => sameCard(p, c, top));
  const best = speaker && twin !== undefined && !speaker.named.includes(top) ? twin : top;
  return note(p, best, advice, found);
}

/** Thoughts end with the card. If the last one names it already, once is enough. */
const conclusion = (p: Pos, best: Card, thoughts: readonly string[]): string[] =>
  thoughts.at(-1)?.endsWith(`${t(best)}.`)
    ? []
    : [vary(p, 'so', [`So: ${t(best)}.`, `${t(best)}, then.`, `So ${t(best)} it is.`])];

function note(p: Pos, best: Card, advice: PlayAdvice, found: readonly Found<Pos>[]): CoachNote {
  const support = found.filter((f) => f.hit.pro.includes(best) && f.hit.why(best));
  const against = found.find((f) => f.hit.con.includes(best) && f.weight >= 0.4);
  const main = support[0];
  const rival = rivals(p, advice)[1]?.card;
  const key = rival === undefined ? null : deciding(p, advice, best, rival);
  // A strong warning against the best card needs an answer, and so does a card no rule speaks for.
  const shaky = !main || (against !== undefined && against.weight > main.weight + 0.15);
  const back = shaky && (main || !key) ? fallback(p, advice, found) : null;
  const reasons = [
    ...support.slice(0, 3).map((f) => toReason(f, f.hit.why(best))),
    ...[key, back].flatMap((x) => (x ? [{ id: x.id, text: x.text, weight: x.weight }] : [])),
  ].sort((a, b) => b.weight - a.weight);

  const steps = main ? (main.hit.think?.(best) ?? []) : ((key ?? back)?.think ?? []);
  const thinking = [stand(p), ...steps];
  if (main && against && back?.id === 'exception') thinking.push(...back.think);
  else if (main && against && against.weight >= main.weight)
    thinking.push(`Normally I would not: ${lower(against.maxim.rule)} This time it is worth it.`);
  else if (main) thinking.push(...conclusion(p, best, thinking));
  const twins = p.legal.filter((c) => c !== best && sameCard(p, c, best));
  return {
    headline: `${t(best)}${twins.length === 1 ? ` or ${t(twins[0]!)}` : ''}${main?.hit.head ? `, ${main.hit.head(best)}` : ''}`,
    reasons,
    thinking: thinking.slice(0, 5),
    ...firstSaying(reasons),
  };
}
