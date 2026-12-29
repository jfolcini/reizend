/** What defenders tell each other after the deal about leads. Sections 6 and 7 of docs/knowledge.md. */
import {
  type Card,
  cap,
  isDud,
  isFull,
  isVoid,
  type Lead,
  leadOf,
  list,
  pointsOf,
  R9,
  R10,
  RA,
  rankOf,
  type Suit,
  suitOf,
  TRUMP,
} from '../engine/index.ts'
import {
  aceOf,
  declMayRuff,
  declVoid,
  defends,
  hasOut,
  held,
  lineOf,
  looseTen,
  sidesOf,
  tenOf,
  underAceLead,
} from './judge.ts'
import type { Maxim } from './maxim.ts'
import {
  after,
  following,
  higherOut,
  isBoss,
  isGrand,
  isSuitGame,
  isTrumpCard,
  mayHold,
  mustHold,
  type Pos,
  type SuitView,
  sideSuits,
} from './read.ts'
import { cards, count, num, suitName, suitOne, t, vary } from './words.ts'

const leads = (p: Pos): boolean => defends(p) && p.turn === 0
/** The declarer plays right after me: "short way". */
const declarerNext = (p: Pos): boolean => following(p.me) === p.decl
const partnerVoid = (p: Pos, s: Lead): boolean => p.partner !== null && isVoid(p.k, p.partner, s)
const early = (p: Pos, first: number, soon: number, later: number): number =>
  p.v.tricks.length === 0 ? first : p.v.tricks.length <= 3 ? soon : later

/** Side suits in which my partner led a trick. */
const partnerLed = (p: Pos): Suit[] => {
  const out: Suit[] = []
  for (const tr of p.v.tricks) {
    const l = leadOf(tr.cards[0]!, p.game)
    if (tr.leader === p.partner && l !== TRUMP && !out.includes(l as Suit)) out.push(l as Suit)
  }
  return out
}

const shortToFriend: Maxim = {
  id: 'short-to-friend',
  rule: 'When your partner plays next, lead your short suit.',
  level: 'kontra',
  saying: 'freunde-kurz',
  look(p) {
    // Later in the deal other things count: who is out of what, and what is still worth a trick.
    if (!leads(p) || !isSuitGame(p) || declarerNext(p) || p.v.tricks.length > 3) return null
    const open = held(p).filter((s) => s.rounds === 0)
    if (held(p).length < 2 || open.length === 0) return null
    const min = Math.min(...open.map((s) => s.mine.length))
    const max = Math.max(...held(p).map((s) => s.mine.length))
    if (min > 2 || min === max) return null
    const pro = open
      .filter((s) => s.mine.length === min)
      .flatMap((s) => s.mine.filter((c) => !looseTen(p, c) && !underAceLead(p, c)))
    if (pro.length === 0) return null
    // No warning against the long suit: in the recorded deals it cost no more than any other lead.
    return {
      pro,
      also: (c) =>
        !isTrumpCard(p, c) && open.some((s) => s.mine.length === min && s.mine.includes(c)),
      weight: early(p, 0.85, 0.7, 0.35),
      why(c) {
        const s = lineOf(p, c)
        // A shorter suit may be there that has been opened already.
        const your = held(p).some((x) => x.mine.length < min) ? 'a' : 'your'
        if (s.mine.length === 1)
          return vary(p, 'stf1', [
            `Your partner plays next, so lead a short suit: ${t(c)}.`,
            `Short to the friend: your partner plays next, and ${t(c)} is your only ${suitOne(s.suit)}.`,
            `${t(c)} is your only ${suitOne(s.suit)} and your partner plays next. Once it is gone, you can trump or smear on ${suitName(s.suit)}.`,
          ])
        return vary(p, 'stf2', [
          `Your partner plays next, so lead from ${your} short suit, ${suitName(s.suit)}.`,
          `Short to the friend: you hold only ${num(s.mine.length)} ${suitName(s.suit)}, and your partner plays next.`,
          `With your partner next and the declarer last, open ${your} short suit, ${suitName(s.suit)}. Your partner probably has the length there.`,
        ])
      },
      head: () => 'your short suit',
      think: (c) => [
        'I lead, my partner plays next, the declarer last. That asks for a short suit.',
        `${p.v.tricks.length > 0 ? 'The shortest suit nobody has touched' : 'My shortest'} is ${suitName(suitOf(c))}: ${cards(lineOf(p, c).mine)}.`,
      ],
    }
  },
}

