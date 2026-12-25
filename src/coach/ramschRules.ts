/**
 * What good players say about a Ramsch, as rules that recognize a position. Aces and tens are ballast here, small cards are
 * worth keeping, and a trick is something to give away.
 */
import { type Card, isDud, isFull, isJack, leadOf, pointsOf, RAMSCH, TRUMP } from '../engine/index.ts';
import type { Maxim } from './maxim.ts';
import { danger, higherOut, keepsLead, kin, lowerOut, type RamschPos, takes } from './ramschRead.ts';
import { cap, cards, count, leadName, leadOne, num, pts, seated, t, vary } from './words.ts';

type Rule = Maxim<RamschPos>;

const leads = (p: RamschPos): boolean => p.turn === 0 && p.legal.length > 1;
/** Has to follow and has a choice. */
const follows = (p: RamschPos): boolean =>
  p.lead !== null && p.legal.length > 1 && p.legal.every((c) => leadOf(c, RAMSCH) === p.lead);
/** Cannot follow, so anything may go. */
const throws = (p: RamschPos): boolean =>
  p.lead !== null && p.legal.some((c) => leadOf(c, RAMSCH) !== p.lead);
const highest = (cs: readonly Card[]): Card | undefined =>
  [...cs].sort((a, b) => Number(isJack(b)) - Number(isJack(a)) || b - a)[0];
const whom = (p: RamschPos): string => (p.topSeat === null ? '' : seated(p.names, p.me, p.topSeat));

/** The cards that would cause the most trouble later, worst first. */
const worst = (p: RamschPos, cs: readonly Card[]): Card[] =>
  [...cs].sort((a, b) => danger(p, b) - danger(p, a) || pointsOf(b) - pointsOf(a) || b - a);

const wayOut: Rule = {
  id: 'ramsch-way-out',
  rule: 'On lead, play a card that somebody else has to take.',
  level: 'ramsch',
  look(p) {
    if (!leads(p)) return null;
    const pro = p.legal.filter((c) => kin(p, c).length > 0 && keepsLead(p, c) <= 0.25);
    if (!pro.length) return null;
    return {
      pro,
      weight: 0.7,
      why(c) {
        const over = higherOut(p, c).length;
        const kind = leadName(leadOf(c, RAMSCH));
        return lowerOut(p, c).length === 0
          ? `${t(c)} gives the lead away: ${over === 1 ? `the ${leadOne(leadOf(c, RAMSCH))} that is still out is` : `all ${num(over)} ${kind} that are out are`} higher.`
          : `${t(c)} probably gives the lead away: ${num(over)} of the ${num(kin(p, c).length)} ${kind} that are out are higher.`;
      },
      head: () => 'give the lead away',
      think: (c) => [
        'I am on lead, and in a Ramsch that is the wrong place to be. Which card does somebody else have to take?',
        `${t(c)}: ${lowerOut(p, c).length ? 'most of what is out there is higher' : 'everything that is out there is higher'}.`,
      ],
    };
  },
};

const jackEarly: Rule = {
  id: 'ramsch-jack-early',
  rule: 'Lead a jack early, while the others still have jacks to follow with.',
  level: 'ramsch',
  look(p) {
    if (!leads(p) || !p.jacks.length || p.jacksOut.length < 2 || p.left < 6) return null;
    return {
      pro: p.jacks,
      weight: 0.5,
      why: (c) =>
        `${t(c)} now, with ${num(p.jacksOut.length)} jacks still out: a round of jacks is worth 6 points at most, and later such a trick gets fat.`,
      head: () => 'while jacks are cheap',
      think: (c) => [
        `${p.jacks.length === 1 ? 'I hold one jack' : `I hold ${num(p.jacks.length)} jacks`}. Sooner or later ${t(c)} takes a trick.`,
        'Now that costs little. Later the others throw their aces on it.',
      ],
    };
  },
};

const under: Rule = {
  id: 'ramsch-highest-under',
  rule: 'Stay under the trick with the highest card that fits.',
  level: 'ramsch',
  look(p) {
    if (!follows(p)) return null;
    const below = p.legal.filter((c) => takes(p, c) === 0);
    const best = highest(below);
    if (best === undefined || below.length < 2) return null;
    return {
      pro: [best],
      con: below.filter((c) => c !== best && (isDud(c) || pointsOf(best) - pointsOf(c) >= 6)),
      weight: 0.7,
      why: (c) => {
        const keep = below.filter((x) => x !== c);
        return `${t(c)} stays under ${t(p.top!)}, and it is the highest that does. Keep ${cards(keep.slice(-2))} for later.`;
      },
      but: (c) => `${t(best)} would have stayed under ${t(p.top!)} too, and you will miss ${t(c)} later.`,
      head: () => `just under ${t(p.top!)}`,
      think: (c) => [
        `${t(p.top!)} is on top. What fits under it? ${cap(cards(below))}.`,
        `The highest of them goes, ${t(c)}. The small ones save me later.`,
      ],
    };
  },
};

