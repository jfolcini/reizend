/**
 * The coach in a Ramsch: what to have in mind, why this card, and what was wrong with that one. The numbers come from a
 * simulation that plays the deal to its end many times; they are good for comparing cards and no promise.
 */
import type { PlayAdvice, PlayOption } from '../ai/types.ts';
import { type Card, isVoid, type Seat, sumPoints, type View } from '../engine/index.ts';
import { type RamschPos, readRamsch, sameCard } from './ramschRead.ts';
import { RAMSCH_MAXIMS } from './ramschRules.ts';
import { type Found, firstSaying, gather, sayingOf, toReason } from './reasons.ts';
import type { CoachNote, MoveReview, Names, Reason, Verdict } from './types.ts';
import { cap, cards, count, list, pts, seated, suitName, t, vary } from './words.ts';

const bold = (x: string | number): string => `**${x}**`;
const name = (p: RamschPos, s: Seat): string => (s === p.me ? 'you' : seated(p.names, p.me, s));

export const consultRamsch = (p: RamschPos): Found<RamschPos>[] =>
  gather(p, RAMSCH_MAXIMS, p.legal, (a, b) => sameCard(p, a, b));

// ---------------------------------------------------------------------------------------------------------
// Facts

export function ramschFacts(v: View, names?: Names): string[] {
  const p = readRamsch(v, names);
  const out: string[] = [];
  if (!v.tricks.length)
    out.push(
      '*Ramsch*: everybody plays alone, only the jacks are trumps, and whoever has the most points pays.',
    );
  else out.push(standing(p));
  out.push(trickFact(p));
  out.push(p.jacksOut.length ? `Jacks still out: ${cards(p.jacksOut)}.` : 'No jack is out any more.');
  const low = p.suits.filter((s) => s.mine.length && s.out.length && s.out.at(-1)! > s.mine.at(-1)!);
  if (low.length)
    out.push(
      `You can always get under in ${list(low.map((s) => suitName(s.suit)))}: ${cards(low.map((s) => s.mine.at(-1)!))} ${low.length === 1 ? 'is' : 'are'} lower than everything that is out.`,
    );
  else if (p.left > 1)
    out.push(
      'You have no card that is lower than everything still out. The lead will be hard to get rid of.',
    );
  const threat = threatFact(p);
  if (threat) out.push(threat);
  for (const s of p.others) {
    const suits = p.suits
      .filter((x) => x.out.length > 0 && isVoid(p.k, s, x.suit))
      .map((x) => suitName(x.suit));
    if (suits.length) out.push(`${cap(name(p, s))} has no ${list(suits, 'and no')}.`);
  }
  if (out.length < 6) out.push(skatFact(p));
  return out.slice(0, 6);
}

function standing(p: RamschPos): string {
  if (!p.ahead.length) return 'Nobody has any points yet.';
  const mine = `You have ${bold(p.points[p.me])}`;
  const rest = p.others.map((s) => `${name(p, s)} ${p.points[s]}`).join(', ');
  const pays =
    p.ahead.length > 1
      ? 'The top is shared for now, and then both pay.'
      : p.ahead[0] === p.me
        ? 'You have the most, so for now you would pay.'
        : `For now ${name(p, p.ahead[0]!)} would pay.`;
  return `${mine}, ${rest}. ${pays}`;
}

function trickFact(p: RamschPos): string {
  if (p.turn === 0) return `You lead. ${cap(name(p, p.others[0]))} plays next, ${name(p, p.others[1])} last.`;
  const rest = p.after.length ? `${cap(name(p, p.after[0]!))} still plays after you.` : 'You play last.';
  return `${cap(name(p, p.topSeat!))} is on top with ${t(p.top!)}, ${pts(p.pot)} on the table. ${rest}`;
}

