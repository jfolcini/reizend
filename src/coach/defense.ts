/** What defenders tell each other after the deal. Sections 6 and 7 of docs/knowledge.md. */
import {
  type Card,
  isDud,
  isFull,
  isJack,
  isVoid,
  type Lead,
  leadOf,
  pointsOf,
  R9,
  R10,
  RA,
  rankOf,
  type Suit,
  suitOf,
  TRUMP,
} from '../engine/index.ts';
import { ledName } from './both.ts';
import {
  aceOf,
  byDanger,
  cost,
  danger,
  hasOut,
  held,
  lineOf,
  looseTen,
  partnerTakes,
  sidesOf,
  tenOf,
  tenWithAce,
  underAceLead,
  winnersOf,
} from './judge.ts';
import type { Maxim } from './maxim.ts';
import {
  after,
  foeTakes,
  following,
  higherOut,
  isBoss,
  isGrand,
  isNull,
  isSuitGame,
  isTrumpCard,
  mayHold,
  mustHold,
  type Pos,
  type SuitView,
  sideSuits,
} from './read.ts';
import {
  cap,
  cards,
  count,
  howOften,
  list,
  num,
  odds,
  onlyOdds,
  pts,
  suitName,
  suitOne,
  t,
  vary,
} from './words.ts';

const defends = (p: Pos): boolean => !p.solo && !isNull(p) && p.legal.length > 1;
const leads = (p: Pos): boolean => defends(p) && p.turn === 0;
const follows = (p: Pos): boolean => defends(p) && p.turn > 0;
/** The declarer plays right after me: "short way". */
const declarerNext = (p: Pos): boolean => following(p.me) === p.decl;
const declVoid = (p: Pos, s: Lead): boolean => isVoid(p.k, p.decl, s);
const declMayRuff = (p: Pos): boolean => mayHold(p, p.decl, TRUMP);
const partnerVoid = (p: Pos, s: Lead): boolean => p.partner !== null && isVoid(p.k, p.partner, s);
const early = (p: Pos, first: number, soon: number, later: number): number =>
  p.v.tricks.length === 0 ? first : p.v.tricks.length <= 3 ? soon : later;

/** Side suits in which my partner led a trick. */
const partnerLed = (p: Pos): Suit[] => {
  const out: Suit[] = [];
  for (const tr of p.v.tricks) {
    const l = leadOf(tr.cards[0]!, p.game);
    if (tr.leader === p.partner && l !== TRUMP && !out.includes(l as Suit)) out.push(l as Suit);
  }
  return out;
};

// ---------------------------------------------------------------------------------------------------------
// On lead

const shortToFriend: Maxim = {
  id: 'short-to-friend',
  rule: 'When your partner plays next, lead your short suit.',
  level: 'kontra',
  saying: 'freunde-kurz',
  look(p) {
    // Later in the deal other things count: who is out of what, and what is still worth a trick.
    if (!leads(p) || !isSuitGame(p) || declarerNext(p) || p.v.tricks.length > 3) return null;
    const open = held(p).filter((s) => s.rounds === 0);
    if (held(p).length < 2 || !open.length) return null;
    const min = Math.min(...open.map((s) => s.mine.length));
    const max = Math.max(...held(p).map((s) => s.mine.length));
    if (min > 2 || min === max) return null;
    const pro = open
      .filter((s) => s.mine.length === min)
      .flatMap((s) => s.mine.filter((c) => !looseTen(p, c) && !underAceLead(p, c)));
    if (!pro.length) return null;
    // No warning against the long suit: in the recorded deals it cost no more than any other lead.
    return {
      pro,
      weight: early(p, 0.85, 0.7, 0.35),
      why(c) {
        const s = lineOf(p, c);
        // A shorter suit may be there that has been opened already.
        const your = held(p).some((x) => x.mine.length < min) ? 'a' : 'your';
        if (s.mine.length === 1)
          return vary(p, 'stf1', [
            `Your partner plays next, so lead a short suit: ${t(c)}.`,
            `Short to the friend: your partner plays next, and ${t(c)} is your only ${suitOne(s.suit)}.`,
            `${t(c)} is your only ${suitOne(s.suit)} and your partner plays next. Once it is gone, you can trump or smear on ${suitName(s.suit)}.`,
          ]);
        return vary(p, 'stf2', [
          `Your partner plays next, so lead from ${your} short suit, ${suitName(s.suit)}.`,
          `Short to the friend: you hold only ${num(s.mine.length)} ${suitName(s.suit)}, and your partner plays next.`,
          `With your partner next and the declarer last, open ${your} short suit, ${suitName(s.suit)}. Your partner probably has the length there.`,
        ]);
      },
      head: () => 'your short suit',
      think: (c) => [
        'I lead, my partner plays next, the declarer last. That asks for a short suit.',
        `${p.v.tricks.length ? 'The shortest suit nobody has touched' : 'My shortest'} is ${suitName(suitOf(c))}: ${cards(lineOf(p, c).mine)}.`,
      ],
    };
  },
};

const longToFoe: Maxim = {
  id: 'long-to-foe',
  rule: 'When the declarer plays next, lead your long suit.',
  level: 'kontra',
  saying: 'freunde-kurz',
  look(p) {
    if (!leads(p) || !isSuitGame(p) || !declarerNext(p)) return null;
    const open = held(p).filter((s) => s.rounds === 0 && !declVoid(p, s.suit));
    if (held(p).length < 2 || !open.length) return null;
    const max = Math.max(...open.map((s) => s.mine.length));
    if (max < 3) return null;
    const pro = open
      .filter((s) => s.mine.length === max)
      .flatMap((s) => s.mine.filter((c) => !looseTen(p, c) && !underAceLead(p, c)));
    if (!pro.length) return null;
    return {
      pro,
      weight: early(p, 0.8, 0.55, 0.3),
      why(c) {
        const s = suitName(suitOf(c));
        // A longer suit may be there that has been opened already.
        const your = held(p).some((x) => x.mine.length > max) ? 'a' : 'your';
        const texts = [
          `The declarer plays next and your partner last, so lead ${your} long suit, ${s}.`,
          `The declarer sits in the middle. Lead ${your} long suit, ${s}, and let your partner answer last.`,
        ];
        if (lineOf(p, c).mine.length >= 4)
          texts.push(
            `Long to the foe: the declarer is probably short in ${s} and has to decide before your partner plays.`,
          );
        return vary(p, 'ltf', texts);
      },
      head: () => 'your long suit',
      think: (c) => [
        'I lead, the declarer plays next, my partner last. That asks for a long suit.',
        `I hold ${num(lineOf(p, c).mine.length)} ${suitName(suitOf(c))}. ${lineOf(p, c).mine.length >= 4 ? 'The declarer is probably short there and must decide in the middle' : 'The more of them I have, the fewer the declarer has, and they must decide in the middle'}.`,
      ],
    };
  },
};

