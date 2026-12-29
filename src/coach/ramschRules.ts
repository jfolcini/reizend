/**
 * What good players say about a Ramsch, as rules that recognize a position. Aces and tens are ballast here, small cards are
 * worth keeping, and a trick is something to give away. Each rule was compared with the simulation; docs/coach.md has the
 * numbers, and the comments here say where the usual advice turned out to be wrong.
 */
import { JACKS_IN_A_RAMSCH } from '../content/said-alike.ts'
import {
  type Card,
  cap,
  isDud,
  isFull,
  isJack,
  isVoid,
  list,
  pointsOf,
  TRUMP,
} from '../engine/index.ts'
import type { Maxim } from './maxim.ts'
import {
  higherOut,
  isStopper,
  isWayOut,
  keepsLead,
  kin,
  losers,
  lowerOut,
  mineOf,
  type RamschPos,
  sameCard,
  takes,
  throwCost,
} from './ramschRead.ts'
import { allAre, kindOf, many, one, someAre, taker } from './ramschWords.ts'
import { cards, count, howOften, num, pts, seated, t, vary } from './words.ts'

type Rule = Maxim<RamschPos>

/** From this many cards on the deal is young: small cards are for later, and dangerous ones can still go cheaply. */
const YOUNG = 5

const lengthOf = (p: RamschPos, c: Card): number => mineOf(p, kindOf(c)).length

const leads = (p: RamschPos): boolean => p.turn === 0 && p.legal.length > 1
/** Has to follow and has a choice. */
const follows = (p: RamschPos): boolean =>
  p.lead !== null && p.legal.length > 1 && p.legal.every((c) => kindOf(c) === p.lead)
/** Cannot follow, so anything may go. */
const throws = (p: RamschPos): boolean =>
  p.lead !== null && p.legal.length > 1 && p.legal.some((c) => kindOf(c) !== p.lead)
/** Legal cards that leave the trick to somebody else, and those that go on top, both from low to high. */
const unders = (p: RamschPos): Card[] =>
  p.legal.filter((c) => takes(p, c) === 0).toSorted((a, b) => a - b)
const overs = (p: RamschPos): Card[] =>
  p.legal.filter((c) => takes(p, c) > 0).toSorted((a, b) => a - b)
const hasWayOut = (p: RamschPos): boolean => p.v.hand.some((c) => isWayOut(p, c))

/** Jacks that somebody could trump in with. Each of my own from the top pulls at most two of them. */
const looseJacks = (p: RamschPos): number =>
  Math.max(0, p.jacksOut.length - 2 * p.jacks.filter((c) => higherOut(p, c).length === 0).length)

/**
 * All ten tricks look possible: every one so far was mine, and at most two things can still go wrong, a card that may lose or
 * a jack against me. In the simulation it was right to go on in three cases out of four, with three in one out of two.
 */
const marchInSight = (p: RamschPos): boolean =>
  p.sweeper === p.me && losers(p).length + looseJacks(p) <= 2

/** The cards with the lowest cost, and those hardly worse. */
function cheapest(cs: readonly Card[], cost: (c: Card) => number, slack: number): Card[] {
  const least = Math.min(...cs.map(cost))
  return cs.filter((c) => cost(c) <= least + slack)
}

// ---------------------------------------------------------------------------------------------------------
// On lead

/**
 * "Get rid of the jacks early" is what people say. In the simulation the best other lead beat the best jack in seven positions
 * out of ten early on, and in nine out of ten once nobody else has a jack.
 */