const takeHigh: Rule = {
  id: 'ramsch-take-it-high',
  rule: 'If the trick is yours anyway, take it with your highest card.',
  level: 'ramsch',
  look(p) {
    if (!follows(p) || p.after.length || !p.legal.every((c) => takes(p, c) === 1)) return null;
    const best = highest(p.legal)!;
    return {
      pro: [best],
      con: p.legal.filter((c) => c !== best),
      weight: 0.65,
      why: (c) =>
        `You cannot get under ${t(p.top!)}, so the trick is yours. Take it with ${t(c)}, your highest, and it is out of the way.`,
      but: (c) =>
        `The trick was yours in any case. With ${t(best)} you would have been rid of your highest card, not of ${t(c)}.`,
      head: () => 'take it with the highest',
      think: (c) => [
        `Can I get under ${t(p.top!)}? No, everything I have is higher.`,
        `Then the trick is mine, and it takes my worst card along: ${t(c)}.`,
      ],
    };
  },
};

const throwFull: Rule = {
  id: 'ramsch-throw-full',
  rule: 'As soon as you cannot follow, get rid of an ace or a ten.',
  level: 'ramsch',
  look(p) {
    if (!throws(p)) return null;
    const free = p.legal.filter((c) => takes(p, c) === 0);
    const fulls = worst(p, free.filter(isFull));
    if (!fulls.length) return null;
    const best = fulls.filter((c) => danger(p, c) >= danger(p, fulls[0]!) - 3);
    return {
      pro: best,
      con: free.filter((c) => isDud(c)),
      weight: 0.8,
      why: (c) =>
        vary(p, 'throw', [
          `You have no ${leadName(p.lead!)}, so ${t(c)} can go: ${pointsOf(c)} points that ${whom(p)} gets now and not you later.`,
          `You cannot follow. That is the moment for ${t(c)}, ${pointsOf(c)} points that are off your hands.`,
        ]),
      but: (c) => `You could have thrown ${cards(best, 'or')} here. ${t(c)} was no danger to you.`,
      head: () => 'off your hands',
      think: (c) => [
        `I have no ${leadName(p.lead!)} and may throw what I like.`,
        `What would hurt me most later? ${t(c)}. Off it goes, onto a trick that is not mine.`,
      ],
    };
  },
};

const throwDanger: Rule = {
  id: 'ramsch-throw-danger',
  rule: 'With no ace or ten to throw, get rid of the card that would take a trick later.',
  level: 'ramsch',
  look(p) {
    if (!throws(p)) return null;
    const free = p.legal.filter((c) => takes(p, c) === 0);
    if (free.some(isFull) || free.length < 2) return null;
    const ranked = worst(p, free);
    const pro = ranked.filter((c) => danger(p, c) >= danger(p, ranked[0]!) - 1);
    if (pro.length === free.length) return null;
    return {
      pro,
      con: free.filter((c) => isDud(c) && lowerOut(p, c).length === 0),
      weight: 0.55,
      why: (c) =>
        `${t(c)} is the card most likely to catch a trick later${lowerOut(p, c).length ? `: ${count(lowerOut(p, c).length, `lower ${leadOne(leadOf(c, RAMSCH))}`)} ${lowerOut(p, c).length === 1 ? 'is' : 'are'} still out` : ''}. Throw it now.`,
      but: (c) => `${t(c)} is a card you can always get under with. ${t(pro[0]!)} was the one to throw.`,
      head: () => 'the dangerous one',
      think: (c) => [
        `I have no ${leadName(p.lead!)} and may throw what I like.`,
        `Which card takes a trick later? ${t(c)} looks worst.`,
      ],
    };
  },
};

const noJackIn: Rule = {
  id: 'ramsch-no-jack-in',
  rule: 'Do not trump in a Ramsch: a jack on the trick only makes it yours.',
  level: 'ramsch',
  look(p) {
    if (!throws(p) || p.lead === TRUMP) return null;
    const con = p.jacks.filter((c) => p.legal.includes(c) && takes(p, c) > 0);
    if (!con.length || con.length === p.legal.length) return null;
    return {
      pro: [],
      con,
      weight: 0.6,
      why: () => '',
      but: (c) =>
        `${t(c)} trumps the trick and makes it yours, ${pts(p.pot + pointsOf(c))} ${p.after.length ? 'and whatever comes on top' : 'included'}.`,
    };
  },
};

const keepWayOut: Rule = {
  id: 'ramsch-keep-the-way-out',
  rule: 'Keep one small card to get rid of the lead with.',
  level: 'ramsch',
  look(p) {
    if (p.legal.length < 2 || p.turn === 0) return null;
    const exits = p.v.hand.filter((c) => !isJack(c) && kin(p, c).length > 0 && lowerOut(p, c).length === 0);
    const only = exits.length === 1 ? exits[0]! : undefined;
    if (only === undefined || !p.legal.includes(only)) return null;
    if (p.legal.every((c) => c === only || takes(p, c) > 0)) return null;
    return {
      pro: [],
      con: [only],
      weight: 0.5,
      why: () => '',
      but: (c) =>
        `${t(c)} was your only card that surely gives the lead away. Keep it for the moment you need it.`,
    };
  },
};

export const RAMSCH_MAXIMS: readonly Rule[] = [
  wayOut,
  jackEarly,
  under,
  takeHigh,
  throwFull,
  throwDanger,
  noJackIn,
  keepWayOut,
];
