/** What defenders tell each other after the deal about the tricks that somebody else has led. Sections 6 and 7 of docs/knowledge.md. */
import {
  type Card,
  cap,
  isFull,
  isJack,
  pointsOf,
  RA,
  rankOf,
  type Suit,
  suitOf,
  TRUMP,
} from '../engine/index.ts'
import { ledName } from './both.ts'
import {
  aceOf,
  byDanger,
  cost,
  danger,
  declMayRuff,
  declVoid,
  defends,
  lineOf,
  looseTen,
  partnerTakes,
  sidesOf,
  tenWithAce,
  winnersOf,
} from './judge.ts'
import type { Maxim } from './maxim.ts'
import { after, foeTakes, higherOut, isBoss, isGrand, isTrumpCard, type Pos } from './read.ts'
import { cards, howOften, odds, onlyOdds, pts, suitName, suitOne, t, vary } from './words.ts'

const follows = (p: Pos): boolean => defends(p) && p.turn > 0

function whichFull(p: Pos, c: Card): string {
  if (isTrumpCard(p, c))
    return higherOut(p, c).length > 0 ? ' A higher trump would catch it later.' : ''
  const s = lineOf(p, c)
  const other = s.mine.find((x) => x !== c && isFull(x))
  if (rankOf(c) === RA && other !== undefined)
    return ` The ace rather than ${t(other)}: one point more, and the ten is now the highest ${suitOne(s.suit)}.`
  if (looseTen(p, c)) return ` ${t(aceOf(c))} is still out and would catch it later.`
  if (declVoid(p, s.suit) && declMayRuff(p))
    return ` The declarer is out of ${suitName(s.suit)} and would trump it later.`
  return ''
}

/** A trick that my partner owns and nobody can take away: what I may put on it, and why it is safe. */
function safeTrick(p: Pos): { pool: Card[]; declDone: boolean; stands: string } | null {
  if (!follows(p) || !p.ours || p.top === null) return null
  const pool = p.legal.filter((c) => after(p, c).sure && (p.mustFollow || !isTrumpCard(p, c)))
  if (pool.length === 0) return null
  const declDone = p.foesAfter.length === 0
  const stands = declDone
    ? vary(p, 'sm0', [
        `The declarer has already played and your partner’s ${t(p.top)} stands`,
        `Your partner’s ${t(p.top)} is on top and the declarer has already played`,
        `This trick is yours for certain, ${t(p.top)} stands`,
      ])
    : `The declarer cannot beat your partner’s ${t(p.top)} any more`
  return { pool, declDone, stands }
}
/** Fulls that something could still happen to, most endangered first. */
const endangered = (p: Pos, pool: readonly Card[]): Card[] =>
  byDanger(p, pool).filter((c) => danger(p, c) >= 2)
/** The full to name when another card was wrong: the recommended one, or the one in most danger. */
const fullToGive = (fulls: readonly Card[], instead?: Card): Card =>
  instead !== undefined && fulls.includes(instead) ? instead : fulls[0]!
/** Kings and queens that may go without a loss. */
const spare = (p: Pos, pool: readonly Card[]): Card[] =>
  pool.filter(
    (c) => !isFull(c) && !isJack(c) && pointsOf(c) >= 3 && (p.mustFollow || !isTrumpCard(p, c)),
  )

const smear: Maxim = {
  id: 'smear',
  rule: 'Put a full on every trick your partner is sure to win.',
  level: 'kontra',
  saying: 'gut-schmiert',
  look(p) {
    const safe = safeTrick(p)
    const order = safe ? endangered(p, safe.pool) : []
    if (!safe || order.length === 0) return null
    const first = danger(p, order[0]!)
    return {
      pro: order.filter((c) => danger(p, c) >= first - 0.5),
      con: first >= 4 ? p.legal.filter((c) => pointsOf(c) < 10) : [],
      also: (c) => isFull(c) && safe.pool.includes(c),
      weight: first >= 4 ? 0.95 : 0.6,
      why: (c) => `${safe.stands}: put ${t(c)} on it.${whichFull(p, c)}`,
      but: (c, instead) =>
        `The trick already belonged to your side, and ${t(c)} added ${pointsOf(c) ? `only ${pts(pointsOf(c))}` : 'nothing'}. ${t(fullToGive(order, instead))} was waiting for exactly that.`,
      head: () => 'smear it',
      think: (c) => [
        `Whose trick is this? My partner’s ${t(p.top!)} is on top, and the declarer ${safe.declDone ? 'has played' : 'cannot beat it'}. It is ours.`,
        order.length > 1
          ? `Which full? ${cards(order)}. The one in most danger goes first: ${t(c)}.`
          : `I have one full to give, ${t(c)}.`,
      ],
    }
  },
}