const keepTheJack: Rule = {
  id: 'ramsch-keep-the-jack',
  rule: JACKS_IN_A_RAMSCH,
  level: 'ramsch',
  look(p) {
    if (!leads(p) || marchInSight(p) || p.jacks.length === 0 || p.jacks.length === p.legal.length)
      return null
    // In the middle of the deal, with several jacks still out, a jack is as good a lead as any other card.
    if (p.left < 8 && p.jacksOut.length > (p.left >= YOUNG ? 1 : 0)) return null
    return {
      pro: [],
      con: p.jacks,
      weight: 0.5,
      why: () => '',
      but(c) {
        if (p.jacksOut.length === 0)
          return `Nobody else has a jack any more. ${t(c)} takes the trick for certain, and both others throw their worst cards on it.`
        if (higherOut(p, c).length === 0)
          return `${t(c)} takes every trick it is led to, and whoever has no jack throws an ace or a ten on it. Keep it out of the lead.`
        // How often nobody has to go over it, counted over the ways the hidden cards can lie.
        const mine = keepsLead(p, c)
        const wait = 'Wait until a higher jack is on the table.'
        if (mine > 0.35)
          return `${t(c)} ${howOften(mine, 'wins', 'the trick')}, and whoever has no jack throws an ace or a ten on it. ${wait}`
        return mine > 0.1
          ? `Usually somebody has to go over ${t(c)}, and that way off lead you need at the end, not now. If nobody has to, the trick is yours, with an ace or a ten on it. ${wait}`
          : `Somebody nearly always has to go over ${t(c)} as long as higher jacks are out. That is a way off lead, and you need it at the end, not now.`
      },
    }
  },
}

/**
 * What a lead cost on average in the simulation, for cards with higher and lower ones still out. From three cards of a suit
 * on it is no better than other leads.
 */
const middleCost = (p: RamschPos, c: Card): number =>
  (isFull(c) ? 3 : isDud(c) ? 7 : 4.5) + (isFull(c) ? 8 : 2) * (lengthOf(p, c) - 1)

const fromTheMiddle: Rule = {
  id: 'ramsch-middle-card',
  rule: 'Lead a middle card from a short suit: some higher ones are out, and some lower ones.',
  level: 'ramsch',
  look(p) {
    if (!leads(p) || p.left < YOUNG) return null
    const middle = p.legal.filter(
      (c) => !isJack(c) && lowerOut(p, c).length > 0 && higherOut(p, c).length > 0,
    )
    if (middle.length === 0) return null
    const pro = cheapest(middle, (c) => middleCost(p, c), 1)
    if (middleCost(p, pro[0]!) > 7) return null
    return {
      pro,
      also: (c) => middle.includes(c) && lengthOf(p, c) <= 2,
      weight: 0.6,
      why(c) {
        const over = higherOut(p, c)
        const above = `${cards(over.slice(-2), 'or')} may have to take it`
        return lengthOf(p, c) === 1
          ? `${t(c)} is your only ${one(kindOf(c))}. ${cap(above)}, and from then on you can throw away what you like when ${many(kindOf(c))} are led.`
          : `${t(c)} is in the middle: ${above}, and your suit gets shorter. The small cards stay with you for later.`
      },
      head: (c) => (lengthOf(p, c) === 1 ? `your only ${one(kindOf(c))}` : 'a middle card'),
      think: (c) => [
        'I am on lead. The small cards I need later, the high ones keep me on lead.',
        `So something from the middle, best from a short suit: ${t(c)}.`,
      ],
    }
  },
}

const bareTop: Rule = {
  id: 'ramsch-bare-ace',
  rule: 'A bare ace takes a trick anyway. Lead it early, while the trick is cheap, and the suit is gone.',
  level: 'ramsch',
  look(p) {
    if (!leads(p) || p.left < YOUNG) return null
    const pro = p.legal.filter(
      (c) =>
        isFull(c) &&
        lengthOf(p, c) === 1 &&
        higherOut(p, c).length === 0 &&
        lowerOut(p, c).length >= 3,
    )
    if (pro.length === 0) return null
    return {
      pro,
      also: (c) => isFull(c) && lengthOf(p, c) === 1 && higherOut(p, c).length === 0,
      weight: 0.4,
      why: (c) =>
        `${t(c)} is your only ${one(kindOf(c))} and nothing out there is higher. Now both others probably still have small ${many(kindOf(c))} to give, so the trick stays cheap, and then the suit is gone.`,
      head: () => 'while it is cheap',
      think: (c) => [
        `${t(c)} takes a trick sooner or later. When is it cheapest?`,
        'As long as the others have to follow with small cards. Now.',
      ],
    }
  },
}