const longToFoe: Maxim = {
  id: 'long-to-foe',
  rule: 'When the declarer plays next, lead your long suit.',
  level: 'kontra',
  saying: 'freunde-kurz',
  look(p) {
    if (!leads(p) || !isSuitGame(p) || !declarerNext(p)) return null
    const open = held(p).filter((s) => s.rounds === 0 && !declVoid(p, s.suit))
    if (held(p).length < 2 || open.length === 0) return null
    const max = Math.max(...open.map((s) => s.mine.length))
    if (max < 3) return null
    const pro = open
      .filter((s) => s.mine.length === max)
      .flatMap((s) => s.mine.filter((c) => !looseTen(p, c) && !underAceLead(p, c)))
    if (pro.length === 0) return null
    return {
      pro,
      also: (c) =>
        !isTrumpCard(p, c) && open.some((s) => s.mine.length === max && s.mine.includes(c)),
      weight: early(p, 0.8, 0.55, 0.3),
      why(c) {
        const s = suitName(suitOf(c))
        // A longer suit may be there that has been opened already.
        const your = held(p).some((x) => x.mine.length > max) ? 'a' : 'your'
        const texts = [
          `The declarer plays next and your partner last, so lead ${your} long suit, ${s}.`,
          `The declarer sits in the middle. Lead ${your} long suit, ${s}, and let your partner answer last.`,
        ]
        if (lineOf(p, c).mine.length >= 4)
          texts.push(
            `Long to the foe: the declarer is probably short in ${s} and has to decide before your partner plays.`,
          )
        return vary(p, 'ltf', texts)
      },
      head: () => 'your long suit',
      think: (c) => [
        'I lead, the declarer plays next, my partner last. That asks for a long suit.',
        `I hold ${num(lineOf(p, c).mine.length)} ${suitName(suitOf(c))}. ${lineOf(p, c).mine.length >= 4 ? 'The declarer is probably short there and must decide in the middle' : 'The more of them I have, the fewer the declarer has, and must decide in the middle'}.`,
      ],
    }
  },
}

const grandAces: Maxim = {
  id: 'grand-aces',
  rule: 'Against a Grand, lead your aces.',
  level: 'grand',
  saying: 'grand-aesse',
  look(p) {
    if (!leads(p) || !isGrand(p) || !declMayRuff(p)) return null
    const tops = (s: SuitView): Card[] => s.mine.filter((c) => isFull(c) && isBoss(p, c))
    // With five cards and only one of them high the declarer is probably out of the suit and spends a jack.
    const lines = held(p).filter(
      (s) =>
        tops(s).length > 0 && !declVoid(p, s.suit) && (s.mine.length <= 4 || tops(s).length === 2),
    )
    const pro = lines.flatMap(tops)
    if (pro.length === 0) return null
    return {
      pro,
      also: (c) => rankOf(c) === RA,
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
    }
  },
}

