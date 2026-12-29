/** Rules that hold on either side of the table. */
import {
  type Card,
  cap,
  isFull,
  isJack,
  isVoid,
  pointsOf,
  R10,
  RA,
  RK,
  rankOf,
  type Seat,
  type Suit,
  suitOf,
  TRUMP,
} from '../engine/index.ts'
import {
  aceOf,
  cost,
  danger,
  foesMayTrump,
  hasOut,
  held,
  isGuard,
  lineOf,
  sidesOf,
  tenOf,
  underAceLead,
  underBoss,
  winnersOf,
} from './judge.ts'
import type { Maxim } from './maxim.ts'
import {
  after,
  foeTakes,
  higherOut,
  isBoss,
  isGrand,
  isNull,
  isTrumpCard,
  type Pos,
} from './read.ts'
import { cards, leadOne, pts, suitName, suitOne, t, vary, who } from './words.ts'

const plays = (p: Pos): boolean => !isNull(p) && p.legal.length > 1
const leads = (p: Pos): boolean => plays(p) && p.turn === 0
const follows = (p: Pos): boolean => plays(p) && p.turn > 0

/** Why nobody can answer my card any more. */
function noAnswer(p: Pos, first = false): string {
  if (p.last) return first ? 'I play last' : 'You play last'
  if (!p.solo && p.foesAfter.length === 0) return 'The declarer has already played'
  return first ? 'Nobody behind me can beat it' : 'Nobody behind you can beat it'
}

export const cashWinners: Maxim = {
  id: 'cash-winners',
  rule: 'When nobody can trump any more, cash the highest cards that are left.',
  level: 'kreuz',
  look(p) {
    if (!leads(p)) return null
    const pro = sidesOf(p).filter((c) => pointsOf(c) >= 3 && after(p, c).sure)
    if (pro.length === 0) return null
    const dry = !foesMayTrump(p)
    return {
      pro,
      also: (c) => !isTrumpCard(p, c) && after(p, c).sure,
      weight: 0.85,
      why(c) {
        // For a defender only the declarer counts: a higher card may still be with the partner.
        if (!p.solo)
          return dry
            ? `The declarer has no trumps left and cannot beat ${t(c)}: take the ${pointsOf(c)} points.`
            : `The declarer can neither beat ${t(c)} nor trump it: a sure trick.`
        if (!dry) return `Neither defender can beat ${t(c)} or trump it: a sure trick.`
        if (!isBoss(p, c))
          return `The defenders have no trumps left and cannot beat ${t(c)}. Cash it.`
        return vary(p, 'cw', [
          `The defenders have no trumps left and nothing out there beats ${t(c)}: take the ${pointsOf(c)} points.`,
          `No trump can stop ${t(c)} any more, and no ${suitOne(suitOf(c))} that is out beats it.`,
          `${t(c)} is the highest ${suitOne(suitOf(c))} left and nobody can trump it. Cash it.`,
        ])
      },
      but: () =>
        p.solo
          ? `${cards(pro)} could not be beaten any more.`
          : `The declarer could not stop ${cards(pro, 'or')}.`,
      head: () => 'nothing can stop it',
      think: (c) => [
        dry
          ? `Who can still trump? ${p.solo ? 'Nobody.' : 'Not the declarer.'}`
          : `Can ${p.solo ? 'anybody' : 'the declarer'} beat or trump ${t(c)}? No.`,
        p.solo && isBoss(p, c)
          ? `So the highest ${suitOne(suitOf(c))} wins, and that is mine: ${t(c)}.`
          : `So ${t(c)} is safe from ${p.solo ? 'both of them' : 'the declarer'}.`,
      ],
    }
  },
}