const wayOut: Rule = {
  id: 'ramsch-way-out',
  rule: 'Near the end, lead a card that somebody else has to take: your way out, *eine Karte, mit der ich vom Spiel komme*.',
  level: 'ramsch',
  saying: 'letzten-hunde',
  look(p) {
    if (!leads(p) || p.left > YOUNG) return null
    const pro = p.legal.filter((c) => higherOut(p, c).length > 0 && keepsLead(p, c) <= 0.35)
    if (pro.length === 0) return null
    return {
      pro,
      weight: p.left === YOUNG ? 0.45 : 0.85,
      why(c) {
        const l = kindOf(c)
        const [over, under] = [higherOut(p, c).length, lowerOut(p, c).length]
        return under === 0
          ? `${t(c)} gives the lead away: ${allAre(over, l)} higher. Let somebody else take the last tricks and the skat.`
          : `${t(c)} probably gives the lead away: ${num(over)} of the ${num(over + under)} ${many(l)} that are out are higher.`
      },
      head: () => 'your way out',
      think: (c) => [
        `${cap(count(p.left, 'trick'))} left, and I am on lead. Whoever stays there takes them all, and the skat as well.`,
        `Which card does somebody else have to take? ${t(c)}.`,
      ],
    }
  },
}

const tooEarly: Rule = {
  id: 'ramsch-small-card-too-early',
  rule: 'Do not lead your small cards early. They are your way out when only a few are left.',
  level: 'ramsch',
  look(p) {
    if (!leads(p) || p.left <= YOUNG) return null
    const con = p.legal.filter((c) => isDud(c) && isWayOut(p, c) && higherOut(p, c).length >= 2)
    if (con.length === 0 || con.length === p.legal.length) return null
    return {
      pro: [],
      con,
      weight: 0.5,
      why: () => '',
      but: (c) =>
        `${t(c)} is lower than every ${one(kindOf(c))} that is out. That card gets you off lead near the end, so do not spend it now.`,
    }
  },
}

/** Side cards that nobody can beat any more, although others still have the suit. */
const sureWinners = (p: RamschPos): Card[] => p.legal.filter((c) => !isJack(c) && isStopper(p, c))

/**
 * With three or more cards that win anyway and a single one to get out with, I cannot stay out of it any more. Then the tricks are cheapest
 * while both others still have small cards to follow with, and the winner with the fewest points goes first. With one such card getting off
 * lead is far better, with two it makes no difference.
 */
function cashable(p: RamschPos): Card[] {
  if (!leads(p) || p.left > 6 || p.v.hand.filter((c) => isWayOut(p, c)).length !== 1) return []
  const sure = sureWinners(p)
  if (sure.length < 3) return []
  const cheap = sure.filter(
    (c) =>
      kin(p, c).length >= 2 &&
      !kin(p, c).some(isFull) &&
      p.others.every((s) => !isVoid(p.k, s, kindOf(c))),
  )
  return cheapest(cheap, pointsOf, 0)
}

const cashWhileCheap: Rule = {
  id: 'ramsch-cash-while-cheap',
  rule: 'If three or more of your cards win anyway, take those tricks while the others still follow with small cards, and get out afterwards.',
  level: 'ramsch',
  look(p) {
    const pro = cashable(p)
    if (pro.length === 0 || marching(p)) return null
    const exit = p.v.hand.find((c) => isWayOut(p, c))!
    const sure = sureWinners(p)
    return {
      pro,
      also: (c) => sure.includes(c),
      weight: 0.9,
      why: (c) =>
        `${cards(sure)} win their tricks anyway. Take one with ${t(c)} now, while both others still have to follow with small ${many(kindOf(c))}, and keep ${t(exit)} to get out afterwards.`,
      head: () => 'while it is cheap',
      think: (c) => [
        `How many of my cards win anyway? ${cap(num(sure.length))}. I cannot stay out of that.`,
        `Then rather now, while the others still have small ${many(kindOf(c))}. ${t(exit)} gets me out afterwards.`,
      ],
    }
  },
}

const deadSuit: Rule = {
  id: 'ramsch-dead-suit',
  rule: 'Do not lead a suit that only you still have: you stay on lead, and the others throw their aces on it.',
  level: 'ramsch',
  look(p) {
    if (!leads(p) || marchInSight(p)) return null
    const con = p.legal.filter((c) => !isJack(c) && kin(p, c).length === 0)
    if (con.length === 0 || con.length === p.legal.length) return null
    return {
      pro: [],
      con,
      weight: 0.6,
      why: () => '',
      but: (c) =>
        `Nobody else has a ${one(kindOf(c))} left. Both others throw their worst cards on ${t(c)}, and unless somebody trumps in, you are on lead again.`,
    }
  },
}