const grandStrongSuit: Maxim = {
  id: 'grand-strong-suit',
  rule: 'Without an ace against a Grand, lead your strongest suit to find your partner’s ace.',
  level: 'grand',
  look(p) {
    if (!leads(p) || !isGrand(p) || p.v.tricks.length > 2) return null
    if (held(p).some((s) => rankOf(s.mine[0]!) === RA)) return null
    const open = held(p).filter((s) => !declVoid(p, s.suit) && s.rounds === 0)
    if (held(p).length < 2 || open.length === 0) return null
    const power = (s: SuitView): number =>
      s.mine.length +
      s.mine.reduce((n, c) => n + (pointsOf(c) >= 10 ? 2 : pointsOf(c) >= 4 ? 1 : 0), 0)
    const best = Math.max(...open.map(power))
    const pro = open.filter((s) => power(s) === best).flatMap((s) => s.mine)
    return {
      pro,
      also: (c) => !isTrumpCard(p, c) && power(lineOf(p, c)) >= best,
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
    }
  },
}

/** Highest cards of a side suit that the declarer may still have to follow to, or may trump. */
const tops = (p: Pos): Card[] =>
  held(p)
    .map((s) => s.mine[0]!)
    .filter(
      (c) => pointsOf(c) >= 3 && isBoss(p, c) && !declVoid(p, suitOf(c)) && after(p, c).foeMay,
    )

/**
 * A defender's ace in a suit nobody has touched is trumped far more often than the cards that are out suggest:
 * declarers empty the suits in which they miss the ace. So no odds here, only what is true either way.
 */
const aceEarly: Maxim = {
  id: 'ace-early',
  rule: 'Cash the highest card of a side suit before the declarer gets rid of the suit.',
  level: 'kontra',
  look(p) {
    if (!leads(p) || !isSuitGame(p)) return null
    const all = tops(p)
    const pro = all.filter((c) => lineOf(p, c).mine.length <= 3)
    if (pro.length === 0) return null
    return {
      pro,
      also: (c) =>
        !isTrumpCard(p, c) && isBoss(p, c) && pointsOf(c) >= 3 && !declVoid(p, suitOf(c)),
      weight: early(p, 0.25, 0.4, 0.5),
      why(c) {
        const name = suitName(suitOf(c))
        const top = rankOf(c) === RA ? '' : `${t(c)} is the highest ${suitOne(suitOf(c))} left. `
        const it = top ? 'It' : t(c)
        return vary(p, 'ae', [
          `${top}${it} wins if the declarer still has ${name}. If not, it costs the declarer a trump.`,
          `${top}Play ${top ? 'it' : t(c)} before the declarer throws ${name} away. The longer you wait, the more likely it gets trumped.`,
        ])
      },
      head: () => 'before the suit is thrown away',
      think: (c) => [
        `Does ${t(c)} go round? I cannot count on it: declarers empty the suits in which they miss the ace.`,
        'But waiting makes it worse, and a trump spent on it is a trump gone.',
      ],
    }
  },
}

const aceFromLength: Maxim = {
  id: 'ace-from-length',
  rule: 'Do not lead the ace of a suit in which you hold five cards or more: the declarer probably trumps it.',
  level: 'kontra',
  look(p) {
    if (!leads(p) || !isSuitGame(p)) return null
    const con = tops(p).filter((c) => isFull(c) && lineOf(p, c).mine.length >= 5)
    if (con.length === 0) return null
    return {
      pro: [],
      con,
      weight: early(p, 0.25, 0.4, 0.5),
      why: () => '',
      but: (c) =>
        `You hold ${num(lineOf(p, c).mine.length)} ${suitName(suitOf(c))} yourself, so the declarer is probably out of them and trumps ${t(c)}.`,
    }
  },
}