/** The wrong one of two fulls. The reason for the right one stands in `smear`. */
const endangeredFirst: Maxim = {
  id: 'endangered-full-first',
  rule: 'Of several fulls, give your partner the one in most danger first.',
  level: 'kontra',
  look(p) {
    const safe = safeTrick(p)
    const order = safe ? endangered(p, safe.pool) : []
    const [first] = order
    if (!safe || first === undefined) return null
    const con = safe.pool.filter((c) => isFull(c) && danger(p, c) < danger(p, first) - 0.5)
    if (con.length === 0) return null
    return {
      pro: [],
      con,
      weight: 0.6,
      why: () => '',
      but: (c, instead) => {
        const full = fullToGive(order, instead)
        return `${t(c)} ${isBoss(p, c) ? 'may still win a trick itself' : 'is in less danger'}. ${t(full)} was the one to give.${whichFull(p, full)}`
      },
    }
  },
}

const sureFull: Maxim = {
  id: 'keep-a-sure-full',
  rule: 'Before you give an ace, or a ten whose ace is gone, ask whether it can still win a trick itself.',
  level: 'kontra',
  look(p) {
    const safe = safeTrick(p)
    if (!safe || endangered(p, safe.pool).length > 0) return null
    const [instead] = spare(p, safe.pool)
    const con = safe.pool.filter((c) => isFull(c) && isBoss(p, c))
    if (instead === undefined || con.length === 0) return null
    return {
      pro: [],
      con,
      weight: 0.55,
      why: () => '',
      but: (c) =>
        `${t(c)} is the highest ${isTrumpCard(p, c) ? 'trump' : suitOne(suitOf(c))} left and can win a trick itself. ${t(instead)} would have been enough here.`,
    }
  },
}

const smearSmall: Maxim = {
  id: 'smear-small',
  rule: 'With no full to spare, give your partner’s trick a king or a queen.',
  level: 'kontra',
  look(p) {
    const safe = safeTrick(p)
    if (!safe || endangered(p, safe.pool).length > 0) return null
    const pro = spare(p, safe.pool)
    if (pro.length === 0 || pro.length === p.legal.length) return null
    return {
      pro,
      con: safe.pool.filter((c) => pointsOf(c) === 0),
      also: (c) => safe.pool.includes(c) && pointsOf(c) >= 3,
      weight: 0.55,
      why: (c) =>
        `${safe.stands}. ${safe.pool.some(isFull) ? 'Your fulls win tricks themselves' : 'You have no full to give'}, so give ${t(c)}.`,
      but: (c) =>
        `The trick was already yours. ${t(pro[0]!)} would have brought ${pointsOf(pro[0]!)} points, ${t(c)} brought none.`,
      head: () => 'points you can spare',
      think: () => [
        `Whose trick is this? My partner’s ${t(p.top!)} is on top and safe.`,
        'So it gets the points I can spare.',
      ],
    }
  },
}

/** My partner leads the trick, but the declarer still has to play. */
const likelySmear: Maxim = {
  id: 'likely-smear',
  rule: 'Put points on your partner’s card if the declarer can hardly beat it.',
  level: 'kontra',
  saying: 'gut-schmiert',
  look(p) {
    if (!follows(p) || !p.ours || p.top === null || p.foesAfter.length === 0) return null
    const pool = p.legal.filter((c) => !after(p, c).mine)
    if (pool.length === 0 || !after(p, pool[0]!).foeMay) return null
    const risk = foeTakes(p, pool[0]!)
    if (risk > 0.4) return null
    const order = byDanger(p, pool).filter((c) => danger(p, c) >= 2)
    const pro =
      order.length > 0
        ? order.slice(0, 1)
        : pool.filter((c) => pointsOf(c) >= 3 && !isFull(c) && !isTrumpCard(p, c))
    if (pro.length === 0 || pro.length === p.legal.length) return null
    return {
      pro,
      also: (c) => pool.includes(c) && pointsOf(c) >= 3,
      weight: 0.6,
      why: (c) =>
        `Your partner’s ${t(p.top!)} should hold: the declarer can ${howOften(risk, 'take', 'it', onlyOdds(risk))}. Put ${t(c)} on it.`,
      head: () => 'the trick will probably hold',
      think: () => [
        `The declarer still has to play. Is there something to beat ${t(p.top!)} with? ${cap(odds(risk))}.`,
        'That is good enough for points.',
      ],
    }
  },
}