const highLead: Rule = {
  id: 'ramsch-high-lead',
  rule: 'Do not lead the highest card of a suit as long as you have another choice.',
  level: 'ramsch',
  look(p) {
    if (!leads(p) || marchInSight(p)) return null
    const con = p.legal.filter(
      (c) =>
        !isJack(c) &&
        kin(p, c).length > 0 &&
        higherOut(p, c).length === 0 &&
        (lengthOf(p, c) > 1 || p.left < YOUNG) &&
        !(cashable(p).length > 0 && isStopper(p, c)),
    )
    if (con.length === 0 || con.length === p.legal.length) return null
    return {
      pro: [],
      con,
      weight: 0.5,
      why: () => '',
      but: (c) =>
        `No ${one(kindOf(c))} that is out beats ${t(c)}. Unless somebody trumps in, the trick is yours${pointsOf(c) ? `, with ${pointsOf(c)} points of your own in it` : ''}, and you are on lead again.`,
    }
  },
}

// ---------------------------------------------------------------------------------------------------------
// Following suit

const highestUnder: Rule = {
  id: 'ramsch-highest-under',
  rule: 'Stay under the trick with the highest card that fits.',
  level: 'ramsch',
  look(p) {
    if (!follows(p)) return null
    const under = unders(p)
    const best = under.at(-1)
    if (best === undefined) return null
    const rest = under.filter((c) => !sameCard(p, c, best)).toReversed()
    if (rest.length === 0) return null
    return {
      pro: [best],
      con: rest.filter((c) => isDud(c) || pointsOf(best) - pointsOf(c) >= 6),
      weight: 0.8,
      why: (c) => `${t(c)} stays just under ${t(p.top!)}. Keep ${cards(rest)} for later.`,
      but: (c) =>
        `${t(best)} stays under ${t(p.top!)} as well, and it is the one you want to be rid of. You will miss ${t(c)}.`,
      head: () => `just under ${t(p.top!)}`,
      think: (c) => [
        `${t(p.top!)} is on top. What fits under it? ${cap(cards([...under].toReversed()))}.`,
        `As high as it goes, so ${t(c)}. The small ones save me later.`,
      ],
    }
  },
}

/** Early on, few points on the table, and only my last small card of the suit would stay under. */
function cheapChance(p: RamschPos): boolean {
  const [under, over] = [unders(p), overs(p)]
  return (
    p.pot <= 4 &&
    p.left > YOUNG &&
    under.length === 1 &&
    over.length > 0 &&
    isWayOut(p, under[0]!) &&
    higherOut(p, under[0]!).length >= 2
  )
}

const stayUnder: Rule = {
  id: 'ramsch-stay-under',
  rule: 'If you can stay under a trick with points in it, stay under.',
  level: 'ramsch',
  look(p) {
    if (!follows(p)) return null
    const [under, over] = [unders(p), overs(p)]
    if (under.length === 0 || over.length === 0) return null
    if (cheapChance(p)) return null
    const fat = p.pot >= 5
    return {
      pro: under,
      con: over,
      weight: fat ? 0.7 : 0.6,
      why: (c) =>
        fat
          ? `${p.pot} points are on the table. ${t(c)} leaves them to ${taker(p)}.`
          : `${t(c)} stays under ${t(p.top!)}, and the trick is not yours.`,
      but: (c) =>
        p.after.length > 0
          ? `${t(c)} goes on top, and the trick is probably yours: ${pts(p.pot + pointsOf(c))} already. ${t(under.at(-1)!)} would have stayed under.`
          : `${t(c)} takes the trick, ${pts(p.pot + pointsOf(c))}. ${t(under.at(-1)!)} would have stayed under.`,
      head: () => 'stay under',
      think: () => [`Do I want this trick, with ${pts(p.pot)} in it? No.`],
    }
  },
}