const grandAces: Maxim = {
  id: 'grand-aces',
  rule: 'Against a Grand, lead your aces.',
  level: 'grand',
  saying: 'grand-aesse',
  look(p) {
    if (!leads(p) || !isGrand(p) || !declMayRuff(p)) return null;
    const tops = (s: SuitView): Card[] => s.mine.filter((c) => isFull(c) && isBoss(p, c));
    // With five cards and only one of them high the declarer is probably out of the suit and spends a jack.
    const lines = held(p).filter(
      (s) => tops(s).length > 0 && !declVoid(p, s.suit) && (s.mine.length <= 4 || tops(s).length === 2),
    );
    const pro = lines.flatMap(tops);
    if (!pro.length) return null;
    return {
      pro,
      weight: early(p, 0.8, 0.65, 0.45),
      why: (c) =>
        rankOf(c) === R10
          ? `${lineOf(p, c).mine[0] === c ? `${t(aceOf(c))} is gone, so ${t(c)} is as good as an ace` : `With ${t(aceOf(c))} next to it, ${t(c)} is as good as an ace`}. Cash it while you are on lead, a Grand gives you few chances.`
          : vary(p, 'ga', [
              `Against a Grand you lead aces: ${t(c)}. It wins, or it costs the declarer a jack.`,
              `Cash ${t(c)} now. In a Grand, the side on lead runs its tricks first.`,
              `Play ${t(c)} while you are on lead. Once the declarer runs a long suit, you may only be able to throw it away.`,
            ]),
      but: () => `You held ${cards(pro)}. Against a Grand, aces come first.`,
      head: (c) => (rankOf(c) === RA ? 'the ace, while you are on lead' : 'as good as an ace'),
      think: (c) => [
        'A Grand has four trumps and no more. Tempo decides: whoever is on lead cashes.',
        `I am on lead and I hold ${t(c)}. If I wait, I may never get in again.`,
      ],
    };
  },
};

const grandStrongSuit: Maxim = {
  id: 'grand-strong-suit',
  rule: 'Against a Grand without an ace, lead your strongest suit to find your partner’s ace.',
  level: 'grand',
  look(p) {
    if (!leads(p) || !isGrand(p) || p.v.tricks.length > 2) return null;
    if (held(p).some((s) => rankOf(s.mine[0]!) === RA)) return null;
    const open = held(p).filter((s) => !declVoid(p, s.suit) && s.rounds === 0);
    if (held(p).length < 2 || !open.length) return null;
    const power = (s: SuitView): number =>
      s.mine.length + s.mine.reduce((n, c) => n + (pointsOf(c) >= 10 ? 2 : pointsOf(c) >= 4 ? 1 : 0), 0);
    const best = Math.max(...open.map(power));
    const pro = open.filter((s) => power(s) === best).flatMap((s) => s.mine);
    return {
      pro,
      weight: 0.6,
      why: (c) =>
        vary(p, 'gs', [
          `You have no ace, so lead your strongest suit, ${suitName(suitOf(c))}, and look for your partner’s ace.`,
          `No ace to cash. ${cap(suitName(suitOf(c)))} is your strongest suit: if your partner has the ace there, you get several tricks in a row.`,
        ]),
      head: () => 'your strongest suit',
      think: (c) => [
        'A Grand, and no ace in my hand. My partner needs to have one.',
        `Where would it help me most? In ${suitName(suitOf(c))}: ${cards(lineOf(p, c).mine)}.`,
      ],
    };
  },
};

/**
 * A defender's ace in a suit nobody has touched is trumped far more often than the cards that are out suggest:
 * declarers empty the suits in which they miss the ace. So no odds here, only what is true either way.
 */
const aceEarly: Maxim = {
  id: 'ace-early',
  rule: 'Cash the highest card of a side suit before the declarer gets rid of the suit.',
  level: 'kontra',
  look(p) {
    if (!leads(p) || !isSuitGame(p)) return null;
    const tops = held(p)
      .map((s) => s.mine[0]!)
      .filter((c) => pointsOf(c) >= 3 && isBoss(p, c) && !declVoid(p, suitOf(c)) && after(p, c).foeMay);
    const pro = tops.filter((c) => lineOf(p, c).mine.length <= 3);
    const con = tops.filter((c) => isFull(c) && lineOf(p, c).mine.length >= 5);
    if (!pro.length && !con.length) return null;
    return {
      pro,
      con,
      weight: early(p, 0.25, 0.4, 0.5),
      why(c) {
        const name = suitName(suitOf(c));
        const top = rankOf(c) === RA ? '' : `${t(c)} is the highest ${suitOne(suitOf(c))} left. `;
        const it = top ? 'It' : t(c);
        return vary(p, 'ae', [
          `${top}${it} wins if the declarer still has ${name}. If not, it costs them a trump.`,
          `${top}Play ${top ? 'it' : t(c)} before the declarer throws ${name} away. The longer you wait, the more likely it gets trumped.`,
        ]);
      },
      but: (c) =>
        `You hold ${num(lineOf(p, c).mine.length)} ${suitName(suitOf(c))} yourself, so the declarer is probably out of them and trumps ${t(c)}.`,
      head: () => 'before the suit is thrown away',
      think: (c) => [
        `Does ${t(c)} go round? I cannot count on it: declarers empty the suits in which they miss the ace.`,
        'But waiting makes it worse, and a trump spent on it is a trump gone.',
      ],
    };
  },
};

const partnerRuffs: Maxim = {
  id: 'partner-can-trump',
  rule: 'Lead the suit your partner is out of, so that they can trump it.',
  level: 'ouvert',
  look(p) {
    if (!leads(p) || p.partner === null || !mayHold(p, p.partner, TRUMP)) return null;
    // Against a Grand my partner needs a jack for that, and usually has none.
    if (isGrand(p) && !mustHold(p, p.partner, TRUMP)) return null;
    const pro = held(p)
      .filter((s) => partnerVoid(p, s.suit) && !declVoid(p, s.suit))
      .flatMap((s) => s.mine);
    if (!pro.length) return null;
    // That my partner still has a trump is certain only now and then.
    const sure = mustHold(p, p.partner, TRUMP);
    return {
      pro,
      weight: sure ? 0.75 : 0.65,
      why: (c) => {
        const s = suitName(suitOf(c));
        if (mustHold(p, p.decl, suitOf(c)))
          return sure
            ? `Your partner is out of ${s} and has a trump, while the declarer still has to follow.`
            : `Your partner is out of ${s}, and the declarer still has to follow. If your partner has a trump left, the trick is yours.`;
        return sure
          ? `Your partner has no ${s} left, but a trump. Lead ${t(c)}.`
          : `Your partner has no ${s} left: with a trump they can take the trick, without one they can put points on it. Lead ${t(c)}.`;
      },
      but: undefined,
      head: () => (sure ? 'your partner can trump it' : 'your partner is out of the suit'),
      think: (c) => [
        `Who is out of what? My partner could not follow when ${suitName(suitOf(c))} were led.`,
        `So ${suitName(suitOf(c))} again: my partner trumps${sure ? '' : ' if they can'}, or puts points on it.`,
      ],
    };
  },
};