const notYet: Maxim = {
  id: 'not-yet-safe',
  rule: 'Do not put a full on a trick the declarer can still take.',
  level: 'kontra',
  look(p) {
    if (!follows(p) || !p.ours || p.top === null || p.foesAfter.length === 0) return null
    const risk = new Map(p.legal.map((c) => [c, foeTakes(p, c)]))
    // If one of my cards makes the trick safe, that is another rule's business.
    if (Math.min(...risk.values()) < 0.55) return null
    const con = p.legal.filter(isFull)
    const least = Math.min(...p.legal.map((x) => cost(p, x)))
    // A card that goes on top is another story: that one is meant to win.
    const pro = p.legal.filter(
      (c) => !after(p, c).mine && (pointsOf(c) === 0 || cost(p, c) <= least + 1),
    )
    if (pro.length === 0 || pro.length === p.legal.length) return null
    const r = (c: Card): number => risk.get(c)!
    return {
      pro,
      con,
      also: (c) => !isFull(c),
      weight: con.length > 0 ? 0.55 : 0.35,
      why: (c) =>
        `The declarer still plays and can ${howOften(r(c), 'take', 'this')}. Give ${t(c)} and keep your points${con.length > 0 ? `, above all ${t(con[0]!)}` : ''}.`,
      but: (c) =>
        `The declarer still had to play and could ${howOften(r(c), 'take', 'the trick')}. A full like ${t(c)} waits until the trick is safe.`,
      head: () => 'nothing yet, the declarer still plays',
      think: (c) => [
        `The declarer plays last and can ${howOften(r(c), 'take', 'this trick')}, whatever I do.`,
        'Not safe enough for points.',
      ],
    }
  },
}

/** The declarer is on top, my partner still plays and can probably beat it. */
const hopeSmear: Maxim = {
  id: 'partner-will-take-it',
  rule: 'If your partner still plays and can probably beat the declarer’s card, give points in advance.',
  level: 'kontra',
  saying: 'gut-schmiert',
  look(p) {
    if (!follows(p) || p.ours || !p.partnerAfter || p.top === null) return null
    const pool = p.legal.filter((c) => !after(p, c).mine && (p.mustFollow || !isTrumpCard(p, c)))
    const chanceUp = partnerTakes(p)
    if (pool.length === 0 || chanceUp < 0.55) return null
    const order = byDanger(p, pool).filter((c) => danger(p, c) >= 2)
    const pro = [...order, ...pool.filter((c) => pointsOf(c) >= 3 && pointsOf(c) < 10)]
    if (pro.length === 0 || pro.length === p.legal.length) return null
    return {
      pro,
      also: (c) => pool.includes(c) && pointsOf(c) >= 3,
      weight: 0.5,
      why: (c) =>
        vary(p, 'hs', [
          `Your partner can ${howOften(chanceUp, 'beat', t(p.top!))}, so give points in advance: ${t(c)}.`,
          `Your partner still plays and ${howOften(chanceUp, 'beats', t(p.top!))}. Put ${t(c)} on it before your partner plays.`,
        ]),
      head: () => 'your partner will probably take it',
      think: () => [
        `The declarer is on top with ${t(p.top!)}, and my partner still plays. Can my partner beat it? ${cap(odds(chanceUp))}.`,
        'Then this will be our trick, and I give points in advance.',
      ],
    }
  },
}

const cheapOnLikelyLost: Maxim = {
  id: 'cheap-on-likely-lost',
  rule: 'If your partner can hardly beat the declarer’s card, give as little as possible.',
  level: 'kontra',
  look(p) {
    if (!follows(p) || p.ours || !p.partnerAfter || p.top === null) return null
    const pool = p.legal.filter((c) => !after(p, c).mine)
    if (pool.length === 0 || !after(p, pool[0]!).friendMay) return null
    const up = partnerTakes(p)
    if (up > 0.3) return null
    const least = Math.min(...pool.map((c) => cost(p, c)))
    const pro = pool.filter((c) => cost(p, c) <= least + 1.2)
    const fewest = Math.min(...pool.map(pointsOf))
    const con = pool.filter(
      (c) => pointsOf(c) >= 3 && pointsOf(c) > fewest && cost(p, c) >= least + 2.5,
    )
    if (pro.length === p.legal.length) return null
    const onlyTrump = p.lead !== TRUMP && isBoss(p, p.top)
    return {
      pro,
      con,
      also: (c) => pointsOf(c) === fewest,
      weight: 0.6,
      why: (c) =>
        tenWithAce(p)
          ? `The declarer led ${t(p.top!)} with ${t(aceOf(p.top!))} still out, and probably holds that one too. Give ${t(c)} and keep your points.`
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
    }
  },
}