const cheapTrick: Rule = {
  id: 'ramsch-cheap-trick',
  rule: 'Early on you may take a cheap trick with a high card instead of spending your last small one.',
  level: 'ramsch',
  look(p) {
    if (!follows(p) || !cheapChance(p)) return null
    const over = overs(p)
    const keep = unders(p)[0]!
    return {
      pro: [over.at(-1)!],
      also: (c) => over.includes(c),
      weight: 0.5,
      why: (c) =>
        `${p.pot ? `Only ${pts(p.pot)}` : 'No points'} on the table so far: take it with ${t(c)}, which would cost more later. ${t(keep)} stays with you as a way out.`,
      head: () => 'a cheap trick',
      think: (c) => [
        `I could go under with ${t(keep)}, but then ${t(c)} stays and catches something fat one day.`,
        `${cap(pts(p.pot))} on the table. Cheaper it will not get, so I take it with ${t(c)}.`,
      ],
    }
  },
}

/**
 * With the last card on the table the trick is mine for certain. "Then take it with the highest" is half true: it was right in
 * three cases out of four when the high card would win every later trick as well and the low one would not, and wrong in four
 * out of five otherwise.
 */
const takeHigh: Rule = {
  id: 'ramsch-take-it-high',
  rule: 'If you play last and have to take the trick, use the card that could never lose one later.',
  level: 'ramsch',
  look(p) {
    if (!follows(p) || p.after.length > 0 || unders(p).length > 0) return null
    const [low, best] = [overs(p)[0]!, overs(p).at(-1)!]
    if (higherOut(p, low).length === 0 || higherOut(p, best).length > 0) return null
    return {
      pro: [best],
      also: (c) => higherOut(p, c).length === 0,
      weight: 0.6,
      why: (c) =>
        `You cannot get under ${t(p.top!)}, so the trick is yours. Take it with ${t(c)}, which would win any other trick too. ${t(low)} can still go under something later.`,
      head: () => 'since it is yours anyway',
      think: (c) => [
        `Can I get under ${t(p.top!)}? No.`,
        `Then the trick takes the card along that would only win more of them: ${t(c)}. ${t(low)} may still lose one.`,
      ],
    }
  },
}

const takeCheap: Rule = {
  id: 'ramsch-take-it-cheap',
  rule: 'If the trick is yours anyway and your cards are equally good or bad later, pay with the cheapest.',
  level: 'ramsch',
  look(p) {
    if (!follows(p) || unders(p).length > 0) return null
    const [low, ...rest] = overs(p)
    const most = rest.at(-1)
    if (low === undefined || most === undefined || pointsOf(low) === pointsOf(most)) return null
    const [allWin, allMayLose] = [higherOut(p, low).length === 0, higherOut(p, most).length > 0]
    if (!allWin && (!allMayLose || p.after.length > 0)) return null
    const suit = many(kindOf(low))
    return {
      pro: [low],
      con: rest.filter((c) => pointsOf(c) - pointsOf(low) >= 6),
      weight: 0.6,
      why: (c) =>
        allWin
          ? `Nothing out there beats any of your ${suit}. So take the trick with the cheapest, ${t(c)}, and throw ${t(most)} away when you get the chance.`
          : `The trick is yours, whatever you play. ${t(most)} can still lose one later, so pay with ${t(c)} now.`,
      but: (c) =>
        `You had to take this trick, but not with ${t(c)}: ${t(low)} would have cost ${pointsOf(c) - pointsOf(low)} points less.`,
      head: () => 'the cheapest that wins',
      think: (c) => [
        allWin
          ? `Every ${one(kindOf(c))} I hold wins, now and later. Then I pay as little as possible: ${t(c)}.`
          : `I have to take it. ${t(most)} may still get away later. So ${t(c)}, the cheapest.`,
      ],
    }
  },
}

const lowInTheMiddle: Rule = {
  id: 'ramsch-low-in-the-middle',
  rule: 'If you have to go over in the middle, go over as little as you can. The last player may have to go higher.',
  level: 'ramsch',
  look(p) {
    if (!follows(p) || p.after.length === 0 || unders(p).length > 0) return null
    const low = overs(p)[0]!
    const over = higherOut(p, low)
    if (over.length !== 1) return null
    return {
      pro: [low],
      weight: 0.5,
      why: (c) =>
        `You have to go over ${t(p.top!)}. ${t(c)} does it with the least, and if ${seated(p.names, p.me, p.after[0]!)} has only ${t(over[0]!)}, the trick is theirs.`,
      head: () => 'as low as it goes',
      think: (c) => [
        `I cannot get under ${t(p.top!)}. Can somebody still take it from me? Only with ${t(over[0]!)}.`,
        `So the lowest one, ${t(c)}, and I hope.`,
      ],
    }
  },
}