const partnerRuffs: Maxim = {
  id: 'partner-can-trump',
  rule: 'Lead the suit your partner is out of and the declarer is not: your partner trumps it.',
  level: 'kontra',
  look(p) {
    if (!leads(p) || p.partner === null || !mayHold(p, p.partner, TRUMP)) return null
    // Against a Grand my partner needs a jack for that, and usually has none.
    if (isGrand(p) && !mustHold(p, p.partner, TRUMP)) return null
    const pro = held(p)
      .filter((s) => partnerVoid(p, s.suit) && !declVoid(p, s.suit))
      .flatMap((s) => s.mine)
    if (pro.length === 0) return null
    // That my partner still has a trump is certain only now and then.
    const sure = mustHold(p, p.partner, TRUMP)
    return {
      pro,
      also: (c) => !isTrumpCard(p, c) && partnerVoid(p, suitOf(c)) && !declVoid(p, suitOf(c)),
      weight: sure ? 0.75 : 0.65,
      why: (c) => {
        const s = suitName(suitOf(c))
        if (mustHold(p, p.decl, suitOf(c)))
          return sure
            ? `Your partner is out of ${s} and has a trump, while the declarer still has to follow.`
            : `Your partner is out of ${s}, and the declarer still has to follow. If your partner has a trump left, the trick is yours.`
        return sure
          ? `Your partner has no ${s} left, but a trump. Lead ${t(c)}.`
          : `Your partner has no ${s} left: with a trump your partner takes the trick, without one there are points on it. Lead ${t(c)}.`
      },
      but: undefined,
      head: () => (sure ? 'your partner can trump it' : 'your partner is out of the suit'),
      think: (c) => [
        `Who is out of what? My partner could not follow when ${suitName(suitOf(c))} were led.`,
        `So ${suitName(suitOf(c))} again: my partner trumps${sure ? '' : ' if possible'}, or puts points on it.`,
      ],
    }
  },
}

const returnSuit: Maxim = {
  id: 'partners-suit',
  rule: 'Without a better idea, bring your partner’s suit back.',
  level: 'kontra',
  look(p) {
    if (!leads(p)) return null
    const suits = new Set(
      partnerLed(p).filter((s) => !declVoid(p, s) && !p.suits[s].dead && !partnerVoid(p, s)),
    )
    const pro = sidesOf(p).filter(
      (c) => suits.has(suitOf(c)) && !looseTen(p, c) && !underAceLead(p, c),
    )
    if (pro.length === 0 || pro.length === p.legal.length) return null
    return {
      pro,
      also: (c) => !isTrumpCard(p, c) && partnerLed(p).includes(suitOf(c)),
      weight: isGrand(p) ? 0.35 : 0.5,
      why: (c) =>
        vary(p, 'ps', [
          `Your partner opened ${suitName(suitOf(c))}: bring them back.`,
          `${cap(suitName(suitOf(c)))} was your partner’s idea. Every new suit is a gift to somebody, so return this one.`,
          `Return your partner’s suit, ${suitName(suitOf(c))}. A new suit could just as well help the declarer.`,
        ]),
      head: () => 'your partner’s suit',
      think: (c) => [
        `What did my partner want? ${cap(suitName(suitOf(c)))}, by the first lead, and the declarer has followed so far.`,
      ],
    }
  },
}

/**
 * A suit the declarer is out of. Whether to go on with it depends on the seat: over 22,666 such leads, judged with open
 * cards, the declarer in last seat lost 22 of 100 against 26 after another suit, in the middle 30 against 31.
 */
const deadSuit: Maxim = {
  id: 'dead-suit',
  rule: 'Leave a suit the declarer is out of while the declarer plays last.',
  level: 'kontra',
  look(p) {
    if (!leads(p) || !declMayRuff(p) || declarerNext(p)) return null
    // In a Grand every ruff costs a jack. There only the free discard on a dead suit is a gift.
    const gone = held(p).filter(
      (s) => declVoid(p, s.suit) && !partnerVoid(p, s.suit) && (s.dead || isSuitGame(p)),
    )
    const con = gone.flatMap((s) => s.mine)
    if (con.length === 0 || con.length === p.legal.length) return null
    const live = held(p).filter((s) => !s.dead && !declVoid(p, s.suit))
    // Only worth saying as a reason if the suit has just been played.
    const last = p.v.tricks.at(-1)
    const again = gone.find((s) => s.dead && last && s.suit === leadOf(last.cards[0]!, p.game))
    const dead = (c: Card): boolean => lineOf(p, c).dead
    return {
      pro: again ? live.flatMap((s) => s.mine) : [],
      con,
      also: (c) => !con.includes(c),
      weight: 0.45,
      saying: con.every(dead) ? 'ass-und-zehn' : undefined,
      why: () =>
        `Ace and ten of ${suitName(again!.suit)} are gone, and the declarer has none left and plays last. Take another suit, or a loser goes away on it for nothing.`,
      but: (c) =>
        dead(c)
          ? `Ace and ten of ${suitName(suitOf(c))} are gone, and the declarer is out of the suit and plays last: a loser goes away on it, or a trump takes it, whichever suits the declarer.`
          : `The declarer has no ${suitName(suitOf(c))} and plays last: free to trump with a full or to throw a loser away.`,
      head: () => 'a fresh suit',
      think: () => [
        `${cap(suitName(again!.suit))} again? The declarer has none and plays last, so a loser would go away on it. Another suit.`,
      ],
    }
  },
}