const returnSuit: Maxim = {
  id: 'partners-suit',
  rule: 'Without a better idea, bring your partner’s suit back.',
  level: 'kontra',
  look(p) {
    if (!leads(p)) return null;
    const suits = partnerLed(p).filter((s) => !declVoid(p, s) && !p.suits[s].dead && !partnerVoid(p, s));
    const pro = sidesOf(p).filter((c) => suits.includes(suitOf(c)) && !looseTen(p, c) && !underAceLead(p, c));
    if (!pro.length || pro.length === p.legal.length) return null;
    return {
      pro,
      weight: isGrand(p) ? 0.35 : 0.5,
      why: (c) =>
        vary(p, 'ps', [
          `Your partner opened ${suitName(suitOf(c))}: bring them back.`,
          `${cap(suitName(suitOf(c)))} was your partner’s idea. Every new suit is a gift to somebody, so return this one.`,
          `Return your partner’s suit, ${suitName(suitOf(c))}. A new suit could just as well help the declarer.`,
        ]),
      head: () => 'your partner’s suit',
      think: (c) => [
        `What did my partner want? They opened ${suitName(suitOf(c))}, and the declarer has followed so far.`,
      ],
    };
  },
};

const deadSuit: Maxim = {
  id: 'dead-suit',
  rule: 'Leave a suit once its ace and ten are gone and the declarer is out of it.',
  level: 'kontra',
  saying: 'ass-und-zehn',
  look(p) {
    if (!leads(p) || !declMayRuff(p)) return null;
    // As long as the declarer has to follow, a dead suit is a quiet lead. The rule is about free discards.
    const dead = held(p).filter((s) => s.dead && declVoid(p, s.suit) && !partnerVoid(p, s.suit));
    const con = declarerNext(p) ? [] : dead.flatMap((s) => s.mine);
    const live = held(p).filter((s) => !s.dead && !declVoid(p, s.suit));
    // Only worth saying as a reason if the suit has just been played.
    const last = p.v.tricks.at(-1);
    const again = dead.find((s) => last && s.suit === leadOf(last.cards[0]!, p.game));
    const pro = again ? live.flatMap((s) => s.mine) : [];
    if (!con.length && !pro.length) return null;
    return {
      pro,
      con,
      weight: 0.4,
      why: () =>
        `Ace and ten of ${suitName(again!.suit)} are gone and the declarer is out of them. Change the suit, or they throw a loser on it for nothing.`,
      but: (c) =>
        `Ace and ten of ${suitName(suitOf(c))} are gone and the declarer is out of the suit. They throw a loser on it, and it costs them nothing.`,
      head: () => 'a fresh suit',
      think: () => [
        `${cap(suitName(again!.suit))} again? Ace and ten are gone, and the declarer would throw a loser on it. Another suit.`,
      ],
    };
  },
};

const abc: Maxim = {
  id: 'abc',
  rule: 'If the declarer throws suit B on suit A, do not open suit C.',
  level: 'kontra',
  look(p) {
    if (!leads(p) || !isSuitGame(p)) return null;
    const d = p.discards.find((x) => x.seat === p.decl && x.on !== TRUMP);
    if (!d) return null;
    const c3 = sideSuits(p).find((s) => s.suit !== d.on && s.suit !== suitOf(d.card));
    if (!c3?.mine.length || declVoid(p, c3.suit) || c3.dead) return null;
    const on = suitName(d.on as Suit);
    return {
      pro: sidesOf(p).filter((c) => suitOf(c) !== c3.suit),
      con: c3.mine,
      weight: 0.4,
      why: () =>
        `The declarer threw ${t(d.card)} on ${on}, so ${suitName(c3.suit)} are probably their strong suit. Do not open them.`,
      but: () =>
        `The declarer threw ${t(d.card)} on ${on}. That points to strength in ${suitName(c3.suit)}, and you opened exactly that.`,
      head: () => `not ${suitName(c3.suit)}`,
      think: () => [
        `The declarer threw ${t(d.card)} on ${on}. Weak in ${on}, weak in ${suitName(suitOf(d.card))}: the strength is probably in ${suitName(c3.suit)}.`,
      ],
    };
  },
};

const feedVoid: Maxim = {
  id: 'feed-a-void',
  rule: 'Do not lead a suit the declarer is out of while they play last.',
  level: 'kontra',
  look(p) {
    if (!leads(p) || !isSuitGame(p) || declarerNext(p) || !declMayRuff(p)) return null;
    const con = held(p)
      .filter((s) => declVoid(p, s.suit) && !partnerVoid(p, s.suit))
      .flatMap((s) => s.mine);
    if (!con.length || con.length === p.legal.length) return null;
    return {
      pro: [],
      con,
      weight: 0.45,
      why: () => '',
      but: (c) =>
        `The declarer has no ${suitName(suitOf(c))} and plays last: they trump with a full or throw a loser away, as they like.`,
    };
  },
};

const forceRuffs: Maxim = {
  id: 'force-ruffs',
  rule: 'Make the declarer trump with your long suit while they play in the middle.',
  level: 'kontra',
  look(p) {
    if (!leads(p) || !isSuitGame(p) || !declarerNext(p) || !declMayRuff(p)) return null;
    // Only worth it if the declarer can run out of trumps before I do.
    if (p.trumps.length < 3) return null;
    const pro = held(p)
      .filter((s) => declVoid(p, s.suit))
      .flatMap((s) => s.mine.filter((c) => !looseTen(p, c)));
    if (!pro.length) return null;
    return {
      pro,
      weight: 0.62,
      why: (c) =>
        vary(p, 'fr', [
          `You hold ${num(p.trumps.length)} trumps and the declarer is out of ${suitName(suitOf(c))}. Every ruff costs them one, and some day yours may be longer.`,
          `Make the declarer trump: they have no ${suitName(suitOf(c))}, and with ${num(p.trumps.length)} trumps of your own you may outlast them.`,
        ]),
      head: () => 'make the declarer trump',
      think: (c) => [
        `I hold ${num(p.trumps.length)} trumps. How do I make the declarer run out first?`,
        `They have no ${suitName(suitOf(c))}: trumping costs them length, throwing something away leaves us the trick.`,
      ],
    };
  },
};