// ---------------------------------------------------------------------------------------------------------
// Out of the suit: throwing off (abwerfen) and trumping in (einstechen)

/** Somebody else has every trick and only three are left: then other things count than getting rid of points. */
const marching = (p: RamschPos): boolean => p.sweeper !== null && p.sweeper !== p.me && p.left <= 3
const freeCards = (p: RamschPos): Card[] => unders(p).filter((c) => !isJack(c))

const throwFull: Rule = {
  id: 'ramsch-throw-full',
  rule: 'When you cannot follow, throw off an ace or a ten, first from the shortest suit.',
  level: 'ramsch',
  look(p) {
    if (!throws(p) || marching(p)) return null
    const free = freeCards(p)
    const fulls = free.filter(isFull)
    if (fulls.length === 0) return null
    const pro = cheapest(fulls, (c) => throwCost(p, c), 1)
    const bare = free.filter((c) => !isFull(c) && !isDud(c) && lengthOf(p, c) === 1)
    // Whether the trick is certain to go to the player who has the most points already.
    const toTheLeader = p.after.length === 0 && p.topSeat !== null && p.ahead.includes(p.topSeat)
    return {
      pro,
      con: free.filter(isDud),
      also: (c) => isFull(c) && lengthOf(p, c) <= lengthOf(p, pro[0]!),
      // From a long suit it is less urgent, and a bare king or queen may go first.
      weight: lengthOf(p, pro[0]!) <= 2 ? 0.85 : bare.length > 0 ? 0.4 : 0.6,
      saying: toTheLeader ? 'wer-hat-dem' : undefined,
      why(c) {
        const s = many(kindOf(c))
        const who = `${taker(p)}${toTheLeader ? ', who has the most already' : ''}`
        if (p.left <= 2)
          return `${t(c)} brings ${who} ${pointsOf(c)} points. The card you keep goes into the last trick, and that may be yours.`
        return lengthOf(p, c) === 1
          ? `Throw ${t(c)} off: ${pointsOf(c)} points for ${who}, and you are out of ${s}${
              // Jacks have to go over when they are all that is left.
              p.v.hand.some((x) => x !== c && !isJack(x))
                ? ', so you can throw again when they are led'
                : ''
            }.`
          : vary(p, 'throw', [
              `You cannot follow, so ${t(c)} can go: ${pointsOf(c)} points for ${who}. If you keep it, they may end up in one of your own tricks.`,
              `This is the moment to be rid of ${t(c)}. Its ${pointsOf(c)} points go to ${who}.`,
            ])
      },
      but: (c, instead) =>
        `${t(c)} was no burden. ${instead === undefined ? cards(pro, 'or') : t(instead)} was the card to be rid of here.`,
      head: () => 'throw it off',
      think: (c) => [
        `No ${many(p.lead!)} in my hand, so I may throw what I like.`,
        `What would hurt me most later? ${t(c)}. Off it goes, onto a trick that is not mine.`,
      ],
    }
  },
}

const throwLast: Rule = {
  id: 'ramsch-throw-the-last',
  rule: 'A bare king or queen is a good card to throw: the suit is gone, and you can throw again next time.',
  level: 'ramsch',
  look(p) {
    if (!throws(p) || marching(p)) return null
    const free = freeCards(p)
    if (free.some((c) => isFull(c) && lengthOf(p, c) <= 2)) return null
    const pro = free.filter((c) => !isFull(c) && !isDud(c) && lengthOf(p, c) === 1)
    if (pro.length === 0) return null
    return {
      pro,
      weight: 0.55,
      why: (c) =>
        `${t(c)} is your only ${one(kindOf(c))}. Without it you can throw off something bigger the next time ${many(kindOf(c))} are led.`,
      head: (c) => `your only ${one(kindOf(c))}`,
      think: (c) => [
        `No ${many(p.lead!)} in my hand, so I may throw what I like.`,
        `${t(c)} stands alone. If it goes, I am out of ${many(kindOf(c))} and may throw again.`,
      ],
    }
  },
}