export const forceOutAce: Maxim = {
  id: 'force-out-the-ace',
  rule: 'With king and ten, lead the king: it drives out the ace and makes the ten the highest.',
  level: 'ouvert',
  look(p) {
    if (!leads(p)) return null
    const pro = held(p)
      .filter(
        (s) =>
          hasOut(s, RA) &&
          s.mine.some((c) => rankOf(c) === R10) &&
          s.mine.some((c) => rankOf(c) === RK) &&
          // Somebody has to be there who may have the ace and must play it.
          (p.solo
            ? [0, 1, 2].some((x) => x !== p.me && !isVoid(p.k, x as Seat, s.suit))
            : !isVoid(p.k, p.decl, s.suit)),
      )
      .map((s) => s.mine.find((c) => rankOf(c) === RK)!)
    if (pro.length === 0) return null
    return {
      pro,
      weight: 0.45,
      why: (c) =>
        vary(p, 'foa', [
          `${t(c)} drives out ${t(aceOf(c))}. After that ${t(tenOf(c))} is the highest ${suitOne(suitOf(c))}.`,
          `Lead ${t(c)}, not ${t(tenOf(c))}: whoever beats it has to spend ${t(aceOf(c))} or a trump, and your ten moves up.`,
        ]),
      head: () => `drive out ${t(aceOf(pro[0]!))}`,
      think: (c) => [
        `${t(tenOf(c))} is worth nothing to me while ${t(aceOf(c))} is out.`,
        `So the ace has to go. ${t(c)} costs 4 points and brings it out.`,
      ],
    }
  },
}

/** Low from a suit whose highest card is mine: the trick is gone, and the ace may be trumped next time. */
export const underTheAce: Maxim = {
  id: 'under-the-ace',
  rule: 'Do not lead low from a suit whose highest card is yours.',
  level: 'kreuz',
  look(p) {
    if (!leads(p)) return null
    const con = p.legal.filter((c) => {
      if (!underBoss(p, c) || lineOf(p, c).out.length === 0) return false
      if (!p.solo) return underAceLead(p, c) && !isVoid(p.k, p.decl, suitOf(c))
      // Ace, king and a small one with long trumps is the known exception: one round away, then the ace catches the ten.
      const king = lineOf(p, c).mine.some((x) => rankOf(x) === RK)
      return !(king && (p.trumps.length >= 5 || !foesMayTrump(p)))
    })
    if (con.length === 0 || con.length === p.legal.length) return null
    return {
      pro: [],
      con,
      weight: p.solo ? 0.6 : 0.45,
      why: () => '',
      but(c) {
        const s = lineOf(p, c)
        const top = t(s.mine[0]!)
        if (!p.solo)
          return `${t(c)} leaves ${top} at home: the declarer may win this ${suitOne(s.suit)} cheaply and be out of them before you get to play it.`
        return foesMayTrump(p)
          ? `${t(c)} gives the trick away while you hold ${top}. The next time ${suitName(s.suit)} are led, somebody may trump it.`
          : `${t(c)} gives the trick away, and you held ${top}, which nobody could have beaten.`
      },
    }
  },
}

/** The trick cannot be won any more. */
export const cheapOnLost: Maxim = {
  id: 'cheap-on-lost',
  rule: 'On a trick you cannot win, play the card that costs least.',
  level: 'karo',
  look(p) {
    if (!follows(p) || p.ours) return null
    if (!p.legal.every((c) => after(p, c).lost)) return null
    const least = Math.min(...p.legal.map((c) => cost(p, c)))
    const pro = p.legal.filter((c) => cost(p, c) <= least + 1.2)
    const fewest = Math.min(...p.legal.map(pointsOf))
    const con = p.legal.filter(
      (c) => pointsOf(c) >= 3 && pointsOf(c) > fewest && cost(p, c) >= least + 2.5,
    )
    if (pro.length === p.legal.length) return null
    const owner = p.solo ? 'the defenders’' : 'the declarer’s'
    /** Why c goes although x has fewer points. Null if there is no reason but that it hardly matters. */
    const worthIt = (c: Card, x: Card): string | null =>
      cost(p, c) > cost(p, x)
        ? null
        : isJack(x)
          ? 'the jack can still take a trick'
          : isTrumpCard(p, x) && !isTrumpCard(p, c)
            ? 'a trump is worth more than that'
            : isGuard(p, x)
              ? `it guards ${t(tenOf(x))}`
              : isBoss(p, x)
                ? 'it can still win a trick'
                : !isTrumpCard(p, c) && lineOf(p, c).mine.length === 1 && p.trumps.length > 0
                  ? `then you are out of ${suitName(suitOf(c))} and can trump them`
                  : null
    return {
      pro,
      con,
      also: (c) => pointsOf(c) === fewest,
      weight: 0.8,
      why(c) {
        const fewer = p.legal.filter((x) => pointsOf(x) < pointsOf(c))
        const keep = fewer.find(isJack) ?? fewer[0]
        if (keep !== undefined) {
          const more = pts(pointsOf(c) - pointsOf(keep))
          const reason = worthIt(c, keep)
          return reason
            ? `This trick is ${owner}. Give ${t(c)} and keep ${t(keep)}: ${more} more now, but ${reason}.`
            : `This trick is ${owner}. ${t(c)} costs ${more} more than ${t(keep)}, so it hardly matters which one goes.`
        }
        if (pointsOf(c) === 0)
          return vary(p, 'col', [
            `You cannot beat ${t(p.top!)}: give a card without points, ${t(c)}.`,
            `This trick is ${owner} whatever you do. ${t(c)} costs nothing.`,
            `${t(p.top!)} takes it, so it gets nothing from you.`,
          ])
        return `This trick is ${owner}. ${t(c)} is the least you can give.`
      },
      but: (c) =>
        `The trick was lost anyway, and ${t(c)} carried ${pts(pointsOf(c))} over. ${t(pro[0]!)} would have ${pointsOf(pro[0]!) ? 'been cheaper' : 'cost nothing'}.`,
      head: () => 'the cheapest card',
      think: () => [
        `Can ${p.solo ? 'I' : 'we'} still win this? ${t(p.top!)} is on top and I cannot beat it${p.partnerAfter ? ', nor can my partner' : ''}. No.`,
        'Then it gets as little as possible.',
      ],
    }
  },
}