/** One player with every trick, or one without any: both change what the others should do. */
function threatFact(p: RamschPos): string | null {
  const played = p.v.tricks.length;
  if (p.sweeper !== null && played >= 4)
    return p.sweeper === p.me
      ? `You have every trick so far. All ten would be a *Durchmarsch* and bring you 120.`
      : `${cap(name(p, p.sweeper))} has every trick so far. All ten would be a *Durchmarsch*: 120 for them.`;
  const without = ([0, 1, 2] as Seat[]).filter((s) => p.tricks[s] === 0);
  if (played >= 5 && without.length === 1)
    return without[0] === p.me
      ? 'You have no trick yet. If it stays that way, you are the *Jungfrau* and the loser pays double.'
      : `${cap(name(p, without[0]!))} has no trick yet. A *Jungfrau* doubles what the loser pays.`;
  return null;
}

function skatFact(p: RamschPos): string {
  if (p.v.skat)
    return `The last trick brings the skat, and you know it: ${cards(p.v.skat)}, ${pts(sumPoints(p.v.skat))}.`;
  return 'The skat goes to whoever takes the last trick. Nobody knows what is in it.';
}

// ---------------------------------------------------------------------------------------------------------
// The card to play

/** What the simulation says about two cards, in points that this player takes home. */
function numbers(a: PlayAdvice, best: PlayOption, other: PlayOption | undefined): string | null {
  if (!a.samples || !other) return null;
  const [x, y] = [Math.round(best.points), Math.round(other.points)];
  if (y - x >= 2)
    return `In the simulation you end up with ${x} points on average after ${t(best.card)}, and with ${y} after ${t(other.card)}.`;
  return `In the simulation ${t(best.card)} and ${t(other.card)} come out about the same.`;
}

const rivalOf = (p: RamschPos, a: PlayAdvice): PlayOption | undefined =>
  a.options.find((o) => !sameCard(p, o.card, a.options[0]!.card));

function fallback(
  p: RamschPos,
  a: PlayAdvice,
  found: readonly Found<RamschPos>[],
): Reason & { think: string } {
  const best = a.options[0]!;
  const usual = found.find((f) => f.weight >= 0.4 && f.hit.pro.length && !f.hit.pro.includes(best.card));
  const nums = numbers(
    a,
    best,
    usual ? a.options.find((o) => usual.hit.pro.includes(o.card)) : rivalOf(p, a),
  );
  if (usual) {
    const u = t(usual.hit.pro[0]!);
    const rule = usual.maxim.rule.charAt(0).toLowerCase() + usual.maxim.rule.slice(1);
    return {
      id: 'exception',
      text: `${u} would be the usual card: ${rule}${nums ? ` ${nums}` : ''}`,
      weight: 0.2,
      think: `My first idea is ${u}: ${rule} But ${t(best.card)} does at least as well here.`,
    };
  }
  return {
    id: 'numbers',
    text: `No rule of thumb covers this. ${nums ?? `${t(best.card)} is a good guess.`}`,
    weight: 0.2,
    think: 'No rule I know fits here, so I ask of every card: who takes this trick, and what do I keep?',
  };
}

function stand(p: RamschPos): string {
  if (!p.v.tricks.length) return 'Ramsch. I want small tricks, or none at all.';
  const mine = p.points[p.me];
  const left = `${cap(count(p.left, 'trick is', 'tricks are'))} left.`;
  if (!p.ahead.length) return `Nobody has points yet. ${left}`;
  if (p.ahead.includes(p.me)) return `I have ${mine}, the most of all. Every point more hurts. ${left}`;
  return `I have ${mine}, ${seated(p.names, p.me, p.ahead[0]!, 'my')} has ${p.points[p.ahead[0]!]}. ${left}`;
}

export function explainRamsch(v: View, advice: PlayAdvice, names?: Names): CoachNote {
  const p = readRamsch(v, names);
  const best = advice.options[0]?.card;
  if (best === undefined) return { headline: 'Nothing to decide', reasons: [], thinking: [] };
  if (p.legal.length === 1)
    return { headline: `${t(best)}, your only legal card`, reasons: [], thinking: [] };
  if (p.legal.every((c) => sameCard(p, c, best)))
    return {
      headline: `${cards(p.legal, 'or')}, it is the same card here`,
      reasons: [],
      thinking: [],
    };
  const found = consultRamsch(p);
  const support = found.filter((f) => f.hit.pro.includes(best) && f.hit.why(best));
  const main = support[0];
  const reasons = support.slice(0, 3).map((f) => toReason(f, f.hit.why(best)));
  const back = main ? null : fallback(p, advice, found);
  if (back) reasons.push({ id: back.id, text: back.text, weight: back.weight });
  const thinking = [stand(p), ...(main?.hit.think?.(best) ?? (back ? [back.think] : []))];
  if (main) thinking.push(vary(p, 'so', [`So: ${t(best)}.`, `${t(best)}, then.`, `So ${t(best)} it is.`]));
  return {
    headline: `${t(best)}${main?.hit.head ? `, ${main.hit.head(best)}` : ''}`,
    reasons,
    thinking: thinking.slice(0, 5),
    ...firstSaying(reasons),
  };
}