/** In a Grand the declarer has only a few jacks: every ruff costs one. */
const forceTheJacks: Maxim = {
  id: 'force-the-jacks',
  rule: 'Against a Grand, lead the suit the declarer is out of: every ruff costs a jack.',
  level: 'grand',
  look(p) {
    if (!leads(p) || !isGrand(p) || !declMayRuff(p)) return null;
    const pro = held(p)
      .filter((s) => declVoid(p, s.suit) && !partnerVoid(p, s.suit))
      .flatMap((s) => s.mine);
    if (!pro.length || pro.length === p.legal.length) return null;
    return {
      pro,
      weight: 0.6,
      why: (c) =>
        vary(p, 'fj', [
          `The declarer has no ${suitName(suitOf(c))} left. Lead them: they spend a jack or let you have the trick.`,
          `In a Grand the declarer has few trumps. ${cap(suitName(suitOf(c)))} cost them a jack, because they are out of the suit.`,
        ]),
      head: () => 'it costs them a jack',
      think: (c) => [
        `What hurts a Grand? Losing its jacks. ${cap(count(p.trumpsOut.length, 'jack is', 'jacks are'))} still out.`,
        `The declarer is out of ${suitName(suitOf(c))}. So they pay with a jack, or we get the trick.`,
      ],
    };
  },
};

/** Low from length: keeps the fulls together and looks for the partner's. */
const lowFromLength: Maxim = {
  id: 'low-from-length',
  rule: 'Against a Grand without an ace, a small card from your long suit asks your partner for theirs.',
  level: 'grand',
  look(p) {
    if (!leads(p) || !isGrand(p) || !declMayRuff(p)) return null;
    // Aces come first. This is for hands that have none.
    if (held(p).some((s) => isFull(s.mine[0]!) && isBoss(p, s.mine[0]!) && !declVoid(p, s.suit))) return null;
    const open = held(p).filter((s) => !declVoid(p, s.suit) && s.rounds === 0 && s.mine.length >= 3);
    if (!open.length || held(p).length < 2) return null;
    const max = Math.max(...open.map((s) => s.mine.length));
    const pro = open.filter((s) => s.mine.length === max).flatMap((s) => s.mine.filter((c) => isDud(c)));
    if (!pro.length || pro.length === p.legal.length) return null;
    return {
      pro,
      weight: 0.3,
      why: (c) => {
        const s = lineOf(p, c);
        const kept = s.mine.filter(isFull);
        return kept.length
          ? `A small one from your long suit: ${t(c)} gives your partner the chance to win, and ${cards(kept)} ${kept.length === 1 ? 'stays' : 'stay'} behind it.`
          : `${t(c)} from your long suit costs nothing. If your partner has a high ${suitOne(s.suit)}, you have found your suit.`;
      },
      head: () => 'low from the long suit',
      think: (c) => [
        `Which suit can we run against this Grand? I hold ${num(lineOf(p, c).mine.length)} ${suitName(suitOf(c))}.`,
        'A small one asks my partner: do you have something there?',
      ],
    };
  },
};

const pullTrumps: Maxim = {
  id: 'pull-declarers-trumps',
  rule: 'If you hold the highest trumps at the end, pull the declarer’s and cash your fulls.',
  level: 'ouvert',
  look(p) {
    if (!leads(p) || p.trumps.length === 0 || !declMayRuff(p)) return null;
    const boss = p.trumps.filter((c) => isBoss(p, c));
    const winners = sidesOf(p).filter((c) => isBoss(p, c) && pointsOf(c) >= 3);
    const out = p.trumpsOut.length;
    if (!boss.length || boss.length < out || !winners.length) return null;
    return {
      pro: boss,
      weight: 0.75,
      why: (c) =>
        `${cap(count(out, 'trump is', 'trumps are'))} still out and yours are higher. Pull ${out === 1 ? 'it' : 'them'} with ${t(c)}, then ${cards(winners)} ${winners.length === 1 ? 'is' : 'are'} safe.`,
      head: () => 'pull the last trumps',
      think: (c) => [
        `What can hurt ${cards(winners)}? Only a trump, and ${count(out, 'is', 'are')} out.`,
        `Mine is higher. ${t(c)} first, then the rest is ours.`,
      ],
    };
  },
};

const bossTrump: Maxim = {
  id: 'boss-trump',
  rule: 'A trump that nobody can beat is worth leading: your partner smears on it.',
  level: 'ouvert',
  look(p) {
    if (!leads(p) || p.v.tricks.length < 2 || p.need === 0) return null;
    // Early on it is better kept: it stops the declarer at a moment of my choice.
    const pro = p.trumps.filter((c) => isBoss(p, c));
    if (p.trumpsOut.length > 2 && p.trumps.length > 1 && !(pro.length >= 2 && p.left <= 5)) return null;
    if (!pro.length || pro.length === p.legal.length) return null;
    return {
      pro,
      weight: 0.45,
      why: (c) =>
        `Nothing beats ${t(c)}. Lead it: your partner can put a full on it${mustHold(p, p.decl, TRUMP) ? ', and it takes a trump out of the declarer’s hand' : declMayRuff(p) ? ', and if the declarer still has a trump, it has to come out' : ''}.`,
      head: () => 'a sure trick, your partner smears',
      think: (c) => [
        `Which trick is ours for certain? ${t(c)}, because nothing out there is higher.`,
        'My partner sees that too and can put points on it.',
      ],
    };
  },
};

/** A king or queen on top of my suit: beating it costs a full or a trump. */
const makePay: Maxim = {
  id: 'make-them-pay',
  rule: 'Without ace or ten, lead the king or queen of a suit: beating it costs a full or a trump.',
  level: 'ouvert',
  look(p) {
    if (!leads(p) || !isSuitGame(p) || !declMayRuff(p)) return null;
    const pro = held(p)
      .map((s) => s.mine[0]!)
      .filter((c) => {
        const above = higherOut(p, c);
        return (
          !isFull(c) && pointsOf(c) >= 3 && above.length > 0 && above.every(isFull) && !declVoid(p, suitOf(c))
        );
      });
    if (!pro.length || pro.length === p.legal.length) return null;
    const beats = (c: Card): string => list([...higherOut(p, c).map(t), 'a trump'], 'or');
    return {
      pro,
      weight: 0.3,
      why: (c) => {
        const above = higherOut(p, c);
        return vary(p, 'mp', [
          `${t(c)} makes the declarer pay: only ${beats(c)} beats it.`,
          `Nothing but ${beats(c)} beats ${t(c)}. If your partner has ${above.length === 1 ? t(above[0]!) : 'one of the two'}, so much the better.`,
        ]);
      },
      head: (c) => `it costs them ${beats(c)}`,
      think: (c) => [
        `What beats ${t(c)}? ${cap(beats(c))}.${lineOf(p, c).mine.some(isDud) ? ` A small ${suitOne(suitOf(c))} would let the declarer win cheaply.` : ' The declarer has to pay for it.'}`,
      ],
    };
  },
};

