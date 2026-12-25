/** Brings the maxims and the simulation together: why this card, and what was wrong with that one. */
import type { PlayAdvice, PlayOption } from '../ai/types.ts';
import { type Card, isFull, NULL, type View } from '../engine/index.ts';
import {
  bringItHome,
  cashWinners,
  cheapOnLost,
  clearSuit,
  enoughToWin,
  forceOutAce,
  guardTen,
  lowestEqual,
  underTheAce,
} from './both.ts';
import { DECLARER } from './declarer.ts';
import { DEFENSE } from './defense.ts';
import { keyCard, keyText, keyThoughts, LAYOUT_DEPTH } from './layouts.ts';
import type { Hit, Maxim } from './maxim.ts';
import { NULL_MAXIMS } from './null.ts';
import { outlook } from './outlook.ts';
import { decided, POINTS, stake } from './points.ts';
import { after, isNull, type Pos, read, sameCard } from './read.ts';
import type { CoachNote, MoveReview, Names, Reason, Verdict } from './types.ts';
import { cap, cards, count, howOften, nameOf, num, odds, onlyOdds, t, vary, whoI } from './words.ts';

const BOTH = [
  cashWinners,
  forceOutAce,
  cheapOnLost,
  enoughToWin,
  lowestEqual,
  bringItHome,
  guardTen,
  clearSuit,
  underTheAce,
];
export const MAXIMS: readonly Maxim[] = [...POINTS, ...BOTH, ...DEFENSE, ...DECLARER, ...NULL_MAXIMS];
const BY_ID = new Map(MAXIMS.map((m) => [m.id, m]));
export const maxim = (id: string): Maxim | undefined => BY_ID.get(id);

export interface Found {
  maxim: Maxim;
  hit: Hit & { pro: Card[]; con: Card[] };
  /** Weight after asking how much the rule narrows the choice. */
  weight: number;
  /** The cards the rule names itself, before adding those that do the same job. */
  named: readonly Card[];
}

/** Every maxim that has something to say about this position, strongest first. */
export function consult(p: Pos): Found[] {
  const found: Found[] = [];
  const same = (a: readonly Card[], c: Card): boolean => a.some((x) => sameCard(p, x, c));
  for (const maxim of MAXIMS) {
    const hit = maxim.look(p);
    if (!hit) continue;
    // Cards that do the same job are favored or disfavored together.
    const pro = p.legal.filter((c) => same(hit.pro, c));
    const con = p.legal.filter((c) => !pro.includes(c) && same(hit.con ?? [], c));
    if (!pro.length && !con.length) continue;
    const share = pro.length ? (pro.length - 1) / Math.max(1, p.legal.length - 1) : 0;
    found.push({ maxim, hit: { ...hit, pro, con }, weight: hit.weight * (1 - 0.3 * share), named: hit.pro });
  }
  return found.sort((a, b) => b.weight - a.weight);
}

const sayingOf = (f: Found): string | undefined => ('saying' in f.hit ? f.hit.saying : f.maxim.saying);
const toReason = (f: Found, text: string): Reason => {
  const saying = sayingOf(f);
  return { id: f.maxim.id, text, weight: Math.round(f.weight * 100) / 100, ...(saying ? { saying } : {}) };
};
const firstSaying = (rs: readonly Reason[]): { saying?: string } => {
  const saying = rs.find((r) => r.saying)?.saying;
  return saying ? { saying } : {};
};

/** How far two win rates may differ by chance alone, given the number of layouts looked at. */
const noise = (samples: number): number => (samples > 0 ? Math.min(0.06, 0.3 / Math.sqrt(samples)) : 0.03);

const pc = (x: number): number => Math.round(100 * x);
const lower = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);

/** The best card, and the one to compare it with: the card that was played, or the best that is really another card. */
function rivals(p: Pos, a: PlayAdvice, played?: Card): [PlayOption | undefined, PlayOption | undefined] {
  const best = a.options[0];
  return [
    best,
    a.options.find((o) =>
      played === undefined ? best && !sameCard(p, o.card, best.card) : o.card === played,
    ),
  ];
}

