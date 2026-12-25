/** Small judgments that several maxims share: what a card is worth to me later, and what others will do. */
import {
  type Card,
  GRAND,
  isFull,
  isJack,
  isVoid,
  type Lead,
  pointsOf,
  R10,
  RA,
  rankOf,
  suitOf,
  TRUMP,
} from '../engine/index.ts';
import {
  after,
  chance,
  handBeats,
  higherOut,
  isBoss,
  isNull,
  isSuitGame,
  isTrumpCard,
  mayHold,
  type Pos,
  type SuitView,
  sideSuits,
} from './read.ts';

/** A defender with a choice to make. */
export const defends = (p: Pos): boolean => !p.solo && !isNull(p) && p.legal.length > 1;
export const declVoid = (p: Pos, s: Lead): boolean => isVoid(p.k, p.decl, s);
export const declMayRuff = (p: Pos): boolean => mayHold(p, p.decl, TRUMP);

export const held = (p: Pos): SuitView[] => sideSuits(p).filter((s) => s.mine.length > 0);
export const sidesOf = (p: Pos): Card[] => p.legal.filter((c) => !isTrumpCard(p, c));
export const lineOf = (p: Pos, c: Card): SuitView => p.suits[suitOf(c)];
export const aceOf = (c: Card): Card => suitOf(c) * 8 + RA;
export const tenOf = (c: Card): Card => suitOf(c) * 8 + R10;
export const hasOut = (s: SuitView, rank: number): boolean => s.out.some((c) => rankOf(c) === rank);
/** Opponents who may still trump. */
export const foesMayTrump = (p: Pos): boolean =>
  ([0, 1, 2] as const).some((s) => s !== p.me && s !== p.partner && mayHold(p, s, TRUMP));

/** A ten in a side suit whose ace has not been seen. */
export const looseTen = (p: Pos, c: Card): boolean =>
  !isTrumpCard(p, c) && rankOf(c) === R10 && hasOut(lineOf(p, c), RA);

/** The one small card that protects a loose ten. */
export function isGuard(p: Pos, c: Card): boolean {
  if (isTrumpCard(p, c)) return false;
  const s = lineOf(p, c);
  return s.mine.length === 2 && s.mine[1] === c && looseTen(p, s.mine[0]!);
}

/**
 * What I lose by parting with a card, beyond its points. On a trick that is lost anyway, over 576 simulated positions of
 * defenders, one card point cost about one win in 100. On the same scale a trump dud cost 4 to 5, a jack 11 although it
 * counts 2, the trump queen as much as the jack, the trump ace and ten 25, and the small card next to a loose ten 8.
 */
export function keepValue(p: Pos, c: Card): number {
  if (isTrumpCard(p, c)) {
    if (isBoss(p, c)) return 14;
    if (isJack(c)) return 8;
    return isFull(c) ? 15 : pointsOf(c) ? 7.5 : 4;
  }
  const s = lineOf(p, c);
  if (isBoss(p, c) && s.out.length > 0) return p.solo || !foesMayTrump(p) ? 10 : isFull(c) ? 3 : 1;
  if (isGuard(p, c)) return 7;
  if (looseTen(p, c)) return s.mine.length === 1 ? -3 : 2;
  return s.mine.length === 1 && p.trumps.length > 0 ? -1 : 0;
}
export const cost = (p: Pos, c: Card): number => pointsOf(c) + keepValue(p, c);

/**
 * How much a full is in danger if I keep it, 0..7. The one in most danger goes on a safe trick first.
 */
export function danger(p: Pos, c: Card): number {
  if (isTrumpCard(p, c)) return higherOut(p, c).length ? 6 : 1;
  const s = lineOf(p, c);
  const other = s.mine.find((x) => x !== c && isFull(x));
  if (looseTen(p, c)) return s.mine.length === 1 ? 7 : 5;
  if (!foesMayTrump(p)) return 0;
  // In a Grand the few jacks cannot trump everything: fulls that nobody can beat win tricks by themselves.
  if (p.game === GRAND && s.mine.length <= 4 && (p.solo || !isVoid(p.k, p.decl, s.suit)))
    // Two of them in one suit rarely both get home: one goes on a safe trick.
    return other === undefined ? 1 : rankOf(c) === RA ? 3 : 2.6;
  // An ace next to its ten: one point more, and the ten takes over its job.
  if (rankOf(c) === RA && other !== undefined) return 4.5;
  if (!p.solo && isVoid(p.k, p.decl, s.suit)) return 4;
  return s.mine.length >= 4 ? 3.8 : 2.5;
}

/** A small card from a suit whose highest card is a full of mine. */
export function underBoss(p: Pos, c: Card): boolean {
  if (isTrumpCard(p, c) || pointsOf(c) > 0 || isBoss(p, c)) return false;
  const top = lineOf(p, c).mine[0]!;
  return isFull(top) && isBoss(p, top);
}

/**
 * The same for a defender on lead. A fresh suit of five or more in a suit game is the exception: the declarer often has
 * none of it and would trump the ace at once.
 */
export const underAceLead = (p: Pos, c: Card): boolean =>
  underBoss(p, c) && !(isSuitGame(p) && !lineOf(p, c).rounds && lineOf(p, c).mine.length >= 5);

/** The fulls among these cards, most endangered first. */
export const byDanger = (p: Pos, cs: readonly Card[]): Card[] =>
  cs.filter(isFull).sort((a, b) => danger(p, b) - danger(p, a) || pointsOf(b) - pointsOf(a));

/** The declarer led a ten whose ace is still out. Nobody does that without holding the ace as well. */
export const tenWithAce = (p: Pos): boolean =>
  !p.solo &&
  p.turn === 1 &&
  p.v.leader === p.decl &&
  p.top !== null &&
  !isTrumpCard(p, p.top) &&
  rankOf(p.top) === R10 &&
  hasOut(lineOf(p, p.top), RA);

/**
 * Rough chance that my partner, still to play, can beat what is on the table now. The declarer does not lead at
 * random: a card that partner could beat is led less often than chance would have it. How much less depends on who
 * plays: over 570 simulated deals a plain count of 51% was true in 40% of the cases, in the 100 of them played by
 * the strongest computer player it was about right. The exponent goes the middle way.
 */
export function partnerTakes(p: Pos): number {
  if (!p.partnerAfter || p.top === null || p.lead === null) return 0;
  const x = chance(p, (w) => handBeats(p, w[p.partner!], p.lead!, p.top!));
  return (tenWithAce(p) ? x * 0.35 : x) ** 1.3;
}

/** My winning cards in this trick, if I may still choose between winning and not winning. */
export const winnersOf = (p: Pos): Card[] => p.legal.filter((c) => after(p, c).mine);