/** What a card with few points could still do. Null if nothing. */
function stillUseful(p: Pos, c: Card): string | null {
  if (isJack(c)) return `${t(c)} could have taken another trick`
  if (isTrumpCard(p, c)) return `${t(c)} is a trump, and a trump can still take a trick`
  if (isGuard(p, c)) return `${t(c)} was the guard of your ${t(tenOf(c))}`
  return isBoss(p, c) && lineOf(p, c).out.length > 0 ? `${t(c)} could still have won a trick` : null
}

/** The fewest points are not always the lowest price. */
export const keepUseful: Maxim = {
  id: 'keep-the-useful-card',
  rule: 'On a trick you cannot win, keep the trump, the guard or the winner, and rather give a point or two more.',
  level: 'kreuz',
  look(p) {
    if (!follows(p) || p.ours || p.legal.some((c) => after(p, c).mine)) return null
    const least = Math.min(...p.legal.map((c) => cost(p, c)))
    const con = p.legal.filter(
      (c) => pointsOf(c) <= 2 && cost(p, c) >= least + 2.5 && stillUseful(p, c) !== null,
    )
    const instead = p.legal.find((c) => cost(p, c) <= least + 0.1)
    if (con.length === 0 || instead === undefined || con.length === p.legal.length) return null
    return {
      pro: [],
      con,
      weight: 0.6,
      why: () => '',
      but: (c) => `${stillUseful(p, c)}. ${t(instead)} would have done here.`,
    }
  },
}

/** I can win for certain and hold more than one card that does it. */
export const enoughToWin: Maxim = {
  id: 'enough-to-win',
  rule: 'If nobody can beat you any more, win with a card you do not need later.',
  level: 'kreuz',
  look(p) {
    if (!follows(p) || p.ours) return null
    const sure = winnersOf(p).filter((c) => after(p, c).sure)
    if (sure.length < 2 || sure.some((c) => danger(p, c) >= 5 && isFull(c))) return null
    // Points count now; what a card could still do later counts against spending it.
    const later = (c: number): number =>
      isTrumpCard(p, c)
        ? isBoss(p, c)
          ? 9
          : isJack(c)
            ? 6
            : 1
        : isBoss(p, c) && lineOf(p, c).out.length > 0
          ? 9
          : 0
    const gain = (c: number): number => pointsOf(c) - later(c)
    const best = Math.max(...sure.map(gain))
    const pro = sure.filter((c) => gain(c) >= best - 0.5)
    // Ace and ten together are equals: spending one of them keeps the other, there is nothing to choose.
    const keep = sure
      .filter((c) => !pro.includes(c) && later(c) >= 6 && pro.some((x) => later(x) < later(c)))
      .toSorted((x, y) => later(y) - later(x) || Number(isJack(y)) - Number(isJack(x)) || y - x)
    if (pro.length === 0 || keep.length === 0) return null
    const high = keep[0]!
    const role = isBoss(p, high)
      ? `, the highest ${leadOne(isTrumpCard(p, high) ? TRUMP : suitOf(high))} left,`
      : ''
    return {
      pro,
      con: keep,
      also: (c) => sure.includes(c) && !keep.includes(c),
      weight: 0.5,
      why: (c) =>
        `${noAnswer(p)}, so ${t(c)} is enough to win it. Keep ${t(high)}${role} for another trick.`,
      but: (c) =>
        `${t(pro[0]!)} would have won this trick as well, and ${t(c)} would still be in your hand.`,
      head: () => 'that is enough',
      think: (c) => [
        `${noAnswer(p, true)}. What do I need to beat ${t(p.top!)}? ${t(c)} does it.`,
        `${t(high)} can win another one.`,
      ],
    }
  },
}