/**
 * How likely the deal is to be won after this card. `win` counts layouts played with open cards and is right for
 * comparing two cards; as a forecast it is too gloomy for the declarer, so the texts quote `chance` if there is one.
 */
const forecast = (o: PlayOption): number => o.chance ?? o.win;

/** What the simulation says about the best card, in one sentence. Null if there was no simulation. */
function numbers(p: Pos, a: PlayAdvice, played?: Card): string | null {
  const [best, next] = rivals(p, a, played);
  if (!a.samples || !best || !next) return null;
  const b = pc(forecast(best));
  const n = pc(forecast(next));
  if (pc(best.win) - pc(next.win) < 2) {
    const more = Math.round(best.points - next.points);
    return !isNull(p) && more >= 2
      ? `In the simulation ${t(best.card)} and ${t(next.card)} win equally often, but ${t(best.card)} brings ${more} points more.`
      : `In the simulation ${t(best.card)} and ${t(next.card)} come out level.`;
  }
  if (isNull(p) && !p.solo)
    return `In the simulation ${t(best.card)} breaks ${b} of 100 such games, ${t(next.card)} ${n}.`;
  return `In the simulation ${t(best.card)} wins ${b} of 100 such deals, ${t(next.card)} ${n}.`;
}

const level = (a: PlayAdvice): boolean =>
  a.samples > 0 &&
  a.options.every(
    (o) => a.options[0]!.win - o.win < 0.015 && Math.abs(a.options[0]!.points - o.points) < 1.5,
  );