const abc: Maxim = {
  id: 'abc',
  rule: 'If the declarer throws suit B on suit A, do not open suit C.',
  level: 'kontra',
  look(p) {
    if (!leads(p) || !isSuitGame(p)) return null
    const d = p.discards.find((x) => x.seat === p.decl && x.on !== TRUMP)
    if (!d) return null
    const c3 = sideSuits(p).find((s) => s.suit !== d.on && s.suit !== suitOf(d.card))
    if (!c3?.mine.length || declVoid(p, c3.suit) || c3.dead) return null
    const on = suitName(d.on as Suit)
    return {
      pro: sidesOf(p).filter((c) => suitOf(c) !== c3.suit),
      con: c3.mine,
      also: (c) => !c3.mine.includes(c),
      weight: 0.4,
      why: () =>
        `The declarer threw ${t(d.card)} on ${on}, so ${suitName(c3.suit)} are probably the declarer’s strong suit. Do not open them.`,
      but: () =>
        `The declarer threw ${t(d.card)} on ${on}. That points to strength in ${suitName(c3.suit)}, and you opened exactly that.`,
      head: () => `not ${suitName(c3.suit)}`,
      think: () => [
        `The declarer threw ${t(d.card)} on ${on}. Weak in ${on}, weak in ${suitName(suitOf(d.card))}: the strength is probably in ${suitName(c3.suit)}.`,
      ],
    }
  },
}

const forceRuffs: Maxim = {
  id: 'force-ruffs',
  rule: 'If the declarer is out of a suit and plays right after you, go on with it when you hold many trumps yourself.',
  level: 'kontra',
  look(p) {
    if (!leads(p) || !isSuitGame(p) || !declarerNext(p) || !declMayRuff(p)) return null
    // Only worth it if the declarer can run out of trumps before I do.
    if (p.trumps.length < 3) return null
    const pro = held(p)
      .filter((s) => declVoid(p, s.suit))
      .flatMap((s) => s.mine.filter((c) => !looseTen(p, c)))
    if (pro.length === 0) return null
    return {
      pro,
      also: (c) => !isTrumpCard(p, c) && declVoid(p, suitOf(c)),
      weight: 0.62,
      why: (c) =>
        vary(p, 'fr', [
          `You hold ${num(p.trumps.length)} trumps, and the declarer is out of ${suitName(suitOf(c))}. Every ruff costs the declarer one, and some day yours may be more.`,
          `Make the declarer trump: no ${suitName(suitOf(c))} left there, and with ${num(p.trumps.length)} trumps of your own you may last longer.`,
        ]),
      head: () => 'make the declarer trump',
      think: (c) => [
        `I hold ${num(p.trumps.length)} trumps. How do I make the declarer run out first?`,
        `No ${suitName(suitOf(c))} there: trumping costs the declarer length, throwing something away leaves us the trick.`,
      ],
    }
  },
}