/** One more percent of chance to pay is worth about 0.8 points on the sheet, counted against the average of the others. */
const PER_CHANCE = 82.5;

function verdictOf(a: PlayAdvice, best: PlayOption, mine: PlayOption): Verdict {
  const noise = a.samples ? Math.min(0.06, 0.3 / Math.sqrt(a.samples)) : 0.03;
  const x = (best.score - mine.score) / PER_CHANCE - noise;
  if (!a.samples) return x <= 0.05 ? 'good' : x <= 0.2 ? 'slip' : 'mistake';
  return x <= 0.015 ? 'good' : x <= 0.07 ? 'slip' : x <= 0.2 ? 'mistake' : 'blunder';
}

export function reviewRamsch(v: View, chosen: Card, advice: PlayAdvice, names?: Names): MoveReview {
  const p = readRamsch(v, names);
  const best = advice.options[0]!;
  const mine = advice.options.find((o) => o.card === chosen) ?? best;
  const same = sameCard(p, chosen, best.card);
  const verdict = same ? 'best' : verdictOf(advice, best, mine);
  const base = {
    verdict,
    lost: same ? 0 : Math.max(0, best.win - mine.win),
    lostPoints: same ? 0 : Math.max(0, mine.points - best.points),
  };
  if (p.legal.length === 1) return { ...base, text: `${t(chosen)} was your only legal card.`, reasons: [] };
  const found = consultRamsch(p);
  const forMine = found.filter((f) => f.hit.pro.includes(chosen) && f.hit.why(chosen));
  const forBest = found.filter((f) => f.hit.pro.includes(best.card) && f.hit.why(best.card));
  if (verdict === 'best' || verdict === 'good') {
    const reasons = forMine.slice(0, 2).map((f) => toReason(f, f.hit.why(chosen)));
    const yes =
      verdict === 'best'
        ? vary(p, 'yes', ['That is the card.', 'Right.', 'Yes.', 'Exactly.'])
        : vary(p, 'fine', ['Good enough.', 'Fine.', 'Nothing wrong with that.']);
    const text =
      reasons[0]?.text ??
      (verdict === 'best'
        ? 'No rule covers it, but the simulation likes it best.'
        : `${t(best.card)} is worth about the same.`);
    return {
      ...base,
      text: `${yes} ${text}`,
      ...(verdict === 'good' ? { better: best.card } : {}),
      reasons,
      ...firstSaying(reasons),
    };
  }
  const warned = found.filter(
    (f) => f.hit.con.includes(chosen) && f.hit.but?.(chosen) && !f.hit.con.includes(best.card),
  );
  const missed = forBest.filter((f) => !f.hit.pro.includes(chosen));
  const broke = [
    ...new Set([...warned, ...missed].sort((a, b) => b.weight - a.weight).map((f) => f.maxim.id)),
  ];
  const why = warned[0]?.hit.but?.(chosen) ?? missed[0]?.hit.why(best.card);
  const cost =
    advice.samples && base.lostPoints >= 2
      ? `On average that costs you about ${Math.round(base.lostPoints)} points.`
      : '';
  const text = [`Better was ${t(best.card)}.`, why ?? 'No rule says so, the simulation does.', cost]
    .filter(Boolean)
    .join(' ');
  const reasons = forBest.slice(0, 3).map((f) => toReason(f, f.hit.why(best.card)));
  const saying = [...warned, ...missed].map(sayingOf).find(Boolean);
  return { ...base, text, better: best.card, reasons, broke, ...(saying ? { saying } : {}) };
}