/** Nothing of mine in the suit can be caught. */
const quietLead: Maxim = {
  id: 'quiet-lead',
  rule: 'If nothing calls for a certain suit, lead one in which you have no points to lose.',
  level: 'kontra',
  look(p) {
    if (!leads(p) || !declMayRuff(p)) return null;
    const quiet = held(p).filter((s) => s.mine.every(isDud) && !(declVoid(p, s.suit) && !declarerNext(p)));
    const risky = held(p).some((s) => s.mine.some((c) => pointsOf(c) >= 3));
    const pro = quiet.flatMap((s) => s.mine);
    if (!pro.length || !risky || pro.length === p.legal.length) return null;
    return {
      pro,
      weight: 0.5,
      why: (c) =>
        `A quiet lead: you have no points in ${suitName(suitOf(c))}, so ${t(c)} gives nothing away and leaves your better suits alone.`,
      head: () => 'a quiet lead',
      think: (c) => [
        `Every suit I open can cost me something. In ${suitName(suitOf(c))} I have nothing to lose.`,
      ],
    };
  },
};

const noTrump: Maxim = {
  id: 'no-trump-lead',
  rule: 'As a defender, do not lead trumps without a reason.',
  level: 'kontra',
  look(p) {
    if (!leads(p) || !p.trumps.length || !sidesOf(p).length || !declMayRuff(p)) return null;
    if (pullTrumps.look(p) || bossTrump.look(p)) return null;
    return {
      pro: [],
      con: p.trumps,
      weight: p.trumps.length >= 4 ? 0.3 : 0.5,
      why: () => '',
      but: () =>
        partnerVoid(p, TRUMP)
          ? 'Drawing trumps is the declarer’s job. Yours are worth more when you choose the trick they go on.'
          : vary(p, 'nt', [
              'A trump from a defender does the declarer’s work: it pulls your partner’s trumps as well.',
              'Drawing trumps is the declarer’s job. You spend one of yours and probably one of your partner’s.',
            ]),
    };
  },
};

const tenSmall: Maxim = {
  id: 'ten-small',
  rule: 'Do not lead from a ten whose ace is still out.',
  level: 'kontra',
  look(p) {
    if (!leads(p) || !declMayRuff(p)) return null;
    const con: Card[] = [];
    for (const s of held(p)) {
      const ten = s.mine.find((c) => rankOf(c) === R10);
      if (ten === undefined || !hasOut(s, RA) || s.rounds > 0) continue;
      con.push(ten);
      if (s.mine.length === 2 && isDud(s.mine[1]!)) con.push(s.mine[1]!);
    }
    if (!con.length || con.length === p.legal.length) return null;
    return {
      pro: [],
      con,
      weight: declarerNext(p) ? 0.5 : 0.35,
      why: () => '',
      but: (c) =>
        rankOf(c) === R10
          ? `${t(aceOf(c))} is still out. If the declarer has it, ${t(c)} is gone.`
          : `${t(c)} leaves your ${t(tenOf(c))} bare while ${t(aceOf(c))} is still out.`,
    };
  },
};

const sharpTen: Maxim = {
  id: 'sharp-ten',
  rule: 'If only two fulls in one trick can still win, lead the ten and hope for your partner’s ace.',
  level: 'kontra',
  look(p) {
    if (!leads(p) || p.need === 0) return null;
    const tens = sidesOf(p).filter((c) => looseTen(p, c) && !declVoid(p, suitOf(c)));
    const fulls = [...p.hand.filter(isFull), ...p.k.fullsOut];
    // Ten and ace are 21. Whoever needs more needs another plan.
    if (!tens.length || p.need < 15 || p.need > 21 || p.left > 4) return null;
    // Without this ten and its ace there is not enough left.
    if (fulls.length > 3 || !p.k.fullsOut.includes(aceOf(tens[0]!))) return null;
    return {
      pro: tens,
      weight: 0.6,
      why: (c) =>
        `You still need ${p.need}, and only ${num(fulls.length)} fulls are left. Lead ${t(c)} and hope your partner has ${t(aceOf(c))}: that makes 21 in one trick.`,
      head: () => 'the sharp ten',
      think: (c) => [
        `We need ${p.need} more. One full is not enough by itself.`,
        `${t(c)} and ${t(aceOf(c))} together would. I cannot see the ace, so I play as if my partner had it.`,
      ],
    };
  },
};

const queenMiddle: Maxim = {
  id: 'no-queen-in-the-middle',
  rule: 'Do not lead a queen when the declarer plays next.',
  level: 'kontra',
  look(p) {
    if (!leads(p) || !declarerNext(p) || !declMayRuff(p)) return null;
    const con = sidesOf(p).filter(
      (c) =>
        pointsOf(c) === 3 &&
        !isBoss(p, c) &&
        lineOf(p, c).rounds === 0 &&
        lineOf(p, c).mine.some((x) => isDud(x)),
    );
    if (!con.length) return null;
    return {
      pro: [],
      con,
      weight: 0.25,
      why: () => '',
      but: (c) =>
        `${t(c)} offers the declarer 3 points for any higher ${suitOne(suitOf(c))} or a small trump. ${t(lineOf(p, c).mine.at(-1)!)} asks the same question for free.`,
    };
  },
};

const idleNine: Maxim = {
  id: 'idle-nine',
  rule: 'Do not open a suit with a nine because you cannot think of anything else.',
  level: 'kontra',
  saying: 'neun-aufmachen',
  look(p) {
    if (!leads(p) || !isSuitGame(p)) return null;
    const good = new Set(
      [shortToFriend, longToFoe, returnSuit, partnerRuffs, forceRuffs].flatMap((m) => m.look(p)?.pro ?? []),
    );
    const con = sidesOf(p).filter((c) => rankOf(c) === R9 && lineOf(p, c).rounds === 0 && !good.has(c));
    if (!con.length) return null;
    return {
      pro: [],
      con,
      weight: 0.2,
      why: () => '',
      but: (c) => `${t(c)} opens a new suit without a plan. Ask first whom it helps.`,
    };
  },
};

// ---------------------------------------------------------------------------------------------------------
// Following

function whichFull(p: Pos, c: Card): string {
  if (isTrumpCard(p, c)) return higherOut(p, c).length ? ' A higher trump would catch it later.' : '';
  const s = lineOf(p, c);
  const other = s.mine.find((x) => x !== c && isFull(x));
  if (rankOf(c) === RA && other !== undefined)
    return ` The ace rather than ${t(other)}: one point more, and the ten is now the highest ${suitOne(s.suit)}.`;
  if (looseTen(p, c)) return ` ${t(aceOf(c))} is still out and would catch it later.`;
  if (declVoid(p, s.suit) && declMayRuff(p))
    return ` The declarer is out of ${suitName(s.suit)} and would trump it later.`;
  return '';
}