const throwPicture: Rule = {
  id: 'ramsch-throw-picture',
  rule: 'With no ace or ten to throw off, throw a king or queen, not a small card.',
  level: 'ramsch',
  look(p) {
    if (!throws(p) || marching(p)) return null
    const free = freeCards(p)
    if (free.some(isFull)) return null
    const pictures = free.filter((c) => !isDud(c))
    if (pictures.length === 0 || pictures.length === free.length) return null
    const pro = cheapest(pictures, (c) => throwCost(p, c), 1)
    return {
      pro,
      con: free.filter((c) => isDud(c) && isWayOut(p, c)),
      also: (c) => pictures.includes(c),
      weight: 0.5,
      why: (c) => {
        const low = lowerOut(p, c).length
        return low
          ? `No ace and no ten in your hand, so ${t(c)} goes. ${cap(someAre(low, kindOf(c)))} still out below it, and it could catch a trick later.`
          : `No ace and no ten in your hand, so ${t(c)} goes. It carries more points than the rest.`
      },
      but: (c, instead) =>
        `${t(c)} is a card you can go under with. ${instead === undefined ? cards(pro, 'or') : t(instead)} was the one to throw.`,
      head: () => 'throw it off',
      think: (c) => [
        `No ${many(p.lead!)} in my hand, so I may throw what I like.`,
        `No ace, no ten. Then the picture that is hardest to lose: ${t(c)}.`,
      ],
    }
  },
}

const noJackIn: Rule = {
  id: 'ramsch-no-jack-in',
  rule: 'Do not trump in (*einstechen*) in a Ramsch without a reason: the jack only makes the trick yours.',
  level: 'ramsch',
  look(p) {
    if (!throws(p) || p.lead === TRUMP || marchInSight(p)) return null
    // With a way out afterwards, a jack on a cheap trick is often right. That is the rule below.
    const con = overs(p).filter((c) => !hasWayOut(p) || p.pot >= 10 || higherOut(p, c).length > 0)
    if (con.length === 0 || con.length === p.legal.length) return null
    return {
      pro: [],
      con,
      weight: 0.55,
      why: () => '',
      but: (c) =>
        `${t(c)} trumps in, and the trick is ${p.after.length > 0 && higherOut(p, c).length > 0 ? 'probably yours' : 'yours'}, ${pts(p.pot + pointsOf(c))}${p.after.length > 0 ? ' and whatever comes on top' : ''}.${hasWayOut(p) ? '' : ' And you have no small card to get off lead with.'}`,
    }
  },
}

/**
 * Trumping in on purpose, with the highest jack, on a trick with little in it. What decides is the small card for afterwards: with one the
 * jack was better than the best other card by 12 to 18 points if there was no ace or ten to throw (64 positions), and by 8 on an empty trick
 * if there was (61). Without one it was worse by 27 and by 10. With a higher jack still out it was wrong in six cases out of seven.
 */
const jackOnCheap: Rule = {
  id: 'ramsch-jack-on-a-cheap-trick',
  rule: JACKS_IN_A_RAMSCH,
  level: 'ramsch',
  look(p) {
    if (!throws(p) || p.lead === TRUMP || p.pot > 4 || !hasWayOut(p)) return null
    const pro = overs(p).filter((c) => higherOut(p, c).length === 0)
    if (pro.length === 0) return null
    const exit = p.v.hand.find((c) => isWayOut(p, c))!
    return {
      pro,
      // With an ace or a ten in hand and points on the table, throwing that is as good.
      weight: p.pot && p.legal.some(isFull) ? 0.35 : 0.7,
      why: (c) =>
        `${t(c)} takes a trick one day, and this one ${p.pot ? `has only ${pts(p.pot)} in it` : 'is empty'}. Afterwards ${t(exit)} gets you off lead again.`,
      head: () => (p.pot ? 'on a cheap trick' : 'on an empty trick'),
      think: (c) => [
        `${t(c)} will take a trick, now or later. How expensive is this one? ${cap(pts(p.pot))} so far.`,
        `Then rather now. With ${t(exit)} I get rid of the lead.`,
      ],
    }
  },
}

// ---------------------------------------------------------------------------------------------------------
// One player takes everything