/** For positions no rule covers: say honestly what is known. */
function fallback(
  p: Pos,
  a: PlayAdvice,
  found: readonly Found[],
  played?: Card,
): Reason & { think: string[] } {
  const [best, next] = rivals(p, a, played) as [PlayOption, PlayOption | undefined];
  const b = t(best.card);
  const nums = numbers(p, a, played);
  const reason = (id: string, text: string, think: string[]): Reason & { think: string[] } => ({
    id,
    text,
    weight: 0.2,
    think,
  });
  if (stake(p) === 'nothing' && !isNull(p))
    return reason(
      'nothing-at-stake',
      'The game is decided and nobody can end up Schneider any more. Play what you like.',
      ['Nothing left to play for in this deal. A good moment to guess who holds what.'],
    );
  if (level(a))
    return reason('no-difference', 'It makes no difference here. Every card comes out the same.', [
      'Does it matter which card I play? Not this time.',
    ]);
  const usual = found.find((f) => f.weight >= 0.4 && f.hit.pro.length && !f.hit.pro.includes(best.card));
  if (usual) {
    // The favored card that does best is the fair comparison.
    const o = a.options.find((x) => usual.hit.pro.includes(x.card))!;
    const u = t(o.card);
    const gap = pc(best.win) - pc(o.win);
    const clear = a.samples > 0 && gap >= Math.max(5, 130 * noise(a.samples));
    const idea = `My first idea is ${u}: ${lower(usual.maxim.rule)}`;
    const [x, y] = [pc(forecast(best)), pc(forecast(o))];
    return clear
      ? reason(
          'exception',
          `${u} would be the usual card: ${lower(usual.maxim.rule)} Here the simulation sees it differently: ${b} wins ${x} of 100 such deals, ${u} ${y}.`,
          [
            idea,
            `But ${b} wins ${x > y ? `${x - y} ${x - y === 1 ? 'deal' : 'deals'} more in 100` : 'more often'}. Rules are for the cases nobody has counted.`,
          ],
        )
      : reason(
          'exception',
          `${u} would be the usual card: ${lower(usual.maxim.rule)} ${b} is just as good here.`,
          [idea, `${b} is worth the same here, so I may choose.`],
        );
  }
  // Many equal cards and a few bad ones: then the news is what not to play.
  const bad = a.options.filter((o) => best.win - o.win >= 0.05).map((o) => o.card);
  const same = a.options.filter((o) => best.win - o.win < 0.015 && best.points - o.points < 2);
  if (
    a.samples &&
    bad.length &&
    bad.length <= 3 &&
    same.length >= 3 &&
    bad.length + same.length === a.options.length
  )
    return reason(
      'avoid',
      `Several cards do equally well here. Only ${cards(bad)} would be ${bad.length === 1 ? 'a mistake' : 'mistakes'}.`,
      [`Which card must I not play? ${cap(cards(bad, 'or'))}. The others come out the same.`],
    );
  if (next && !isNull(p)) {
    const x = outlook(p, best.card);
    const y = outlook(p, next.card);
    const n = t(next.card);
    if (x.ours - y.ours >= 0.1) {
      const goes = (u: number, often = odds(u)): string =>
        p.solo ? howOften(u, 'goes', 'to you', often) : howOften(u, 'goes', 'to your side', often);
      const lost = after(p, next.card).lost;
      return reason(
        'better-odds',
        after(p, best.card).sure
          ? `${b} wins this trick for certain. ${lost ? `${n} gives it away` : `With ${n} it ${goes(y.ours, onlyOdds(y.ours))}`}.`
          : `With ${b} this trick ${goes(x.ours)}, with ${n} ${lost ? 'never' : odds(y.ours) === odds(x.ours) ? 'less often' : odds(y.ours)}.`,
        [`Which card gets ${p.solo ? 'me' : 'us'} this trick more often? ${b} rather than ${n}.`],
      );
    }
    const more = Math.round(x.points - y.points);
    if (more >= 2 && after(p, best.card).sure && after(p, next.card).sure)
      return reason(
        'cheaper',
        `The trick is yours either way, and ${b} brings ${more} points more than ${n}.`,
        [`This trick is ours, whatever I add. ${b} adds ${more} points more than ${n}.`],
      );
    if (more >= 2)
      return reason(
        'cheaper',
        x.points > 0
          ? `On average ${b} brings you ${more} points more in this trick than ${n}.`
          : `On average ${b} costs you ${more} points less in this trick than ${n}.`,
        [
          `I add up what this trick is worth on average. With ${b} it is ${more} points better than with ${n}.`,
        ],
      );
  }
  return reason(
    'numbers',
    nums ? `No rule of thumb covers this. ${nums}` : `No rule of thumb covers this. ${b} is a good guess.`,
    [
      'No rule I know fits here, so I go through the cards one by one.',
      best.win < 0.005 ? `${b} is the best of what is left.` : `${b} leaves me the most ways to win.`,
    ],
  );
}

/** Near the end: the hidden card that decides between two of mine, if the simulation sees a real difference. */
function deciding(p: Pos, a: PlayAdvice, best: Card, other: Card): (Reason & { think: string[] }) | null {
  if (!a.samples || p.left > LAYOUT_DEPTH || sameCard(p, best, other)) return null;
  const x = a.options.find((o) => o.card === best);
  const y = a.options.find((o) => o.card === other);
  if (!x || !y || x.win - y.win < 0.05) return null;
  const key = keyCard(p, best, other);
  if (!key) return null;
  return {
    id: 'layout-decides',
    text: keyText(p, key, best, other),
    weight: 0.45,
    think: keyThoughts(p, key, best),
  };
}