/** In a Grand the declarer has only a few jacks: every ruff costs one. */
const forceTheJacks: Maxim = {
  id: 'force-the-jacks',
  rule: 'Against a Grand, lead the suit the declarer is out of: every ruff costs a jack.',
  level: 'grand',
  look(p) {
    if (!leads(p) || !isGrand(p) || !declMayRuff(p)) return null
    const pro = held(p)
      .filter((s) => declVoid(p, s.suit) && !partnerVoid(p, s.suit))
      .flatMap((s) => s.mine)
    if (pro.length === 0 || pro.length === p.legal.length) return null
    return {
      pro,
      also: (c) => !isTrumpCard(p, c) && declVoid(p, suitOf(c)),
      weight: 0.6,
      why: (c) =>
        vary(p, 'fj', [
          `The declarer has no ${suitName(suitOf(c))} left. Lead one: it costs the declarer a jack, or you keep the trick.`,
          `In a Grand the declarer has few trumps. A ${suitOne(suitOf(c))} costs one of them, because the declarer cannot follow.`,
        ]),
      head: () => 'it costs the declarer a jack',
      think: (c) => [
        `What hurts a Grand? Losing its jacks. ${cap(count(p.trumpsOut.length, 'jack is', 'jacks are'))} still out.`,
        `The declarer is out of ${suitName(suitOf(c))}. So a jack has to go, or we get the trick.`,
      ],
    }
  },
}

/** Low from length: keeps the fulls together and looks for the partner's. */
const lowFromLength: Maxim = {
  id: 'low-from-length',
  rule: 'Without an ace against a Grand, a small card from your long suit asks your partner for one.',
  level: 'grand',
  look(p) {
    if (!leads(p) || !isGrand(p) || !declMayRuff(p)) return null
    // Aces come first. This is for hands that have none.
    if (held(p).some((s) => isFull(s.mine[0]!) && isBoss(p, s.mine[0]!) && !declVoid(p, s.suit)))
      return null
    const open = held(p).filter((s) => !declVoid(p, s.suit) && s.rounds === 0 && s.mine.length >= 3)
    if (open.length === 0 || held(p).length < 2) return null
    const max = Math.max(...open.map((s) => s.mine.length))
    const pro = open
      .filter((s) => s.mine.length === max)
      .flatMap((s) => s.mine.filter((c) => isDud(c)))
    if (pro.length === 0 || pro.length === p.legal.length) return null
    return {
      pro,
      also: (c) => isDud(c) && !isTrumpCard(p, c) && lineOf(p, c).mine.length >= 3,
      weight: 0.3,
      why: (c) => {
        const s = lineOf(p, c)
        const kept = s.mine.filter(isFull)
        return kept.length > 0
          ? `A small one from your long suit: ${t(c)} gives your partner the chance to win, and ${cards(kept)} ${kept.length === 1 ? 'stays' : 'stay'} behind it.`
          : `${t(c)} from your long suit costs nothing. If your partner has a high ${suitOne(s.suit)}, you have found your suit.`
      },
      head: () => 'low from the long suit',
      think: (c) => [
        `Which suit can we run against this Grand? I hold ${num(lineOf(p, c).mine.length)} ${suitName(suitOf(c))}.`,
        'A small one asks my partner: do you have something there?',
      ],
    }
  },
}

const pullTrumps: Maxim = {
  id: 'pull-declarers-trumps',
  rule: 'If you hold the highest trumps at the end, pull the declarer’s and cash your fulls.',
  level: 'ouvert',
  look(p) {
    if (!leads(p) || p.trumps.length === 0 || !declMayRuff(p)) return null
    const boss = p.trumps.filter((c) => isBoss(p, c))
    const winners = sidesOf(p).filter((c) => isBoss(p, c) && pointsOf(c) >= 3)
    const out = p.trumpsOut.length
    if (boss.length === 0 || boss.length < out || winners.length === 0) return null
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
    }
  },
}

