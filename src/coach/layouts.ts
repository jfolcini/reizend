/**
 * "Play as if your partner had the ten." Near the end of a deal the choice often matters in one kind of layout only.
 * This file deals out the hidden cards many times, solves each layout for two candidate cards and looks for the
 * one hidden card (or void) that tells the layouts apart. It never looks at the real hands.
 */
import { load, movesReaching } from '../ai/solver.ts';
import {
  type Card,
  type Lead,
  NULL,
  pointsOf,
  popcount,
  type Seat,
  sumPoints,
  TRUMP,
} from '../engine/index.ts';
import { classMask, isNull, type Pos, type World, worlds } from './read.ts';
import { leadName, t, who, whoI } from './words.ts';

export interface Key {
  seat: Seat;
  /** The hidden card that decides … */
  card?: Card;
  /** … or the suit this player must not have any more. */
  void?: Lead;
  /** Share of all layouts in which the choice matters. */
  share: number;
  /** Whenever the key fits, the better card wins and the other one does not. Otherwise it only may. */
  firm: boolean;
  /** What happens in the other layouts. */
  otherwise: 'lost' | 'won' | 'mixed';
}

/** The finding as a sentence, second person. */
export function keyText(p: Pos, k: Key, best: Card, other: Card): string {
  const whom = who(p, k.seat);
  const win = isNull(p)
    ? p.solo
      ? 'usually gets you through'
      : 'usually catches the declarer'
    : p.solo
      ? 'usually wins the game'
      : 'usually beats the declarer';
  const rest =
    k.otherwise === 'lost'
      ? ' If not, nothing helps.'
      : k.otherwise === 'won'
        ? ' If not, you probably win either way.'
        : '';
  const condition =
    k.card !== undefined ? `${whom} has ${t(k.card)}` : `${whom} has no ${leadName(k.void!)} left`;
  // "If … it wins" is only claimed if the layouts bear it out. Otherwise it is the case in which the choice counts most.
  if (!k.firm)
    return `The choice matters above all if ${condition}. Play as if that were so, and ${t(best)} is the card.`;
  return k.card !== undefined
    ? `It all depends on ${t(k.card)}. If ${whom} has it, ${t(best)} ${win} and ${t(other)} does not.${rest}`
    : `It all depends on whether ${condition}. If so, ${t(best)} ${win} and ${t(other)} does not.${rest}`;
}

/** The same as two thoughts, first person. */
export function keyThoughts(p: Pos, k: Key, best: Card): string[] {
  const whom = whoI(p, k.seat);
  const else_ = k.otherwise === 'mixed' ? 'it matters less' : 'it hardly matters';
  return k.card !== undefined
    ? [
        `What do I not know? Where ${t(k.card)} is.`,
        `If ${whom} has it, ${t(best)} is the card. If not, ${else_}. So I play for that.`,
      ]
    : [
        `What do I not know? Whether ${whom} still has ${leadName(k.void!)}.`,
        `If not, ${t(best)} is the card. Otherwise ${else_}. So I play for that.`,
      ];
}

/** At most this many cards per hand: beyond that solving takes too long for an answer on the spot. */
export const LAYOUT_DEPTH = 6;

/** The legal cards after which the acting side still wins this layout with best play by everybody, as a mask. */
function winning(p: Pos, w: World): number {
  let hidden = 0;
  for (const s of [0, 1, 2] as Seat[])
    if (s !== p.me && !(p.v.open && s === p.decl))
      for (let m = w[s]; m; m &= m - 1) hidden += pointsOf(31 - Math.clz32(m & -m));
  const skat = p.k.skatPoints ?? sumPoints(p.k.unseen) - hidden;
  load({
    game: p.game,
    declarer: p.decl,
    hands: w,
    leader: p.v.leader,
    trick: p.v.trick,
    points: p.k.declarerPoints + skat,
  });
  const reached = movesReaching(p.solo ? p.target : p.theirTarget);
  // In Null the solver reports the cards after which the declarer has to take a trick.
  return (p.game === NULL) === p.solo ? ~reached : reached;
}

/** Finds what tells the layouts apart in which `best` wins and `other` does not. Null if nothing does. */
export function keyCard(p: Pos, best: Card, other: Card, n = 90): Key | null {
  if (p.left > LAYOUT_DEPTH || p.k.cardsLeft.some((c) => c > LAYOUT_DEPTH)) return null;
  const all = worlds(p).slice(0, n);
  if (all.length < 20) return null;
  const good: World[] = [];
  const rest: World[] = [];
  let restWon = 0;
  let restLost = 0;
  let restOther = 0;
  for (const w of all) {
    const r = winning(p, w);
    const a = (r >>> best) & 1;
    const b = (r >>> other) & 1;
    if (a && !b) good.push(w);
    else {
      rest.push(w);
      if (a && b) restWon++;
      else if (!a && !b) restLost++;
      else restOther++;
    }
  }
  // In these layouts the other card is the better one: that is a choice between two hopes, not one card that decides.
  if (restOther > good.length * 0.2) return null;
  if (good.length < Math.max(4, all.length * 0.05) || rest.length < 5) return null;
  const seats = ([0, 1, 2] as Seat[]).filter((s) => s !== p.me && !(p.v.open && s === p.decl));
  let top: { seat: Seat; card?: Card; void?: Lead; firm: boolean; score: number } | null = null;
  const consider = (
    key: { seat: Seat; card?: Card; void?: Lead },
    test: (w: World) => boolean,
    bonus: number,
  ): void => {
    const yes = good.filter(test).length;
    const no = rest.filter(test).length;
    const tp = yes / good.length;
    const fp = no / rest.length;
    const score = tp - fp + bonus;
    if (tp >= 0.93 && tp - fp >= 0.45 && (!top || score > top.score))
      top = { ...key, firm: yes / (yes + no) >= 0.85, score };
  };
  for (const seat of seats) {
    for (const card of p.k.unseen)
      consider({ seat, card }, (w) => ((w[seat] >>> card) & 1) === 1, pointsOf(card) >= 10 ? 0.05 : 0);
    for (const l of [0, 1, 2, 3, TRUMP] as Lead[]) {
      const mask = classMask(p, l);
      if (mask) consider({ seat, void: l }, (w) => popcount(w[seat] & mask) === 0, 0);
    }
  }
  if (!top) return null;
  const { score: _, ...key } = top as Omit<Key, 'share' | 'otherwise'> & { score: number };
  const otherwise = restLost >= rest.length * 0.8 ? 'lost' : restWon >= rest.length * 0.8 ? 'won' : 'mixed';
  return { ...key, share: good.length / all.length, otherwise };
}
