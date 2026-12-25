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

/** The layouts, by what the two cards do in them. */
interface Sorted {
  /** The better card wins, the other one does not. */
  good: World[];
  rest: World[];
  /** Of the rest: won with both cards, lost with both, won with the other card only. */
  both: number;
  neither: number;
  other: number;
}

function sorted(p: Pos, all: readonly World[], best: Card, other: Card): Sorted {
  const out: Sorted = { good: [], rest: [], both: 0, neither: 0, other: 0 };
  for (const w of all) {
    const wins = winning(p, w);
    const [mine, theirs] = [(wins >>> best) & 1, (wins >>> other) & 1];
    if (mine && !theirs) {
      out.good.push(w);
      continue;
    }
    out.rest.push(w);
    if (mine) out.both++;
    else if (theirs) out.other++;
    else out.neither++;
  }
  return out;
}

/** Something that is true in some layouts and not in others: where a card lies, or who is out of a suit. */
interface Clue {
  seat: Seat;
  card?: Card;
  void?: Lead;
  holds: (w: World) => boolean;
  /** Aces and tens are what people think about anyway, so they win a tie. */
  bonus: number;
}

function* clues(p: Pos): Generator<Clue> {
  const hidden = ([0, 1, 2] as Seat[]).filter((s) => s !== p.me && !(p.v.open && s === p.decl));
  for (const seat of hidden) {
    for (const card of p.k.unseen)
      yield {
        seat,
        card,
        holds: (w) => ((w[seat] >>> card) & 1) === 1,
        bonus: pointsOf(card) >= 10 ? 0.05 : 0,
      };
    for (const l of [0, 1, 2, 3, TRUMP] as Lead[]) {
      const mask = classMask(p, l);
      if (mask) yield { seat, void: l, holds: (w) => popcount(w[seat] & mask) === 0, bonus: 0 };
    }
  }
}

/** The clue that fits nearly all good layouts and as few of the others as possible. */
function bestClue(p: Pos, { good, rest }: Sorted): (Clue & { firm: boolean }) | null {
  let top: (Clue & { firm: boolean }) | null = null;
  let record = 0;
  for (const clue of clues(p)) {
    const yes = good.filter(clue.holds).length;
    const no = rest.filter(clue.holds).length;
    const [fits, misfits] = [yes / good.length, no / rest.length];
    const score = fits - misfits + clue.bonus;
    if (fits < 0.93 || fits - misfits < 0.45 || score <= record) continue;
    record = score;
    top = { ...clue, firm: yes / (yes + no) >= 0.85 };
  }
  return top;
}

/** Finds what tells the layouts apart in which `best` wins and `other` does not. Null if nothing does. */
export function keyCard(p: Pos, best: Card, other: Card, n = 90): Key | null {
  if (p.left > LAYOUT_DEPTH || p.k.cardsLeft.some((c) => c > LAYOUT_DEPTH)) return null;
  const all = worlds(p).slice(0, n);
  if (all.length < 20) return null;
  const s = sorted(p, all, best, other);
  // In these layouts the other card is the better one: that is a choice between two hopes, not one card that decides.
  if (s.other > s.good.length * 0.2) return null;
  if (s.good.length < Math.max(4, all.length * 0.05) || s.rest.length < 5) return null;
  const clue = bestClue(p, s);
  if (!clue) return null;
  const { seat, card, void: lead, firm } = clue;
  const most = s.rest.length * 0.8;
  return {
    seat,
    ...(card === undefined ? {} : { card }),
    ...(lead === undefined ? {} : { void: lead }),
    firm,
    share: s.good.length / all.length,
    otherwise: s.neither >= most ? 'lost' : s.both >= most ? 'won' : 'mixed',
  };
}