const bossTrump: Maxim = {
  id: 'boss-trump',
  rule: 'A trump that nobody can beat is worth leading: your partner smears on it.',
  level: 'ouvert',
  look(p) {
    if (!leads(p) || p.v.tricks.length < 2 || p.need === 0) return null
    // Early on it is better kept: it stops the declarer at a moment of my choice.
    const pro = p.trumps.filter((c) => isBoss(p, c))
    if (p.trumpsOut.length > 2 && p.trumps.length > 1 && !(pro.length >= 2 && p.left <= 5))
      return null
    if (pro.length === 0 || pro.length === p.legal.length) return null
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
    }
  },
}

/** A king or queen on top of my suit: beating it costs a full or a trump. */
const makePay: Maxim = {
  id: 'make-them-pay',
  rule: 'Without ace or ten, lead the king or queen of a suit: beating it costs a full or a trump.',
  level: 'kontra',
  look(p) {
    if (!leads(p) || !isSuitGame(p) || !declMayRuff(p)) return null
    const pro = held(p)
      .map((s) => s.mine[0]!)
      .filter((c) => {
        const above = higherOut(p, c)
        return (
          !isFull(c) &&
          pointsOf(c) >= 3 &&
          above.length > 0 &&
          above.every(isFull) &&
          !declVoid(p, suitOf(c))
        )
      })
    if (pro.length === 0 || pro.length === p.legal.length) return null
    const beats = (c: Card): string => list([...higherOut(p, c).map(t), 'a trump'], 'or')
    return {
      pro,
      also: (c) => !isTrumpCard(p, c) && [3, 4].includes(pointsOf(c)),
      weight: 0.3,
      why: (c) => {
        const above = higherOut(p, c)
        return vary(p, 'mp', [
          `${t(c)} makes the declarer pay: only ${beats(c)} beats it.`,
          `Nothing but ${beats(c)} beats ${t(c)}. If your partner has ${above.length === 1 ? t(above[0]!) : 'one of the two'}, so much the better.`,
        ])
      },
      head: (c) => `it costs the declarer ${beats(c)}`,
      think: (c) => [
        `What beats ${t(c)}? ${cap(beats(c))}.${lineOf(p, c).mine.some(isDud) ? ` A small ${suitOne(suitOf(c))} would let the declarer win cheaply.` : ' The declarer has to pay for it.'}`,
      ],
    }
  },
}

/** Nothing of mine in the suit can be caught. */
const quietLead: Maxim = {
  id: 'quiet-lead',
  rule: 'If nothing calls for a certain suit, lead one in which you have no points to lose.',
  level: 'kontra',
  look(p) {
    if (!leads(p) || !declMayRuff(p)) return null
    const quiet = held(p).filter(
      (s) => s.mine.every(isDud) && !(declVoid(p, s.suit) && !declarerNext(p)),
    )
    const risky = held(p).some((s) => s.mine.some((c) => pointsOf(c) >= 3))
    const pro = quiet.flatMap((s) => s.mine)
    if (pro.length === 0 || !risky || pro.length === p.legal.length) return null
    return {
      pro,
      also: (c) => !isTrumpCard(p, c) && lineOf(p, c).mine.every(isDud),
      weight: 0.5,
      why: (c) =>
        `A quiet lead: you have no points in ${suitName(suitOf(c))}, so ${t(c)} gives nothing away and leaves your better suits alone.`,
      head: () => 'a quiet lead',
      think: (c) => [
        `Every suit I open can cost me something. In ${suitName(suitOf(c))} I have nothing to lose.`,
      ],
    }
  },
}

const noTrump: Maxim = {
  id: 'no-trump-lead',
  rule: 'As a defender, do not lead trumps without a reason.',
  level: 'kontra',
  look(p) {
    if (!leads(p) || p.trumps.length === 0 || sidesOf(p).length === 0 || !declMayRuff(p))
      return null
    if (pullTrumps.look(p) || bossTrump.look(p)) return null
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
    }
  },
}

