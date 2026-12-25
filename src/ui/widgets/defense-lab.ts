/** What one card of a defender is worth, as measured by lab/defense.c. All numbers are wins of the two defenders. */
import data from '../../../data/lab/defense.json' with { type: 'json' };

export interface Compared {
  /** Win rates with the first and with the second way to play, on the same deals. */
  first: number;
  second: number;
  diff: number;
  se: number;
  n: number;
}
interface Rule extends Compared {
  groups?: readonly (Compared & { group: string })[];
}

export const DEALS = data.about.n;

/** One rule, or a group of its positions. Both cards are judged on the real deal, with open cards after them. */
export function rule(id: string, group?: string): Compared {
  const all: Rule | undefined = data.tests.find((t) => t.id === id)?.openCards;
  const found = group === undefined ? all : all?.groups?.find((g) => g.group === group);
  if (!found) throw new Error(`The lab has no "${id}"${group ? `, ${group}` : ''}`);
  return found;
}

export interface FirstCard {
  lead: string;
  /** Win rate minus the one of a small card from a long suit, on the same deals. */
  diff: number;
  se: number | null;
  n: number;
}
export type LeaderSeat = 'he plays next' | 'he plays last';
/** All leads, one of the seats, or one of the two cases in which people lead trumps after all. */
type LeadGroup = keyof typeof data.firstCards.openCards;

export const firstCards = (group: LeadGroup): readonly FirstCard[] => data.firstCards.openCards[group].leads;

/** One kind of them. */
export function firstCard(group: LeadGroup, lead: string): FirstCard {
  const found = firstCards(group).find((x) => x.lead === lead);
  if (!found) throw new Error(`The lab has no first card "${lead}"`);
  return found;
}

/** 0.226 -> 23: a win rate in games of a hundred. */
export const per100 = (x: number): number => Math.round(100 * x);

/** 0.057 -> "+6", in wins of a hundred. */
export function signed(x: number): string {
  const n = per100(x);
  return n === 0 ? '0' : `${n > 0 ? '+' : '−'}${Math.abs(n)}`;
}

/** 0.057 -> 6: a difference in words, "6 games of a hundred". */
export const wins = (x: number): number => Math.abs(per100(x));

/** In how many of a hundred deals the declarer has none of the suit in which you hold the ace and at most two more cards. */
export function outOf(trick: string): number {
  const found = data.declarerOutOfTheAceSuit.upToThreeCards.find((x) => x.group === trick);
  if (!found) throw new Error(`The lab has no "${trick}"`);
  return per100(found.out);
}