/** Where the player stands, in the first person: the thought every decision starts with. */
function stand(p: Pos): string {
  if (isNull(p))
    return p.solo
      ? `Null: not a single trick for me. ${cap(count(p.left, 'more'))} to survive.`.replace('mores', 'more')
      : `Null: the declarer must not take a trick. ${cap(num(p.left))} left to catch them.`;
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

export function explainPlay(v: View, advice: PlayAdvice, names?: Names): CoachNote {
  const p = read(v, names);
  let best = advice.options[0]?.card;
  if (best === undefined) return { headline: 'Nothing to decide', reasons: [], thinking: [] };
  if (p.legal.length === 1)
    return { headline: `${t(best)}, your only legal card`, reasons: [], thinking: [] };
  if (p.legal.every((c) => sameCard(p, c, best)))
    return {
      headline: `${cards(p.legal, 'or')}, it is the same card here`,
      reasons: [
        {
          id: 'same-card',
          text: `${cards(p.legal)} ${p.legal.length === 2 ? 'are neighbors' : 'follow each other'} with nothing left in between, so they do the same job.`,
          weight: 0.2,
        },
      ],
      thinking: [],
    };
  const found = consult(p);
  // Of two cards that do the same job, talk about the one the rule would name.
  const first = found.find((f) => f.hit.pro.includes(best!) && f.hit.why(best!));
  const twin = first?.named.find((c) => sameCard(p, c, best!));
  if (first && twin !== undefined && !first.named.includes(best)) best = twin;
  return note(p, best, advice, found);
}

function note(p: Pos, best: Card, advice: PlayAdvice, found: readonly Found[]): CoachNote {
  const support = found.filter((f) => f.hit.pro.includes(best) && f.hit.why(best));
  const against = found.find((f) => f.hit.con.includes(best) && f.weight >= 0.4);
  const main = support[0];
  const shaky = !main || (against !== undefined && against.weight > main.weight + 0.15);
  const reasons = support.slice(0, 3).map((f) => toReason(f, f.hit.why(best)));
  const rival = rivals(p, advice)[1]?.card;
  const key = rival !== undefined ? deciding(p, advice, best, rival) : null;
  if (key) reasons.push({ id: key.id, text: key.text, weight: key.weight });
  const back = shaky && !(key && !main) ? fallback(p, advice, found) : null;
  if (back) reasons.push({ id: back.id, text: back.text, weight: back.weight });
  reasons.sort((a, b) => b.weight - a.weight);

  const thinking = [stand(p)];
  if (main) thinking.push(...(main.hit.think?.(best) ?? []));
  else if (key) thinking.push(...key.think);
  else if (back) thinking.push(...back.think);
  if (against && main && back?.id === 'exception') thinking.push(...back.think);
  else if (against && main && against.weight >= main.weight)
    thinking.push(`Normally I would not: ${lower(against.maxim.rule)} This time it is worth it.`);
  else if (main)
    thinking.push(vary(p, 'so', [`So: ${t(best)}.`, `${t(best)}, then.`, `So ${t(best)} it is.`]));
  const twins = p.legal.filter((c) => c !== best && sameCard(p, c, best));
  return {
    headline: `${t(best)}${twins.length === 1 ? ` or ${t(twins[0]!)}` : ''}${main?.hit.head ? `, ${main.hit.head(best)}` : ''}`,
    reasons,
    thinking: thinking.slice(0, 5),
    ...firstSaying(reasons),
  };
}

/** From this weight on a warning is good enough to criticize a card. */
const HABIT = 0.5;
/** Points given away on average before a warning counts. Below that the card was lost anyway. */
const WASTE = 2.5;

interface Judged {
  verdict: Verdict;
  lost: number;
  points: number;
  wasteful: boolean;
}

function verdictOf(p: Pos, chosen: Card, advice: PlayAdvice, found: readonly Found[]): Judged {
  const best = advice.options[0]!;
  const mine = advice.options.find((o) => o.card === chosen) ?? best;
  if (chosen === best.card || sameCard(p, chosen, best.card))
    return { verdict: 'best', lost: 0, points: 0, wasteful: false };
  const lost = Math.max(0, best.win - mine.win);
  const points = p.game === NULL ? 0 : Math.max(0, best.points - mine.points);
  const x = lost - noise(advice.samples);
  let verdict: Verdict = x <= 0.015 ? 'good' : x <= 0.07 ? 'slip' : x <= 0.2 ? 'mistake' : 'blunder';
  let wasteful = false;
  if (verdict === 'good' && stake(p) !== 'nothing') {
    // Points given away for nothing are a slip even if this game can bear it.
    const warned = found.some(
      (f) => f.weight >= HABIT && f.hit.con.includes(chosen) && !f.hit.con.includes(best.card),
    );
    wasteful = points >= 7 || (warned && points >= WASTE);
    if (wasteful) verdict = 'slip';
  }
  if (!advice.samples && verdict === 'blunder') verdict = 'mistake';
  return { verdict, lost, points, wasteful };
}

/**
 * The better card to talk about. If no rule speaks for the best one but one speaks for a card that is just as good,
 * the player learns more from that one.
 */
function teachable(p: Pos, chosen: Card, a: PlayAdvice, found: readonly Found[]): PlayOption {
  const best = a.options[0]!;
  const taught = (o: PlayOption): boolean =>
    found.some(
      (f) =>
        f.weight >= 0.35 && f.hit.pro.includes(o.card) && !f.hit.pro.includes(chosen) && !!f.hit.why(o.card),
    );
  if (taught(best)) return best;
  const equal = (o: PlayOption): boolean =>
    Math.abs(best.win - o.win) < 0.01 &&
    Math.abs(best.points - o.points) < 1.5 &&
    !sameCard(p, o.card, chosen);
  return a.options.find((o) => equal(o) && taught(o)) ?? best;
}

export function reviewPlay(v: View, chosen: Card, full: PlayAdvice, names?: Names): MoveReview {
  const p = read(v, names);
  const found = consult(p);
  const { verdict, lost, points, wasteful } = verdictOf(p, chosen, full, found);
  const best = teachable(p, chosen, full, found);
  const advice: PlayAdvice =
    best === full.options[0] ? full : { ...full, options: [best, ...full.options.filter((o) => o !== best)] };
  const base = { verdict, lost, lostPoints: points, ...(wasteful ? { wasteful } : {}) };
  if (p.legal.length === 1) return { ...base, text: `${t(chosen)} was your only legal card.`, reasons: [] };
  if (p.legal.every((c) => sameCard(p, c, best.card)))
    return { ...base, text: `${cards(p.legal, 'or')}: the same card here, nothing to decide.`, reasons: [] };

  const forMine = found.filter((f) => f.hit.pro.includes(chosen) && f.hit.why(chosen));
  const forBest = found.filter((f) => f.hit.pro.includes(best.card) && f.hit.why(best.card));
  const warned = found.filter(
    (f) => f.hit.con.includes(chosen) && f.hit.but?.(chosen) && !f.hit.con.includes(best.card),
  );

  if (verdict === 'best' || verdict === 'good') {
    // If the rule names the neighbor of the card that was played, its text is about the neighbor.
    const named = forMine[0]?.named.includes(chosen)
      ? chosen
      : (forMine[0]?.named.find((c) => sameCard(p, c, chosen)) ?? chosen);
    const reasons = forMine.slice(0, 2).map((f) => toReason(f, f.hit.why(named)));
    const twin = named === chosen ? '' : ` ${t(chosen)} does the same job as ${t(named)}.`;
    // A rule warned against this card, but in this deal it gave nothing away. Then it is no mistake, and the text says why.
    const habit = verdict === 'good' && warned.some((f) => f.weight >= HABIT);
    let text: string;
    if (habit && !reasons.length)
      text =
        GIVES.has(warned[0]!.maxim.id) && isFull(chosen)
          ? `Good enough. ${t(chosen)} was lost anyway: sooner or later they would have caught it, so it costs nothing now.`
          : forBest.length
            ? `Good enough. ${t(best.card)} is the usual card, but here it comes to the same.`
            : `Good enough. ${t(best.card)} is worth about the same.`;
    else if (verdict === 'best') {
      const yes = vary(p, 'yes', ['That is the card.', 'Right.', 'Yes.', 'Exactly.']);
      const alt = fallback(p, advice, found);
      text = `${yes}${twin} ${reasons[0]?.text ?? (alt.id === 'numbers' ? 'No rule covers it, but the simulation likes it best.' : alt.text)}`;
    } else {
      const fine = vary(p, 'fine', ['Good enough.', 'Fine.', 'Nothing wrong with that.']);
      text = `${fine}${twin} ${reasons[0]?.text ?? (level(advice) ? 'It makes no difference here.' : `${t(best.card)} is worth about the same.`)}`;
    }
    return {
      ...base,
      text,
      ...(verdict === 'good' && !level(advice) ? { better: best.card } : {}),
      reasons,
      ...firstSaying(reasons),
    };
  }

  // What the choice broke: a warning against it, or a rule that asked for the better card.
  const missed = forBest.filter((f) => !f.hit.pro.includes(chosen));
  const broke = [
    ...new Set([...warned, ...missed].sort((a, b) => b.weight - a.weight).map((f) => f.maxim.id)),
  ];
  // The table shows three lines and cuts the rest: the better card comes first, then the reason, then the price, and
  // last the rule that would have spoken for the card that was played.
  const better = `Better was ${t(best.card)}.`;
  const parts: string[] = [];
  const last: string[] = [];
  const rule = forMine.find((f) => !f.hit.pro.includes(best.card));
  const key = deciding(p, advice, best.card, chosen);
  if (rule && rule.weight >= 0.35 && !warned.some((f) => f.weight >= rule.weight)) {
    const why = missed[0]?.hit.why(best.card) ?? key?.text;
    parts.push(better, why ?? 'No rule says so, the simulation does.');
    last.push(`Usually ${t(chosen)} would be right: ${lower(rule.maxim.rule)}`);
  } else if (
    // A strong warning says what was wrong with this card. A weak one steps back behind a better reason.
    warned[0] &&
    (warned[0].weight >= 0.5 || (!key && warned[0].weight >= (missed[0]?.weight ?? 0)))
  ) {
    parts.push(better, warned[0].hit.but!(chosen));
  } else if (missed[0] && (missed[0].weight >= 0.5 || !key)) {
    parts.push(better, missed[0].hit.why(best.card));
  } else if (key) parts.push(better, key.text);
  else {
    const others = found.filter((x) => !x.hit.pro.includes(chosen));
    const f = fallback(p, advice, others, chosen);
    // Only points at stake: say so, the game itself does not hang on it.
    if (f.id === 'better-odds' || f.id === 'cheaper') parts.push(f.text);
    else if (pc(lost) < 2 && points >= 2 && !isNull(p))
      return {
        ...base,
        text: `It hardly changes the outcome, but ${t(best.card)} was worth about ${Math.round(points)} points more.`,
        better: best.card,
        reasons: [{ id: f.id, text: f.text, weight: f.weight }],
        broke,
      };
    else parts.push(`${t(best.card)} was stronger.`);
  }
  const mine = full.options.find((o) => o.card === chosen) ?? best;
  const cost = advice.samples ? costText(p, best, mine, lost, points) : '';
  const long = (extra: string): boolean => parts.join(' ').length + extra.length >= 280;
  if (cost && !long(cost)) parts.push(cost);
  if (last[0] && !long(last[0])) parts.push(last[0]);
  const reasons = forBest.slice(0, 3).map((f) => toReason(f, f.hit.why(best.card)));
  if (!reasons.length) {
    const { id, text, weight } = fallback(p, advice, found, chosen);
    reasons.push({ id, text, weight });
  }
  const saying = [...warned, ...missed].map(sayingOf).find(Boolean);
  return { ...base, text: parts.join(' '), better: best.card, reasons, broke, ...(saying ? { saying } : {}) };
}

/** Rules about giving points to a trick that is not ours. */
const GIVES = new Set(['cheap-on-lost', 'cheap-on-likely-lost', 'not-yet-safe']);

function costText(p: Pos, best: PlayOption, mine: PlayOption, lost: number, points: number): string {
  const [from, to] = [pc(forecast(best)), pc(forecast(mine))];
  if (pc(lost) >= 15 && to < from) return `Your chances drop from ${from} in 100 to ${to || 'nothing'}.`;
  if (pc(lost) >= 2) return `That costs about ${pc(lost)} wins in 100.`;
  if (points >= 2 && !isNull(p))
    return `${forecast(best) >= 0.9 ? 'The game can bear it' : 'Your chances stay the same'}, but it gave away about ${Math.round(points)} points.`;
  return '';
}