/** Ace, ten and king in one hand are equals. If a trump may come, risk the one with the fewest points. */
export const lowestEqual: Maxim = {
  id: 'lowest-of-equals',
  rule: 'If the trick may still be trumped, play the lowest of your equal cards.',
  level: 'kreuz',
  look(p) {
    if (!plays(p) || p.lead === TRUMP) return null
    // Not for a lead against a Grand: the first round of a suit is the safest one, so the ace goes first. In 26 such hands,
    // each counted in about 600 to 1500 layouts, the lowest card was behind by 6 wins in 100 on average, and never ahead.
    if (isGrand(p) && !p.solo && p.turn === 0) return null
    const boss = sidesOf(p).filter((c) => isBoss(p, c) && (p.turn === 0 || after(p, c).mine))
    const pro: number[] = []
    const con: number[] = []
    for (const s of held(p)) {
      // Highest first, unlike the hand itself.
      const eq = s.mine.filter((c) => boss.includes(c))
      if (eq.length < 2 || pointsOf(eq.at(-1)!) < 3) continue
      const risk = foeTakes(p, eq[0]!)
      if (risk < 0.45) continue
      pro.push(eq.at(-1)!)
      con.push(...eq.slice(0, -1).filter((c) => pointsOf(c) - pointsOf(eq.at(-1)!) >= 3))
    }
    if (pro.length === 0 || con.length === 0) return null
    return {
      pro,
      con,
      weight: 0.45,
      why: (c) =>
        `${t(c)} wins as surely as ${t(lineOf(p, c).mine[0]!)}: only a trump can beat either. If it is trumped, you lose ${pointsOf(c)} points instead of ${pointsOf(lineOf(p, c).mine[0]!)}.`,
      but: (c) => {
        const low = pro.find((x) => suitOf(x) === suitOf(c))!
        return `${t(low)} would have done the same job as ${t(c)} at a lower price. Only a trump beats either.`
      },
      head: (c) => `as good as ${t(lineOf(p, c).mine[0]!)}, and cheaper`,
      think: (c) => [
        `${cards(boss.filter((x) => suitOf(x) === suitOf(c)))} are equals: nothing out there beats any of them, except a trump.`,
        'So I risk the cheapest.',
      ],
    }
  },
}

/** Cards that win here for certain and that something higher could catch later. */
const catchable = (p: Pos): Card[] =>
  winnersOf(p).filter((c) => after(p, c).sure && higherOut(p, c).length > 0)

/** Why the card should win now, while nothing can go over it. */
function homeText(p: Pos, c: Card): string {
  const h = higherOut(p, c)
  const total = p.pot + pointsOf(c)
  if (!p.mustFollow)
    return vary(p, 'bh', [
      p.last || !p.solo
        ? `${noAnswer(p)}, so nobody can go over ${t(c)}. Bring it home: ${total} points in one trick.`
        : `Nobody behind you can go over ${t(c)}. Bring it home: ${total} points in one trick.`,
      `Trump with ${t(c)} now, while nobody can catch it. ${cards(h.slice(0, 2))} ${h.length === 1 ? 'is' : 'are'} still out.`,
    ])
  return vary(p, 'bh2', [
    `${t(c)} wins this one for certain. With ${cards(h.slice(0, 2))} still out, it might not win another.`,
    `${noAnswer(p)}: bring ${t(c)} home before ${t(h[0]!)} catches it.`,
  ])
}
const homeThoughts = (p: Pos, c: Card): string[] => [
  `${noAnswer(p, true)}. Whatever I put on top now stays on top.`,
  `${t(c)} can still be caught by ${t(higherOut(p, c)[0]!)} later. Here it is safe.`,
]