const smear: Maxim = {
  id: 'smear',
  rule: 'Put a full on every trick your partner is sure to win.',
  level: 'kontra',
  saying: 'gut-schmiert',
  look(p) {
    if (!follows(p) || !p.ours || p.top === null) return null;
    const pool = p.legal.filter((c) => after(p, c).sure && (p.mustFollow || !isTrumpCard(p, c)));
    if (!pool.length) return null;
    const declDone = !p.foesAfter.length;
    const stands = declDone
      ? vary(p, 'sm0', [
          `The declarer has already played and your partner’s ${t(p.top)} stands`,
          `Your partner’s ${t(p.top)} is on top and the declarer has already played`,
          `This trick is yours for certain, ${t(p.top)} stands`,
        ])
      : `The declarer cannot beat your partner’s ${t(p.top)} any more`;
    const order = byDanger(p, pool).filter((c) => danger(p, c) >= 2);
    if (order.length) {
      const first = danger(p, order[0]!);
      const pro = order.filter((c) => danger(p, c) >= first - 0.5);
      return {
        pro,
        con: first >= 4 ? p.legal.filter((c) => pointsOf(c) < 10) : [],
        weight: first >= 4 ? 0.95 : 0.6,
        why: (c) => `${stands}: put ${t(c)} on it.${whichFull(p, c)}`,
        but: (c) =>
          `The trick already belonged to your side, and ${t(c)} added ${pointsOf(c) ? `only ${pts(pointsOf(c))}` : 'nothing'}. ${t(order[0]!)} was waiting for exactly that.`,
        head: () => 'smear it',
        think: (c) => [
          `Whose trick is this? My partner’s ${t(p.top!)} is on top, and the declarer ${declDone ? 'has played' : 'cannot beat it'}. It is ours.`,
          order.length > 1
            ? `Which full? ${cards(order)}. The one in most danger goes first: ${t(c)}.`
            : `I have one full to give, ${t(c)}.`,
        ],
      };
    }
    // No full to give: the next best points.
    const spare = pool.filter((c) => !isFull(c) && !isJack(c) && (p.mustFollow || !isTrumpCard(p, c)));
    const best = Math.max(0, ...spare.map(pointsOf));
    if (best < 3) return null;
    const pro = spare.filter((c) => pointsOf(c) >= 3);
    if (pro.length === p.legal.length) return null;
    return {
      pro,
      con: pool.filter((c) => pointsOf(c) === 0),
      weight: 0.55,
      why: (c) =>
        `${stands}. ${pool.some(isFull) ? 'Your fulls win tricks themselves' : 'You have no full to give'}, so give ${t(c)}.`,
      but: (c) =>
        `The trick was already yours. ${t(pro[0]!)} would have brought ${pointsOf(pro[0]!)} points, ${t(c)} brought none.`,
      head: () => 'points you can spare',
      think: () => [
        `Whose trick is this? My partner’s ${t(p.top!)} is on top and safe.`,
        'So it gets the points I can spare.',
      ],
    };
  },
};

/** My partner leads the trick, but the declarer still has to play. */
const likelySmear: Maxim = {
  id: 'likely-smear',
  rule: 'Put points on your partner’s card if the declarer can hardly beat it.',
  level: 'kontra',
  saying: 'gut-schmiert',
  look(p) {
    if (!follows(p) || !p.ours || p.top === null || !p.foesAfter.length) return null;
    const pool = p.legal.filter((c) => !after(p, c).mine);
    if (!pool.length || !after(p, pool[0]!).foeMay) return null;
    const risk = foeTakes(p, pool[0]!);
    if (risk > 0.4) return null;
    const order = byDanger(p, pool).filter((c) => danger(p, c) >= 2);
    const pro = order.length
      ? order.slice(0, 1)
      : pool.filter((c) => pointsOf(c) >= 3 && !isFull(c) && !isTrumpCard(p, c));
    if (!pro.length || pro.length === p.legal.length) return null;
    return {
      pro,
      weight: 0.6,
      why: (c) =>
        `Your partner’s ${t(p.top!)} should hold: the declarer can ${howOften(risk, 'take', 'it', onlyOdds(risk))}. Put ${t(c)} on it.`,
      head: () => 'the trick will probably hold',
      think: () => [
        `The declarer still has to play. Can they beat ${t(p.top!)}? ${cap(odds(risk))}.`,
        'That is good enough for points.',
      ],
    };
  },
};

const notYet: Maxim = {
  id: 'not-yet-safe',
  rule: 'Do not put a full on a trick the declarer can still take.',
  level: 'kontra',
  look(p) {
    if (!follows(p) || !p.ours || p.top === null || !p.foesAfter.length) return null;
    const risk = new Map(p.legal.map((c) => [c, foeTakes(p, c)]));
    // If one of my cards makes the trick safe, that is another rule's business.
    if (Math.min(...risk.values()) < 0.55) return null;
    const con = p.legal.filter(isFull);
    const least = Math.min(...p.legal.map((x) => cost(p, x)));
    // A card that goes on top is another story: that one is meant to win.
    const pro = p.legal.filter((c) => !after(p, c).mine && (pointsOf(c) === 0 || cost(p, c) <= least + 1));
    if (!pro.length || pro.length === p.legal.length) return null;
    const r = (c: Card): number => risk.get(c)!;
    return {
      pro,
      con,
      weight: con.length ? 0.55 : 0.35,
      why: (c) =>
        `The declarer still plays and can ${howOften(r(c), 'take', 'this')}. Give ${t(c)} and keep your points${con.length ? `, above all ${t(con[0]!)}` : ''}.`,
      but: (c) =>
        `The declarer still had to play and could ${howOften(r(c), 'take', 'the trick')}. A full like ${t(c)} waits until the trick is safe.`,
      head: () => 'nothing yet, the declarer still plays',
      think: (c) => [
        `The declarer plays last and can ${howOften(r(c), 'take', 'this trick')}, whatever I do.`,
        'Not safe enough for points.',
      ],
    };
  },
};

/** The declarer is on top, my partner still plays and can probably beat it. */
const hopeSmear: Maxim = {
  id: 'partner-will-take-it',
  rule: 'If your partner can probably beat the declarer’s card, give points before they do.',
  level: 'ouvert',
  saying: 'gut-schmiert',
  look(p) {
    if (!follows(p) || p.ours || !p.partnerAfter || p.top === null) return null;
    const pool = p.legal.filter((c) => !after(p, c).mine && (p.mustFollow || !isTrumpCard(p, c)));
    const chanceUp = partnerTakes(p);
    if (!pool.length || chanceUp < 0.55) return null;
    const order = byDanger(p, pool).filter((c) => danger(p, c) >= 2);
    const pro = [...order, ...pool.filter((c) => pointsOf(c) >= 3 && pointsOf(c) < 10)];
    if (!pro.length || pro.length === p.legal.length) return null;
    return {
      pro,
      weight: 0.5,
      why: (c) =>
        vary(p, 'hs', [
          `Your partner can ${howOften(chanceUp, 'beat', t(p.top!))}, so give points in advance: ${t(c)}.`,
          `Your partner still plays and ${howOften(chanceUp, 'beats', t(p.top!))}. Put ${t(c)} on it before they do.`,
        ]),
      head: () => 'your partner will probably take it',
      think: () => [
        `The declarer is on top with ${t(p.top!)}, and my partner still plays. Can they beat it? ${cap(odds(chanceUp))}.`,
        'Then this will be our trick, and I give points in advance.',
      ],
    };
  },
};

