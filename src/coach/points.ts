/** Counting to the finish: which trick decides, and which card would give the game away. */
import { type Card, pointsOf } from '../engine/index.ts';
import type { Maxim } from './maxim.ts';
import { after, isNull, type Pos } from './read.ts';
import { cap, cards, pts, t, vary } from './words.ts';

/** Is the game decided, as far as this player can count? */
export const decided = (p: Pos): 'won' | 'lost' | null =>
  isNull(p) ? null : p.need === 0 ? 'won' : p.theirs >= p.theirTarget ? 'lost' : null;

/** What is still at stake: the game, Schneider (31 points), or nothing. */
export function stake(p: Pos): 'game' | 'schneider' | 'nothing' {
  const d = decided(p);
  if (!d) return 'game';
  return (d === 'won' ? p.theirs : p.have) >= 31 ? 'nothing' : 'schneider';
}

const total = (p: Pos, c: Card): number => p.have + p.pot + pointsOf(c);

const decides: Maxim = {
  id: 'this-trick-decides',
  rule: 'Count. If this trick takes you over the line, take it.',
  level: 'kreuz',
  saying: 'gewonnen-verloren',
  look(p) {
    if (isNull(p) || p.legal.length < 2 || decided(p)) return null;
    const pro = p.legal.filter((c) => {
      const a = after(p, c);
      return a.sure && a.pot >= p.need;
    });
    if (!pro.length || pro.length === p.legal.length) return null;
    return {
      pro,
      con: p.legal.filter((c) => !pro.includes(c)),
      weight: 1,
      saying: p.solo ? 'gewonnen-verloren' : undefined,
      why: (c) =>
        p.turn === 0
          ? vary(p, 'td', [
              `You need ${p.need} more. ${t(c)} brings at least ${pointsOf(c)} and nobody can stop it, so the game is ${p.solo ? 'won' : 'yours'}.`,
              `${t(c)} cannot be beaten and brings you to ${total(p, c)} or more. That is the game.`,
            ])
          : `This trick decides: with ${t(c)} ${p.solo ? 'you have' : 'your side has'} ${total(p, c)}, and ${p.target} is enough.`,
      but: () =>
        `${cards(pro.slice(0, 3), 'or')} would have ended it: you needed ${p.need} more, and this trick had them.`,
      head: () => 'that decides it',
      think: (c) => [
        p.turn === 0
          ? `Which card makes ${p.target} for certain? ${t(c)}: at least ${pointsOf(c)} points, and nobody can take it away.`
          : `${p.pot} on the table and ${pointsOf(c)} from me: that makes ${total(p, c)}. Enough.`,
      ],
    };
  },
};

const mustStop: Maxim = {
  id: 'must-stop-them',
  rule: 'If letting the trick go loses the game, do not let it go.',
  level: 'kreuz',
  look(p) {
    if (isNull(p) || p.turn === 0 || p.legal.length < 2 || decided(p)) return null;
    const lose = (c: Card): boolean => {
      const a = after(p, c);
      return a.lost && p.theirs + a.pot >= p.theirTarget;
    };
    const con = p.legal.filter(lose);
    const pro = p.legal.filter((c) => !lose(c));
    if (!con.length || !pro.length) return null;
    // Is there no way to let it go cheaply? Then it has to be won, whatever the card.
    const must = pro.every((c) => !after(p, c).lost);
    const them = p.solo ? 'the defenders' : 'the declarer';
    const have = p.solo ? 'have' : 'has';
    const skat = p.solo ? '' : ', without counting the skat';
    // What they reach at least if they get it: the points on the table and the cheapest card I could give.
    const least = Math.min(...con.map((x) => p.theirs + after(p, x).pot));
    return {
      pro,
      con,
      weight: 0.97,
      why: (c) =>
        must
          ? `If this trick goes to ${them}, they have at least ${least}${skat}, and the game is over. You have to take it.`
          : `A few more points on this trick and ${them} ${have} the game. ${t(c)} ${after(p, c).lost ? 'keeps it open' : 'does not give them any'}.`,
      but: (c) => `${t(c)} took ${them} to ${p.theirs + after(p, c).pot}${skat}. That was the game.`,
      head: () => (must ? 'you have to take this one' : 'not one point more'),
      think: (c) => [
        `${cap(them)} ${have} ${p.theirs}, with ${pts(p.pot)} on the table.`,
        must
          ? 'If this one goes, it is over.'
          : after(p, c).lost
            ? 'This one goes. But a few points more on it, and it is over.'
            : 'With a fat card on it this trick would be the last one that counts.',
      ],
    };
  },
};

const thirtyOne: Maxim = {
  id: 'out-of-schneider',
  rule: 'When the game is lost, 31 points still save you a step.',
  level: 'kreuz',
  saying: 'schneider-leute',
  look(p) {
    if (p.legal.length < 2 || decided(p) !== 'lost' || p.have >= 31) return null;
    const pro = p.legal.filter((c) => {
      const a = after(p, c);
      return a.sure && p.have + a.pot >= 31;
    });
    if (!pro.length || pro.length === p.legal.length) return null;
    return {
      pro,
      weight: 0.9,
      why: (c) =>
        `The game is gone, but 31 points get you out of Schneider. ${t(c)} ${p.turn === 0 ? 'cannot be beaten and' : ''} makes ${total(p, c)}.`.replace(
          / {2,}/g,
          ' ',
        ),
      head: () => 'out of Schneider',
      think: (c) => [`What is left to play for? 31. ${t(c)} makes ${total(p, c)}.`],
    };
  },
};

const keepSchneider: Maxim = {
  id: 'keep-them-schneider',
  rule: 'When the game is won, keep the other side below 31 if it costs nothing.',
  level: 'kreuz',
  look(p) {
    if (isNull(p) || p.turn === 0 || p.legal.length < 2 || decided(p) !== 'won' || p.theirs >= 31)
      return null;
    const out = (c: Card): boolean => {
      const a = after(p, c);
      return a.lost && p.theirs + a.pot >= 31;
    };
    const con = p.legal.filter(out);
    const pro = p.legal.filter((c) => !out(c));
    if (!con.length || !pro.length) return null;
    const them = p.solo ? 'the defenders' : 'the declarer';
    return {
      pro,
      con,
      weight: 0.85,
      // A defender does not know what the skat adds for the declarer.
      why: (c) =>
        p.solo
          ? `The game is won. ${t(c)} keeps the defenders below 31, and Schneider is worth a step more.`
          : `The game is won. ${t(c)} keeps the declarer below 31 in tricks. If the skat is thin too, they are Schneider, and that is worth a step more.`,
      but: (c) => `${t(c)} let ${them} out of Schneider: ${p.theirs + after(p, c).pot} points.`,
      head: () => `keep ${them} below 31`,
      think: () => [
        p.solo
          ? `The game is won. They have ${p.theirs}: can I keep them below 31?`
          : `The game is won. The declarer has ${p.theirs} and the skat: can we keep them below 31?`,
      ],
    };
  },
};

export const POINTS: readonly Maxim[] = [decides, mustStop, thirtyOne, keepSchneider];