/** A full that a higher card could catch later wins here for certain. */
export const bringItHome: Maxim = {
  id: 'bring-the-full-home',
  rule: 'Win with the full that would otherwise be caught.',
  level: 'kreuz',
  look(p) {
    if (!follows(p) || p.ours) return null
    const pro = catchable(p).filter(isFull)
    if (pro.length === 0 || pro.length === p.legal.length) return null
    return {
      pro,
      weight: 0.8,
      why: (c) => homeText(p, c),
      head: () => 'bring the full home',
      think: (c) => homeThoughts(p, c),
    }
  },
}

/** The same with fewer points at stake. */
export const bringPoints: Maxim = {
  id: 'bring-the-points-home',
  rule: 'Win with the king or queen that could be caught later, and keep the small ones.',
  level: 'kreuz',
  look(p) {
    if (!follows(p) || p.ours) return null
    const sure = catchable(p)
    if (sure.some(isFull)) return null
    const most = Math.max(0, ...sure.filter((c) => !isJack(c)).map(pointsOf))
    const pro = most >= 3 ? sure.filter((c) => pointsOf(c) === most) : []
    if (pro.length === 0 || pro.length === p.legal.length) return null
    return {
      pro,
      also: (c) => sure.includes(c) && [3, 4].includes(pointsOf(c)),
      weight: 0.45,
      why: (c) => homeText(p, c),
      head: () => 'bring the points home',
      think: (c) => homeThoughts(p, c),
    }
  },
}

export const guardTen: Maxim = {
  id: 'guard-the-ten',
  rule: 'Do not strip a ten of its small card while the ace is out.',
  level: 'kontra',
  look(p) {
    if (!follows(p) || p.mustFollow) return null
    const con = p.legal.filter((c) => isGuard(p, c))
    if (con.length === 0 || con.length === p.legal.length) return null
    return {
      pro: [],
      con,
      weight: 0.55,
      why: () => '',
      but: (c) =>
        `${t(c)} was the guard of your ${t(tenOf(c))}. Bare, it falls to ${t(aceOf(c))} the next time ${suitName(suitOf(c))} are led.`,
    }
  },
}

/** A free discard of the last card of a suit. */
export const clearSuit: Maxim = {
  id: 'clear-short-suit',
  rule: 'When you cannot follow, throw away the last card of a suit.',
  level: 'kontra',
  look(p) {
    if (!follows(p) || p.mustFollow) return null
    const pro = held(p)
      .filter((s) => s.mine.length === 1 && s.out.length > 0)
      .map((s) => s.mine[0]!)
      .filter((c) => p.legal.includes(c) && pointsOf(c) <= 4 && !isBoss(p, c))
    if (pro.length === 0) return null
    const trump = p.trumps.length > 0
    // A void needs a few tricks to pay off.
    if ((!trump && p.solo) || p.left < (trump ? 3 : 4)) return null
    return {
      pro,
      also: (c) => !isTrumpCard(p, c) && lineOf(p, c).mine.length === 1,
      weight: trump ? 0.45 : 0.3,
      why: (c) =>
        trump
          ? vary(p, 'cs', [
              `${t(c)} is your only ${suitOne(suitOf(c))}. Throw it, and you can trump ${suitName(suitOf(c))} from now on.`,
              `Get rid of ${t(c)}: without ${suitName(suitOf(c))} you can trump the next one.`,
            ])
          : `${t(c)} is your last ${suitOne(suitOf(c))}. Without it you can smear when your partner wins ${suitName(suitOf(c))}.`,
      head: (c) => `and you are out of ${suitName(suitOf(c))}`,
      think: (c) => [
        `What do I need least? ${t(c)} is my last ${suitOne(suitOf(c))}, and a void ${trump ? 'lets me trump' : 'lets me smear'}.`,
      ],
    }
  },
}

/** For the texts of `take` maxims. */
export const ledName = (p: Pos): string => (p.lead === TRUMP ? 'trumps' : suitName(p.lead as Suit))
export const behind = (p: Pos): string =>
  p.foesAfter.length > 0 ? cap(who(p, p.foesAfter[0]!)) : ''