const tenSmall: Maxim = {
  id: 'ten-small',
  rule: 'Do not lead from a ten whose ace is still out.',
  level: 'kontra',
  look(p) {
    if (!leads(p) || !declMayRuff(p)) return null
    const con: Card[] = []
    for (const s of held(p)) {
      const ten = s.mine.find((c) => rankOf(c) === R10)
      if (ten === undefined || !hasOut(s, RA) || s.rounds > 0) continue
      con.push(ten)
      if (s.mine.length === 2 && isDud(s.mine[1]!)) con.push(s.mine[1]!)
    }
    if (con.length === 0 || con.length === p.legal.length) return null
    return {
      pro: [],
      con,
      weight: declarerNext(p) ? 0.5 : 0.35,
      why: () => '',
      but: (c) =>
        rankOf(c) === R10
          ? `${t(aceOf(c))} is still out. If the declarer has it, ${t(c)} is gone.`
          : `${t(c)} leaves your ${t(tenOf(c))} bare while ${t(aceOf(c))} is still out.`,
    }
  },
}

const sharpTen: Maxim = {
  id: 'sharp-ten',
  rule: 'If only two fulls in one trick can still win, lead the ten and hope for your partner’s ace.',
  level: 'kontra',
  look(p) {
    if (!leads(p) || p.need === 0) return null
    const tens = sidesOf(p).filter((c) => looseTen(p, c) && !declVoid(p, suitOf(c)))
    const fulls = [...p.hand.filter(isFull), ...p.k.fullsOut]
    // Ten and ace are 21. Whoever needs more needs another plan.
    if (tens.length === 0 || p.need < 15 || p.need > 21 || p.left > 4) return null
    // Without this ten and its ace there is not enough left.
    if (fulls.length > 3 || !p.k.fullsOut.includes(aceOf(tens[0]!))) return null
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
    }
  },
}

const queenMiddle: Maxim = {
  id: 'no-queen-in-the-middle',
  rule: 'Do not lead a queen when the declarer plays next.',
  level: 'kontra',
  look(p) {
    if (!leads(p) || !declarerNext(p) || !declMayRuff(p)) return null
    const con = sidesOf(p).filter(
      (c) =>
        pointsOf(c) === 3 &&
        !isBoss(p, c) &&
        lineOf(p, c).rounds === 0 &&
        lineOf(p, c).mine.some((x) => isDud(x)),
    )
    if (con.length === 0) return null
    return {
      pro: [],
      con,
      weight: 0.25,
      why: () => '',
      but: (c) =>
        `${t(c)} offers the declarer 3 points for any higher ${suitOne(suitOf(c))} or a small trump. ${t(lineOf(p, c).mine.at(-1)!)} asks the same question for free.`,
    }
  },
}

const idleNine: Maxim = {
  id: 'idle-nine',
  rule: 'Do not open a suit with a nine, or an even smaller card, because you cannot think of anything else.',
  level: 'kontra',
  saying: 'neun-aufmachen',
  look(p) {
    if (!leads(p) || !isSuitGame(p)) return null
    const good = new Set(
      [shortToFriend, longToFoe, returnSuit, partnerRuffs, forceRuffs].flatMap(
        (m) => m.look(p)?.pro ?? [],
      ),
    )
    const con = sidesOf(p).filter(
      (c) => rankOf(c) === R9 && lineOf(p, c).rounds === 0 && !good.has(c),
    )
    if (con.length === 0) return null
    return {
      pro: [],
      con,
      weight: 0.2,
      why: () => '',
      but: (c) => `${t(c)} opens a new suit without a plan. Ask first whom it helps.`,
    }
  },
}

export const LEADS: readonly Maxim[] = [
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
  aceFromLength,
  makePay,
  quietLead,
  deadSuit,
  abc,
  noTrump,
  tenSmall,
  queenMiddle,
  idleNine,
]