const cheapOnLikelyLost: Maxim = {
  id: 'cheap-on-likely-lost',
  rule: 'If your partner can hardly beat the declarer’s card, give as little as possible.',
  level: 'kontra',
  look(p) {
    if (!follows(p) || p.ours || !p.partnerAfter || p.top === null) return null;
    const pool = p.legal.filter((c) => !after(p, c).mine);
    if (!pool.length || !after(p, pool[0]!).friendMay) return null;
    const up = partnerTakes(p);
    if (up > 0.3) return null;
    const least = Math.min(...pool.map((c) => cost(p, c)));
    const pro = pool.filter((c) => cost(p, c) <= least + 1.2);
    const con = pool.filter((c) => pointsOf(c) >= 3 && cost(p, c) >= least + 2.5);
    if (pro.length === p.legal.length) return null;
    const onlyTrump = p.lead !== TRUMP && isBoss(p, p.top);
    return {
      pro,
      con,
      weight: 0.6,
      why: (c) =>
        tenWithAce(p)
          ? `The declarer led ${t(p.top!)} with ${t(aceOf(p.top!))} still out, so they probably hold it themselves. Give ${t(c)} and keep your points.`
          : onlyTrump
            ? `Nobody has a higher ${suitOne(p.lead as Suit)} than ${t(p.top!)}. Your partner could only trump it, and that ${howOften(up, 'happens')}. Give ${t(c)}.`
            : `Your partner can ${howOften(up, 'beat', t(p.top!), onlyOdds(up))}, so keep your points and give ${t(c)}.`,
      but: (c) =>
        `${t(p.top!)} was likely to take this trick, and ${t(c)} put ${pts(pointsOf(c))} on it. ${t(pro[0]!)} would have done.`,
      head: () => 'keep your points',
      think: () => [
        tenWithAce(p)
          ? 'Who leads a ten while the ace is out? Somebody who holds the ace. My partner will not get this one.'
          : `The declarer’s ${t(p.top!)} is on top. Can my partner beat it? ${onlyTrump ? `Only with a trump, ${odds(up)}` : cap(odds(up))}.`,
        'So I give as little as I can.',
      ],
    };
  },
};

const secondHand: Maxim = {
  id: 'second-hand-high',
  rule: 'Second to play after the declarer: go high if you can take the trick.',
  level: 'kontra',
  saying: 'zweiter-mann',
  look(p) {
    if (!follows(p) || p.turn !== 1 || p.topSeat !== p.decl || !p.mustFollow) return null;
    // A jack for a jack is a good trade. On a small trump it is not, see keep-jack.
    const jackLed = isJack(p.top!);
    const pro = winnersOf(p).filter((c) => p.lead !== TRUMP || jackLed || !isJack(c));
    if (!pro.length || pro.length === p.legal.length) return null;
    return {
      pro,
      con: p.legal.filter((c) => !pro.includes(c) && !after(p, c).mine),
      weight: p.lead === TRUMP && !jackLed ? 0.4 : 0.6,
      why: (c) =>
        vary(p, 'sh', [
          `The declarer has played ${t(p.top!)} and you can beat it. Take it with ${t(c)}, then your partner can put points on it.`,
          `Second hand high: with ${t(c)} the trick is yours, and your partner plays last and can smear.`,
        ]),
      but: () =>
        `You could have taken ${t(p.top!)} with ${cards(pro, 'or')}, and your partner could have smeared.`,
      head: () => 'take it, your partner smears',
      think: (c) => [
        `The declarer led ${t(p.top!)}. I can beat it, and my partner plays after me.`,
        `If I take it with ${t(c)}, my partner knows whose trick it is and can add points.`,
      ],
    };
  },
};

const ruffMiddle: Maxim = {
  id: 'trump-in-the-middle',
  rule: 'Out of the suit the declarer led: trump it if there is something in it.',
  level: 'kontra',
  look(p) {
    if (!follows(p) || p.turn !== 1 || p.mustFollow || p.lead === TRUMP || p.topSeat !== p.decl) return null;
    const pro = winnersOf(p);
    if (!pro.length || pro.length === p.legal.length || p.pot < 3) return null;
    return {
      pro,
      con: p.pot >= 10 ? p.legal.filter((c) => !pro.includes(c)) : [],
      weight: p.pot >= 10 ? 0.8 : 0.45,
      why: (c) =>
        `You are out of ${ledName(p)} and the declarer has played. ${t(c)} takes ${t(p.top!)}, and your partner can add points.`,
      but: () => `You could have trumped ${t(p.top!)} and let your partner smear.`,
      head: () => 'trump it',
      think: () => [
        `I have no ${ledName(p)}. The declarer’s ${t(p.top!)} is on top, my partner still plays.`,
        'If I trump, the trick is ours and my partner can smear.',
      ],
    };
  },
};

const liftOver: Maxim = {
  id: 'lift-over',
  rule: 'If the declarer plays last, go higher than your partner so that the trick holds.',
  level: 'kontra',
  saying: 'zweiter-mann',
  look(p) {
    if (!follows(p) || p.turn !== 1 || !p.ours || !p.foesAfter.length) return null;
    const risks = new Map(p.legal.map((c) => [c, foeTakes(p, c)]));
    const now = Math.max(...risks.values());
    const least = Math.min(...risks.values());
    // In the suit the last high card takes away every way to win but trumping, even if the odds move little.
    // Going over with a trump is worth it even if it only makes the trick dearer for the declarer.
    const worth = p.mustFollow ? least <= 0.65 && least <= now - 0.05 : least <= 0.75 && least <= now - 0.18;
    if (now < 0.5 || !worth) return null;
    const pro = winnersOf(p).filter((c) => risks.get(c)! <= least + 0.05);
    if (!pro.length || pro.length === p.legal.length) return null;
    return {
      pro,
      weight: isGrand(p) ? 0.35 : 0.5,
      why: (c) =>
        after(p, c).sure
          ? `The declarer plays last and could beat ${t(p.top!)}. Nothing beats your ${t(c)}, so make the trick safe.`
          : isBoss(p, c) && !isTrumpCard(p, c)
            ? `The declarer plays last, and ${cards(higherOut(p, p.top!).slice(0, 3), 'or')} would beat your partner’s ${t(p.top!)}. Only a trump beats ${t(c)}, so put it on top.`
            : foeTakes(p, c) <= 0.3
              ? `The declarer plays last. Your partner’s ${t(p.top!)} is easy to beat, ${t(c)} is not.`
              : `The declarer plays last and ${howOften(now, 'beats', t(p.top!))}, ${t(c)} ${onlyOdds(foeTakes(p, c))}.`,
      but: undefined,
      head: () => 'make it safe',
      think: (c) =>
        isBoss(p, c) && !isTrumpCard(p, c)
          ? [
              `The declarer plays last. What beats ${t(p.top!)}? ${cards(higherOut(p, p.top!).slice(0, 3), 'or')}, or a trump.`,
              `With ${t(c)} on top only the trump is left.`,
            ]
          : [
              `The declarer plays last and can ${howOften(now, 'take', t(p.top!))}.`,
              `With ${t(c)} on top: ${odds(foeTakes(p, c))}.`,
            ],
    };
  },
};