const goForTheMarch: Rule = {
  id: 'ramsch-go-for-the-march',
  rule: 'If every trick so far is yours and nearly every card left wins, go for all ten: the *Durchmarsch*.',
  level: 'ramsch',
  look(p) {
    if (!marchInSight(p) || p.legal.length < 2) return null
    const gaps = losers(p)
    const pro =
      p.turn === 0
        ? p.legal.filter((c) => higherOut(p, c).length === 0 && !gaps.includes(c))
        : overs(p)
    if (pro.length === 0 || pro.length === p.legal.length) return null
    const had = p.v.tricks.length
    const loose = looseJacks(p) > 0
    const risks = (whose: string): string =>
      gaps.length > 0 || loose
        ? `Only ${list([...(gaps.length > 0 ? [`${count(gaps.length, 'card')} in ${whose} hand may still lose one`] : []), ...(loose ? [`${someAre(p.jacksOut.length, TRUMP)} still out against ${whose === 'my' ? 'me' : 'you'}`] : [])])}.`
        : `Nothing in ${whose} hand looks like losing one.`
    return {
      pro,
      con: p.legal.filter((c) => !pro.includes(c)),
      weight: 0.85,
      why: (c) =>
        `${had === 1 ? 'The first trick was yours' : had === 2 ? 'Both tricks so far are yours' : `All ${num(had)} tricks so far are yours`}. ${risks('your')} ${t(c)}, and on to all ten: a *Durchmarsch* brings 120.`,
      but: (c) =>
        `${t(c)} lets the others in. So far every trick was yours, and all ten would bring you 120.`,
      head: () => 'all ten',
      think: () => [
        `Every trick so far was mine, ${pts(p.points[p.me])}. Either I pay for this deal, or I take the rest as well.`,
        `Can I? ${risks('my')} Then all ten.`,
      ],
    }
  },
}

const stopTheMarch: Rule = {
  id: 'ramsch-stop-the-march',
  rule: 'If one player has had every trick, somebody has to take one of the last three, even an expensive one.',
  level: 'ramsch',
  saying: 'einer-muss',
  look(p) {
    if (p.sweeper === null || p.sweeper === p.me || p.left > 3 || !p.lead || p.legal.length < 2)
      return null
    const [free, over] = [unders(p), overs(p)]
    if (free.length === 0 || over.length === 0) return null
    return {
      pro: over,
      weight: 0.6,
      why: (c) =>
        `${cap(seated(p.names, p.me, p.sweeper!))} has had every trick, and all ten bring 120. ${t(c)} can stop that now.`,
      head: () => 'stop the march',
      think: (c) => [
        `${cap(count(p.left, 'trick'))} left, and ${seated(p.names, p.me, p.sweeper!, 'my')} has had all the others. One of us has to take one.`,
        `I can: ${t(c)}.`,
      ],
    }
  },
}

const keepStopper: Rule = {
  id: 'ramsch-keep-a-stopper',
  rule: 'If one player has had every trick, keep a card that can take one of the last three.',
  level: 'ramsch',
  look(p) {
    if (p.sweeper === null || p.sweeper === p.me || p.left > 3 || !throws(p)) return null
    const free = unders(p)
    const stoppers = free.filter((c) => isStopper(p, c))
    const rest = free.filter((c) => !isStopper(p, c))
    if (stoppers.length === 0 || rest.length === 0) return null
    return {
      pro: rest,
      con: stoppers.length === 1 ? stoppers : [],
      weight: 0.9,
      why: (c) =>
        `${cap(seated(p.names, p.me, p.sweeper!))} has had every trick, and all ten bring 120. ${cards(stoppers)} can still take one, so ${t(c)} goes.`,
      but: (c) =>
        `${cap(seated(p.names, p.me, p.sweeper!))} has had every trick. ${t(c)} was your only card that could still take one.`,
      head: () => 'and keep a stopper',
      think: (c) => [
        `${cap(seated(p.names, p.me, p.sweeper!, 'my'))} has had every trick. Which card of mine can take one? ${cards(stoppers)}.`,
        `So I throw ${t(c)} and wait.`,
      ],
    }
  },
}

export const RAMSCH_MAXIMS: readonly Rule[] = [
  keepTheJack,
  fromTheMiddle,
  bareTop,
  wayOut,
  cashWhileCheap,
  tooEarly,
  deadSuit,
  highLead,
  highestUnder,
  stayUnder,
  cheapTrick,
  takeHigh,
  takeCheap,
  lowInTheMiddle,
  throwFull,
  throwLast,
  throwPicture,
  noJackIn,
  jackOnCheap,
  goForTheMarch,
  stopTheMarch,
  keepStopper,
]