const secondHand: Maxim = {
  id: 'second-hand-high',
  rule: 'Second to play after the declarer: go high if you can take the trick.',
  level: 'kontra',
  look(p) {
    if (!follows(p) || p.turn !== 1 || p.topSeat !== p.decl || !p.mustFollow) return null
    // A jack for a jack is a good trade. On a small trump it is not, see keep-jack.
    const jackLed = isJack(p.top!)
    const pro = winnersOf(p).filter((c) => p.lead !== TRUMP || jackLed || !isJack(c))
    if (pro.length === 0 || pro.length === p.legal.length) return null
    return {
      pro,
      con: p.legal.filter((c) => !pro.includes(c) && !after(p, c).mine),
      also: (c) => after(p, c).mine,
      weight: p.lead === TRUMP && !jackLed ? 0.4 : 0.6,
      // "As high as he can": with several cards that win, the lowest of them is often enough.
      saying: pro.length === 1 ? 'zweiter-mann' : undefined,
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
    }
  },
}

const ruffMiddle: Maxim = {
  id: 'trump-in-the-middle',
  rule: 'Out of the suit the declarer led: trump it if there is something in it.',
  level: 'ouvert',
  look(p) {
    if (!follows(p) || p.turn !== 1 || p.mustFollow || p.lead === TRUMP || p.topSeat !== p.decl)
      return null
    const pro = winnersOf(p)
    if (pro.length === 0 || pro.length === p.legal.length || p.pot < 3) return null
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
    }
  },
}

const liftOver: Maxim = {
  id: 'lift-over',
  rule: 'If the declarer plays last, go over your partner’s card on a fat trick, so that it holds.',
  level: 'ouvert',
  look(p) {
    if (!follows(p) || p.turn !== 1 || !p.ours || p.foesAfter.length === 0) return null
    const risks = new Map(p.legal.map((c) => [c, foeTakes(p, c)]))
    const now = Math.max(...risks.values())
    const least = Math.min(...risks.values())
    // In the suit the last high card takes away every way to win but trumping, even if the odds move little.
    // Going over with a trump is worth it even if it only makes the trick dearer for the declarer.
    const worth = p.mustFollow
      ? least <= 0.65 && least <= now - 0.05
      : least <= 0.75 && least <= now - 0.18
    if (now < 0.5 || !worth) return null
    // Nobody spends a high card on a thin trick to keep it.
    const pro = winnersOf(p).filter(
      (c) => risks.get(c)! <= least + 0.05 && p.pot + pointsOf(c) >= 10,
    )
    if (pro.length === 0 || pro.length === p.legal.length) return null
    return {
      pro,
      also: (c) => after(p, c).mine,
      weight: isGrand(p) ? 0.35 : 0.5,
      saying: pro.length === 1 ? 'zweiter-mann' : undefined,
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
    }
  },
}

/** Cards of mine that would only take the trick away from my partner. */
function waste(p: Pos, which: (c: Card) => boolean): { con: Card[]; pro: Card[] } | null {
  if (!follows(p) || !p.ours || p.top === null) return null
  const stay = p.legal.filter((c) => !after(p, c).mine)
  if (stay.length === 0 || !after(p, stay[0]!).sure) return null
  const con = p.legal.filter(which)
  if (con.length === 0 || con.length === p.legal.length) return null
  return { con, pro: stay.filter((c) => pointsOf(c) < 10 && !con.includes(c)) }
}

const leavePartner: Maxim = {
  id: 'leave-partners-trick',
  rule: 'Do not trump a trick your partner already owns.',
  level: 'kontra',
  look(p) {
    if (p.lead === TRUMP) return null
    const x = waste(p, (c) => isTrumpCard(p, c) && after(p, c).mine)
    if (!x) return null
    const kept = x.con.some(isJack) ? x.con.filter(isJack) : x.con
    return {
      ...x,
      also: (c) => !x.con.includes(c),
      weight: 0.6,
      why: () =>
        `Your partner’s ${t(p.top!)} already has the trick. Keep ${cards(kept.slice(0, 2))}.`,
      but: (c) => `Your partner’s ${t(p.top!)} already had the trick. Trumping it wastes ${t(c)}.`,
      head: () => 'the trick is already yours',
      think: () => [
        `Whose trick is this? Already ours, with ${t(p.top!)}. My trumps can do more elsewhere.`,
      ],
    }
  },
}