const leavePartner: Maxim = {
  id: 'leave-partners-trick',
  rule: 'Do not trump a trick your partner already owns.',
  level: 'kontra',
  look(p) {
    if (!follows(p) || !p.ours || p.top === null) return null;
    const stay = p.legal.filter((c) => !after(p, c).mine);
    if (!stay.length || !after(p, stay[0]!).sure) return null;
    const ruff = p.lead !== TRUMP;
    // On a trump trick the jacks are too good for a trick that is ours, whether they win it or not.
    const con = ruff ? winnersOf(p).filter((c) => isTrumpCard(p, c)) : p.legal.filter(isJack);
    if (!con.length || con.length === p.legal.length) return null;
    const pro = stay.filter((c) => pointsOf(c) < 10 && !con.includes(c));
    const kept = con.filter(isJack).length ? con.filter(isJack) : con;
    return {
      pro,
      con,
      weight: ruff ? 0.6 : 0.3,
      why: () => `Your partner’s ${t(p.top!)} already has the trick. Keep ${cards(kept.slice(0, 2))}.`,
      but: (c) =>
        ruff
          ? `Your partner’s ${t(p.top!)} already had the trick. Trumping it wastes ${t(c)}.`
          : `Your partner’s ${t(p.top!)} already had the trick. ${t(c)} can win another one.`,
      head: () => 'the trick is already yours',
      think: () => [`Whose trick is this? Already ours, with ${t(p.top!)}. My trumps can do more elsewhere.`],
    };
  },
};

const takeIt: Maxim = {
  id: 'take-it',
  rule: 'Last to play and able to win: take the trick if there is something in it.',
  level: 'karo',
  saying: 'einen-mitnehmen',
  look(p) {
    if (!follows(p) || p.turn !== 2 || p.ours) return null;
    const pro = winnersOf(p);
    const ruff = !p.mustFollow;
    if (!pro.length || pro.length === p.legal.length || (ruff && p.pot < 3)) return null;
    const fat = p.pot >= 10;
    return {
      pro,
      con: fat || !ruff ? p.legal.filter((c) => !pro.includes(c)) : [],
      weight: fat ? 0.85 : p.pot >= 3 ? 0.5 : 0.3,
      saying: fat ? 'einen-mitnehmen' : undefined,
      why: (c) =>
        ruff
          ? `You are out of ${ledName(p)} and play last: ${t(c)} takes the trick. ${p.pot} points are on the table.`
          : `You play last and ${t(c)} takes it: ${p.pot + pointsOf(c)} points for your side.`,
      but: () =>
        p.pot
          ? `You could have taken this trick with ${cards(pro.slice(0, 3), 'or')}. Instead ${pts(p.pot)} went to the declarer.`
          : `${cards(pro.slice(0, 3), 'or')} would have taken this trick.`,
      head: () => (ruff ? 'trump it' : 'take it'),
      think: (c) => [
        `I play last. ${cap(pts(p.pot))} on the table, and the declarer is winning.`,
        `${t(c)} takes it, and nobody can answer.`,
      ],
    };
  },
};

const COUNTER: Record<Suit, Suit> = { 0: 1, 1: 0, 2: 3, 3: 2 };
const counterSuit: Maxim = {
  id: 'counter-suit',
  rule: 'In a Grand, your first discard asks for the other suit of the same color.',
  level: 'grand',
  look(p) {
    if (!follows(p) || !isGrand(p) || p.mustFollow || p.discards.some((d) => d.seat === p.me)) return null;
    const pro = sidesOf(p).filter((c) => {
      const want = p.suits[COUNTER[suitOf(c)]!];
      return pointsOf(c) < 10 && want.mine.length > 0 && rankOf(want.mine[0]!) === RA;
    });
    if (!pro.length || pro.length === p.legal.length) return null;
    return {
      pro,
      weight: 0.4,
      why: (c) => {
        const want = COUNTER[suitOf(c)]!;
        return `Many tables read your first discard in a Grand as a wish for the other suit of the same color: ${t(c)} asks for ${suitName(want)}, where you hold ${t(p.suits[want].mine[0]!)}.`;
      },
      head: (c) => `it asks for ${suitName(COUNTER[suitOf(c)]!)}`,
      think: (c) => [
        `My first discard speaks to my partner. I want ${suitName(COUNTER[suitOf(c)]!)}, so I throw ${suitName(suitOf(c))}.`,
      ],
    };
  },
};

const keepJack: Maxim = {
  id: 'keep-jack',
  rule: 'Do not spend a jack on a trick that is worth nothing.',
  level: 'kontra',
  saying: 'enten-fett',
  look(p) {
    // The declarer led a small trump and my partner still plays: a jack is too good for that as well.
    const small = p.lead === TRUMP && p.turn === 1 && p.top !== null && !isJack(p.top) && p.partnerAfter;
    if (!follows(p) || (p.mustFollow && !small) || p.ours || p.pot > (small ? 4 : 3)) return null;
    const con = winnersOf(p).filter((c) => isJack(c));
    if (!con.length) return null;
    const pro = p.legal.filter((c) => !after(p, c).mine && pointsOf(c) <= 4);
    if (!pro.length) return null;
    const pot = p.pot ? `Only ${pts(p.pot)}` : 'No points';
    return {
      pro,
      con,
      weight: 0.35,
      why: () => `${pot} on the table. Keep ${t(con[0]!)} for a fat trick later.`,
      but: (c) =>
        `${t(c)} is worth more than this trick, which had ${pts(p.pot)} in it. The fat ones come later.`,
      head: () => 'let this one go',
      think: () => [`Is this trick worth a jack? ${pot} so far. No.`],
    };
  },
};

export const DEFENSE: readonly Maxim[] = [
  grandAces,
  grandStrongSuit,
  shortToFriend,
  longToFoe,
  partnerRuffs,
  forceTheJacks,
  lowFromLength,
  returnSuit,
  pullTrumps,
  bossTrump,
  sharpTen,
  forceRuffs,
  aceEarly,
  makePay,
  quietLead,
  deadSuit,
  abc,
  feedVoid,
  noTrump,
  tenSmall,
  queenMiddle,
  idleNine,
  smear,
  likelySmear,
  notYet,
  hopeSmear,
  cheapOnLikelyLost,
  takeIt,
  ruffMiddle,
  secondHand,
  liftOver,
  leavePartner,
  counterSuit,
  keepJack,
];