/** On a trump trick the jacks are too good for a trick that is ours, whether they win it or not. */
const spareJacks: Maxim = {
  id: 'spare-your-jacks',
  rule: 'Do not put a jack on a trick your partner already owns.',
  level: 'kontra',
  look(p) {
    if (p.lead !== TRUMP) return null
    const x = waste(p, isJack)
    return (
      x && {
        ...x,
        also: (c) => !isJack(c),
        weight: 0.3,
        why: () =>
          `Your partner’s ${t(p.top!)} already has the trick. Keep ${cards(x.con.slice(0, 2))}.`,
        but: (c) =>
          `Your partner’s ${t(p.top!)} already had the trick. ${t(c)} can win another one.`,
        head: () => 'the trick is already yours',
        think: () => [
          `Whose trick is this? Already ours, with ${t(p.top!)}. My jacks can win another one.`,
        ],
      }
    )
  },
}

const takeIt: Maxim = {
  id: 'take-it',
  rule: 'Last to play and able to win: take the trick if there is something in it.',
  level: 'karo',
  saying: 'einen-mitnehmen',
  look(p) {
    if (!follows(p) || p.turn !== 2 || p.ours) return null
    const pro = winnersOf(p)
    const ruff = !p.mustFollow
    if (pro.length === 0 || pro.length === p.legal.length || (ruff && p.pot < 3)) return null
    const fat = p.pot >= 10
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
    }
  },
}

const COUNTER: Record<Suit, Suit> = { 0: 1, 1: 0, 2: 3, 3: 2 }
const counterSuit: Maxim = {
  id: 'counter-suit',
  rule: 'In a Grand, your first discard asks for the other suit of the same color.',
  level: 'grand',
  look(p) {
    if (!follows(p) || !isGrand(p) || p.mustFollow || p.discards.some((d) => d.seat === p.me))
      return null
    const pro = sidesOf(p).filter((c) => {
      const want = p.suits[COUNTER[suitOf(c)]]
      return pointsOf(c) < 10 && want.mine.length > 0 && rankOf(want.mine[0]!) === RA
    })
    if (pro.length === 0 || pro.length === p.legal.length) return null
    return {
      pro,
      also: (c) =>
        !isTrumpCard(p, c) && p.suits[COUNTER[suitOf(c)]].mine.some((x) => rankOf(x) === RA),
      weight: 0.4,
      why: (c) => {
        const want = COUNTER[suitOf(c)]
        return `Many tables read your first discard in a Grand as a wish for the other suit of the same color: ${t(c)} asks for ${suitName(want)}, where you hold ${t(p.suits[want].mine[0]!)}.`
      },
      head: (c) => `it asks for ${suitName(COUNTER[suitOf(c)])}`,
      think: (c) => [
        `My first discard speaks to my partner. I want ${suitName(COUNTER[suitOf(c)])}, so I throw ${suitName(suitOf(c))}.`,
      ],
    }
  },
}

const keepJack: Maxim = {
  id: 'keep-jack',
  rule: 'Do not spend a jack on a trick that is worth nothing.',
  level: 'ouvert',
  saying: 'enten-fett',
  look(p) {
    // The declarer led a small trump and my partner still plays: a jack is too good for that as well.
    const small =
      p.lead === TRUMP && p.turn === 1 && p.top !== null && !isJack(p.top) && p.partnerAfter
    if (!follows(p) || (p.mustFollow && !small) || p.ours || p.pot > (small ? 4 : 3)) return null
    const con = winnersOf(p).filter((c) => isJack(c))
    if (con.length === 0) return null
    const pro = p.legal.filter((c) => !after(p, c).mine && pointsOf(c) <= 4)
    if (pro.length === 0) return null
    const pot = p.pot ? `Only ${pts(p.pot)}` : 'No points'
    return {
      pro,
      con,
      also: (c) => !isJack(c),
      weight: 0.35,
      why: () => `${pot} on the table. Keep ${t(con[0]!)} for a fat trick later.`,
      but: (c) =>
        `${t(c)} is worth more than this trick, which had ${pts(p.pot)} in it. The fat ones come later.`,
      head: () => 'let this one go',
      think: () => [`Is this trick worth a jack? ${pot} so far. No.`],
    }
  },
}

export const ANSWERS: readonly Maxim[] = [
  smear,
  endangeredFirst,
  sureFull,
  smearSmall,
  likelySmear,
  notYet,
  hopeSmear,
  cheapOnLikelyLost,
  takeIt,
  ruffMiddle,
  secondHand,
  liftOver,
  leavePartner,
  spareJacks,
  counterSuit,
  keepJack,
]
