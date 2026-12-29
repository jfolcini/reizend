/** Null: everything upside down. Section 8 of docs/knowledge.md. */
import {
  type Card,
  cap,
  isVoid,
  leadOf,
  list,
  NULL,
  nullRank,
  type Seat,
  type Suit,
  suitOf,
} from '../engine/index.ts'
import type { Maxim } from './maxim.ts'
import {
  after,
  canTake,
  chance,
  classMask,
  isNull,
  mayHold,
  type Pos,
  type SuitView,
  sameCard,
  sideSuits,
} from './read.ts'
import { cards, num, suitName, suitOne, t, vary } from './words.ts'

const held = (p: Pos): SuitView[] => sideSuits(p).filter((s) => s.mine.length > 0)
const line = (p: Pos, c: Card): SuitView => p.suits[suitOf(c)]
const lowest = (s: SuitView): Card => s.mine.at(-1)!
/** Unseen cards of the suit below this one. */
export const lowerOut = (p: Pos, c: Card): Card[] =>
  line(p, c).out.filter((x) => nullRank(x) < nullRank(c))
export const upperOut = (p: Pos, c: Card): Card[] =>
  line(p, c).out.filter((x) => nullRank(x) > nullRank(c))

/**
 * Cards of a suit that can be caught: the i-th lowest is safe only if at most i lower cards are missing
 * (none for the lowest, one for the second …). A suit without such cards is watertight.
 */
export function holes(p: Pos, s: SuitView): Card[] {
  return [...s.mine].toReversed().filter((c, i) => lowerOut(p, c).length > i)
}

/** Up to the ten (7 8 9 10) a card is hard to duck. */
const LOW = 3

const solo = (p: Pos): boolean => isNull(p) && p.solo && p.legal.length > 1
const against = (p: Pos): boolean => isNull(p) && !p.solo && p.legal.length > 1
const foes = (p: Pos): Seat[] => ([0, 1, 2] as Seat[]).filter((s) => s !== p.me)

const loneEight: Maxim = {
  id: 'null-lone-eight',
  rule: 'In Null, lead a lone eight to the very first trick.',
  level: 'grand',
  saying: 'acht-alleine',
  look(p) {
    if (!solo(p) || p.turn !== 0) return null
    const pro = held(p)
      .filter(
        (s) =>
          s.mine.length === 1 && nullRank(s.mine[0]!) === 1 && lowerOut(p, s.mine[0]!).length === 1,
      )
      .map((s) => s.mine[0]!)
    if (pro.length === 0 || pro.length === p.legal.length) return null
    return {
      pro,
      weight: p.v.tricks.length === 0 ? 0.95 : 0.7,
      why: (c) =>
        `${t(c)} on its own is the hole in your Null. Lead it now: it wins only if one of them has ${t(c - 1)} and the other no ${suitOne(suitOf(c))} at all.`,
      head: () => 'get rid of the hole',
      think: (c) => [
        `Where can they catch me? ${t(c)}, alone, with ${t(c - 1)} still out.`,
        'I am on lead. Now somebody almost certainly has to go over it. Later that is no longer so.',
      ],
    }
  },
}

const safeLead: Maxim = {
  id: 'null-lead-low',
  rule: 'In Null, lead a card that somebody has to beat.',
  level: 'grand',
  look(p) {
    if (!solo(p) || p.turn !== 0) return null
    const pro = held(p)
      .filter((s) => s.out.length > 0 && foes(p).some((f) => mayHold(p, f, s.suit)))
      .map(lowest)
      .filter((c) => lowerOut(p, c).length === 0)
    const con = held(p)
      .flatMap((s) => s.mine)
      .filter((c) => upperOut(p, c).length === 0)
    if ((pro.length === 0 && con.length === 0) || pro.length === p.legal.length) return null
    return {
      pro,
      con,
      weight: 0.65,
      why: (c) =>
        vary(p, 'nl', [
          `${t(c)} is the lowest ${suitOne(suitOf(c))} left. Whoever holds one has to go over it.`,
          `Nothing in ${suitName(suitOf(c))} is lower than ${t(c)}, so it cannot stay on top.`,
        ]),
      but: (c) => `Nobody can go over ${t(c)} any more. Leading it means taking the trick.`,
      head: () => 'somebody has to beat it',
      think: (c) => [
        `I need a card that cannot win. ${t(c)}: every ${suitOne(suitOf(c))} out there is higher.`,
      ],
    }
  },
}

const clearHole: Maxim = {
  id: 'null-clear-the-hole',
  rule: 'In Null, get rid of a weak short suit while everybody still has cards in it.',
  level: 'grand',
  look(p) {
    if (!solo(p) || p.turn !== 0 || p.v.tricks.length > 2) return null
    const pro = held(p)
      .filter((s) => s.mine.length <= 2 && s.out.length >= 4 && holes(p, s).length > 0)
      .map(lowest)
      .filter(
        (c) =>
          lowerOut(p, c).length > 0 && lowerOut(p, c).length <= 2 && upperOut(p, c).length >= 3,
      )
    if (pro.length === 0 || pro.length === p.legal.length) return null
    return {
      pro,
      weight: 0.5,
      why: (c) =>
        `${cap(suitName(suitOf(c)))} is your weak suit. Lead ${t(c)} now, while ${num(line(p, c).out.length)} ${suitName(suitOf(c))} are out and somebody probably has to go over it.`,
      head: () => 'clear the weak suit early',
      think: (c) => [
        `Which suit can they catch me in? ${cap(suitName(suitOf(c)))}. The longer I wait, the worse it gets.`,
      ],
    }
  },
}

const duck: Maxim = {
  id: 'null-duck-high',
  rule: 'In Null, duck with the highest card that still stays under.',
  level: 'grand',
  look(p) {
    if (!solo(p) || p.turn === 0 || !p.mustFollow || p.top === null) return null
    const under = p.legal
      .filter((c) => nullRank(c) < nullRank(p.top!))
      .toSorted((a, b) => nullRank(b) - nullRank(a))
    if (
      (under.length === 0 || under.length === p.legal.length) &&
      (under.length === 0 || under.length < 2)
    )
      return null
    const best = under.reduce((a, b) => (nullRank(b) > nullRank(a) ? b : a))
    const over = p.legal.filter((c) => !under.includes(c))
    return {
      pro: [best],
      con: p.last ? over : [...over, ...under.filter((c) => c !== best)],
      weight: 0.85,
      why: () =>
        under.length > 1
          ? `${t(p.top!)} is on the table. Go under it with your highest card that fits, ${t(best)}, and keep ${cards(under.filter((c) => c !== best))} for later.`
          : `${t(best)} is your only card that stays under ${t(p.top!)}.`,
      but: (c) =>
        under.includes(c)
          ? `${t(c)} ducks too, but you will miss it later. ${t(best)} would have been free to go.`
          : `${t(c)} goes over ${t(p.top!)}. ${t(best)} would have stayed under it.`,
      head: () => `just under ${t(p.top!)}`,
      think: () =>
        under.length > 1
          ? [
              `${t(p.top!)} is on top. What fits under it? ${cards(under)}.`,
              'The highest of them goes. The low ones keep me alive later.',
            ]
          : [`${t(p.top!)} is on top. What fits under it? Only ${t(best)}.`],
    }
  },
}

const throwDanger: Maxim = {
  id: 'null-throw-danger',
  rule: 'In Null, use every free discard to throw your most dangerous card.',
  level: 'grand',
  look(p) {
    if (!solo(p) || p.turn === 0 || p.mustFollow) return null
    const weak = held(p).filter((s) => holes(p, s).length > 0)
    // Without a hole the high cards still go first: the low ones are what keeps the declarer alive.
    const from = weak.length > 0 ? weak : held(p).filter((s) => s.mine.length > 1)
    if (from.length === 0) return null
    const pro = from.map((s) => s.mine[0]!)
    const con = p.legal.filter(
      (c) => !pro.includes(c) && lowerOut(p, c).length === 0 && line(p, c).out.length > 0,
    )
    if (pro.length === 0 || pro.length === p.legal.length) return null
    return {
      pro,
      con,
      weight: weak.length > 0 ? 0.8 : 0.6,
      why: (c) => {
        const s = line(p, c)
        if (weak.length === 0)
          return `A free discard: throw a high card like ${t(c)}. Your low ones are the ones that keep you alive.`
        return s.mine.length === 1
          ? `You cannot follow, so throw a card away: ${t(c)}, and ${suitName(s.suit)} can never hurt you again.`
          : `A free discard. They can catch you in ${suitName(s.suit)}, so ${t(c)} goes first.`
      },
      but: (c) =>
        `${t(c)} is one of the low cards you duck with. A free discard is the chance to get rid of ${cards(pro.slice(0, 2), 'or')}.`,
      head: () => (weak.length > 0 ? 'the dangerous one goes' : 'the high ones go first'),
      think: () => [
        weak.length > 0
          ? `I cannot follow, so I may throw what I like. Where can they catch me? In ${list(weak.map((s) => suitName(s.suit)))}.`
          : 'I cannot follow, so I may throw what I like. No suit of mine has a hole. Then the high cards go, and the low ones stay.',
      ],
    }
  },
}

const hope: Maxim = {
  id: 'null-smallest-over',
  rule: 'In Null, if you have to go over, go over as little as possible.',
  level: 'grand',
  look(p) {
    if (!solo(p) || p.turn !== 1 || !p.mustFollow || p.top === null) return null
    if (p.legal.some((c) => nullRank(c) < nullRank(p.top!))) return null
    const low = p.legal.reduce((a, b) => (nullRank(b) < nullRank(a) ? b : a))
    if (!canTake(p, p.foesAfter[0]!, p.lead!, low)) return null
    return {
      pro: [low],
      weight: 0.8,
      why: () =>
        `You have to go over ${t(p.top!)}. ${t(low)} is the least, and somebody behind you may still have to beat it.`,
      but: (c) => `If you have to go over, then with ${t(low)}. ${t(c)} is harder to beat.`,
      head: () => 'as low as possible',
      think: () => [
        `I cannot duck ${t(p.top!)}. The only hope is that the last player must go higher.`,
      ],
    }
  },
}

// ---------------------------------------------------------------------------------------------------------
// Defending

/** Rough chance that my partner, still to play, does not have to rescue the declarer. */
const partnerStaysUnder = (p: Pos, top: Card): number => {
  const suit = suitOf(top)
  let below = 0
  for (let c = suit * 8; c < suit * 8 + 8; c++) if (nullRank(c) < nullRank(top)) below |= 1 << c
  const all = classMask(p, suit)
  return chance(p, (w) => (w[p.partner!] & all) === 0 || (w[p.partner!] & below) !== 0)
}

const caught: Maxim = {
  id: 'null-caught',
  rule: 'When the declarer’s card is on top of a Null, stay under it.',
  level: 'grand',
  look(p) {
    if (!against(p) || p.turn === 0 || p.topSeat !== p.decl) return null
    const pro = p.legal.filter((c) => !after(p, c).mine)
    const con = p.legal.filter((c) => after(p, c).mine)
    if (pro.length === 0 || con.length === 0) return null
    const luck = p.last ? 1 : partnerStaysUnder(p, p.top!)
    if (luck < 0.3) return null
    return {
      pro,
      con,
      weight: p.last ? 1 : 0.4 + luck / 2,
      why: () =>
        p.last
          ? `The declarer’s ${t(p.top!)} is the highest card. Stay under it, and the Null is lost.`
          : `The declarer’s ${t(p.top!)} is on top. Stay under it, and if your partner can too, the Null is lost.`,
      but: (c) =>
        `The declarer was on top with ${t(p.top!)}, and ${t(c)} went over it. ${p.last ? 'Staying under would have won the game.' : 'Staying under gives your partner the chance to do the same.'}`,
      head: () => 'stay under',
      think: () => [
        `Who is on top? The declarer, with ${t(p.top!)}. I only have to stay under it${p.last ? '' : ', and my partner too'}.`,
      ],
    }
  },
}

const keepItLow: Maxim = {
  id: 'null-keep-it-low',
  rule: 'Against Null, keep the trick low while the declarer still has to play.',
  level: 'grand',
  look(p) {
    if (!against(p) || p.turn !== 1 || p.foesAfter.length === 0 || !p.mustFollow || p.top === null)
      return null
    const under = p.legal.filter((c) => nullRank(c) < nullRank(p.top!))
    const low = p.legal.reduce((a, b) => (nullRank(b) < nullRank(a) ? b : a))
    const pro = under.length > 0 ? under : [low]
    if (pro.length === p.legal.length) return null
    return {
      pro,
      con: p.legal.filter((c) => !pro.includes(c)),
      weight: 0.75,
      why: (c) =>
        under.length > 0
          ? `The declarer plays after you. Stay under ${t(p.top!)} with ${t(c)}, and there is little room to duck.`
          : `The declarer plays after you, so go over as little as possible: ${t(c)}.`,
      but: (c) =>
        `${t(c)} lifts the trick, and the declarer ducks in comfort. ${t(pro[0]!)} would have kept it low.`,
      head: () => 'keep it low',
      think: () => [
        `The declarer plays last and has to get under ${t(p.top!)}. The lower it stays, the harder that is.`,
      ],
    }
  },
}

const dumpHigh: Maxim = {
  id: 'null-dump-high',
  rule: 'Against Null, once the declarer is safe in a trick, get rid of your high cards.',
  level: 'grand',
  look(p) {
    if (!against(p) || p.turn === 0 || p.foesAfter.length > 0 || !p.mustFollow || p.top === null)
      return null
    // A declarer who has none of this suit cannot be caught in it, not now and not later.
    if (isVoid(p.k, p.decl, p.lead!)) return null
    const forced = p.topSeat === p.decl
    // The declarer is on top and I cannot stay under, or probably my partner cannot.
    if (
      forced &&
      !p.legal.every((c) => after(p, c).mine) &&
      (p.last || partnerStaysUnder(p, p.top) >= 0.3)
    )
      return null
    const high = p.legal.reduce((a, b) => (nullRank(b) > nullRank(a) ? b : a))
    const low = p.legal.reduce((a, b) => (nullRank(b) < nullRank(a) ? b : a))
    // Only a low card is a weapon. Of ace and king the ace goes first, but nothing depends on it.
    const armed = nullRank(low) <= LOW
    const rest = cards(
      p.legal.filter((c) => c !== high).toSorted((a, b) => nullRank(b) - nullRank(a)),
    )
    return {
      pro: [high],
      con: armed ? [low] : [],
      also: (c) => c !== low && nullRank(c) > LOW,
      weight: armed ? 0.6 : 0.4,
      why: () =>
        forced
          ? `${t(p.top!)} will not catch the declarer. Play ${t(high)} and keep ${rest}${armed ? ' for the attack' : ''}.`
          : `The declarer has already ducked. Let ${t(high)} go and keep ${rest}${armed ? ': low cards are your weapons' : ''}.`,
      but: (c) =>
        `The declarer was safe in this trick. ${t(c)} was a weapon for later, ${t(high)} was not.`,
      head: () => 'the high one can go',
      think: () => [
        `${forced ? 'Can we catch the declarer in this trick? No.' : 'The declarer is under already.'} So what do I want to keep? The low cards.`,
      ],
    }
  },
}

/** Open Null: I can see that a certain lead cannot be ducked. */
const openHole: Maxim = {
  id: 'null-open-hole',
  rule: 'Against an open Null, lead under the lowest card the declarer shows in a suit.',
  level: 'grand',
  saying: 'hosen-runter',
  look(p) {
    if (!against(p) || p.turn !== 0 || !p.v.open) return null
    const lowestOf = (s: Suit): Card | undefined =>
      p.v.open!.filter((c) => suitOf(c) === s).toSorted((a, b) => nullRank(a) - nullRank(b))[0]
    const pro = p.legal.filter((c) => {
      const d = lowestOf(suitOf(c))
      return d !== undefined && nullRank(d) > nullRank(c) && partnerStaysUnder(p, d) >= 0.25
    })
    if (pro.length === 0 || pro.length === p.legal.length) return null
    return {
      pro,
      also: (c) => nullRank(lowestOf(suitOf(c)) ?? c) > nullRank(c),
      weight: 0.85,
      why: (c) =>
        `The declarer’s lowest ${suitOne(suitOf(c))} is ${t(lowestOf(suitOf(c))!)}, so ${t(c)} cannot be ducked. The declarer is caught unless your partner has to go even higher.`,
      but: () =>
        `${cards(pro.slice(0, 2), 'or')} could not have been ducked: look at the declarer’s cards.`,
      head: () => 'the declarer cannot duck it',
      think: (c) => [
        `The cards are on the table. Where is there nothing low? In ${suitName(suitOf(c))} it starts with ${t(lowestOf(suitOf(c))!)}.`,
        `${t(c)} is lower, so the declarer has to go over it.`,
      ],
    }
  },
}

const partnerVoid: Maxim = {
  id: 'null-partner-is-out',
  rule: 'Against Null, lead the suit your partner is out of: there nobody can rescue the declarer.',
  level: 'grand',
  look(p) {
    if (!against(p) || p.turn !== 0 || p.partner === null) return null
    const pro = p.legal.filter(
      (c) =>
        isVoid(p.k, p.partner!, suitOf(c)) &&
        !isVoid(p.k, p.decl, suitOf(c)) &&
        line(p, c).out.length > 0,
    )
    if (pro.length === 0 || pro.length === p.legal.length) return null
    return {
      pro,
      weight: 0.7,
      why: (c) =>
        `Your partner has no ${suitName(suitOf(c))} left. Lead one: your partner throws a bad card away and cannot save the declarer by going higher.`,
      but: () =>
        `Your partner is out of ${suitName(suitOf(pro[0]!))}. That is where the declarer gets no help.`,
      head: () => 'your partner is out of the suit',
      think: (c) => [
        `Who is out of what? My partner has no ${suitName(suitOf(c))}. So in that suit it is me against the declarer alone.`,
      ],
    }
  },
}

const singleton: Maxim = {
  id: 'null-singleton',
  rule: 'Against Null, lead a singleton at once, unless it is the seven.',
  level: 'grand',
  look(p) {
    if (!against(p) || p.turn !== 0) return null
    const pro = held(p)
      .filter((s) => s.mine.length === 1 && s.out.length >= 3 && !isVoid(p.k, p.decl, s.suit))
      .map((s) => s.mine[0]!)
      // The seven gets under everything. It waits until the partner has run out of the suit.
      .filter((c) => nullRank(c) > 0)
    if (pro.length === 0 || pro.length === p.legal.length) return null
    return {
      pro,
      weight: p.v.tricks.length <= 1 ? 0.75 : 0.5,
      why: (c) =>
        `${t(c)} is your only ${suitOne(suitOf(c))}. Lead it now, and when ${suitName(suitOf(c))} come back you can throw your bad cards away.`,
      head: () => 'the singleton',
      think: (c) => [
        `Which suit am I out of first? ${cap(suitName(suitOf(c)))}. Then my partner can keep attacking it with low cards.`,
      ],
    }
  },
}

const attackShort: Maxim = {
  id: 'null-attack-low',
  rule: 'Against Null, lead the smallest card of your shortest suit, unless you hold its seven.',
  level: 'grand',
  look(p) {
    if (!against(p) || p.turn !== 0) return null
    const open = held(p).filter(
      (s) =>
        upperOut(p, lowest(s)).length >= 2 &&
        !isVoid(p.k, p.decl, s.suit) &&
        nullRank(lowest(s)) !== 0 &&
        nullRank(lowest(s)) <= LOW,
    )
    // A high card although I hold a low one of the same suit. Cards that do the same job are no mistake.
    const con = held(p)
      .filter((s) => nullRank(lowest(s)) <= LOW && !isVoid(p.k, p.decl, s.suit))
      .flatMap((s) =>
        s.mine.filter((c) => nullRank(c) - nullRank(lowest(s)) >= 2 && !sameCard(p, c, lowest(s))),
      )
    if (open.length === 0) return null
    const min = Math.min(...open.map((s) => s.mine.length))
    const pro = open.filter((s) => s.mine.length === min).map(lowest)
    if (pro.length === p.legal.length) return null
    const short = min <= 2
    return {
      pro,
      con,
      also: (c) => {
        const s = line(p, c)
        return (
          lowest(s) === c &&
          s.mine.length <= Math.max(2, min) &&
          nullRank(c) > 0 &&
          nullRank(c) <= LOW
        )
      },
      weight: 0.45,
      why: (c) =>
        short
          ? vary(p, 'na', [
              `Look for the hole with a low card: ${t(c)}, from a short suit without the seven.`,
              `The lower you lead, the harder it is to duck. ${t(c)} is low and comes from a short suit.`,
            ])
          : `Look for the hole with a low card: ${t(c)}. You do not hold the seven there.`,
      but: (c, instead = lowest(line(p, c))) => {
        const easy = `${t(c)} is easy to duck.`
        // If the better card is no low one, there is another reason for it, and this sentence would argue against it.
        if (nullRank(instead) > 2) return easy
        return `${easy} The declarer worries about low cards${suitOf(instead) === suitOf(c) ? `, like ${t(instead)}` : ''}.`
      },
      head: () => (short ? 'low, from the short suit' : 'low, where you do not hold the seven'),
      think: (c) => [
        short
          ? `Where is the hole? I cannot know, so I attack where I am short: ${cards(line(p, c).mine)}.`
          : `Where is the hole? I cannot know, so I try the lowest card I can spare: ${t(c)}.`,
      ],
    }
  },
}

const bringBack: Maxim = {
  id: 'null-return',
  rule: 'Against Null, return the suit your partner attacked.',
  level: 'grand',
  look(p) {
    if (!against(p) || p.turn !== 0) return null
    const led = new Set<Suit>()
    for (const tr of p.v.tricks)
      if (tr.leader === p.partner) led.add(leadOf(tr.cards[0]!, NULL) as Suit)
    const pro = held(p)
      .filter((s) => led.has(s.suit) && !isVoid(p.k, p.decl, s.suit) && s.out.length > 0)
      .map(lowest)
    if (pro.length === 0 || pro.length === p.legal.length) return null
    return {
      pro,
      weight: 0.6,
      why: (c) =>
        `Your partner attacked ${suitName(suitOf(c))}. Keep at it with your lowest, ${t(c)}.`,
      head: () => 'your partner’s suit again',
      think: (c) => [
        `My partner went for ${suitName(suitOf(c))}. One suit at a time breaks a Null.`,
      ],
    }
  },
}

/** Which cards of mine may go when I cannot follow, and why. */
function idleCards(p: Pos): { kind: 'attack' | 'idle' | 'high'; pro: Card[] } | null {
  if (!against(p) || p.turn === 0 || p.mustFollow || p.topSeat === p.decl) return null
  const attacked = new Set<Suit>()
  for (const tr of p.v.tricks)
    if (tr.leader !== p.decl) attacked.add(leadOf(tr.cards[0]!, NULL) as Suit)
  const live = held(p).filter((s) => !isVoid(p.k, p.decl, s.suit))
  // First the suit we are attacking, then cards that cannot catch anybody any more, then the high ones.
  const attack = live
    .filter((s) => attacked.has(s.suit) && nullRank(s.mine[0]!) >= 2)
    .map((s) => s.mine[0]!)
  const idle = held(p)
    .filter((s) => isVoid(p.k, p.decl, s.suit))
    .flatMap((s) => s.mine)
  const high = live.map((s) => s.mine[0]!).filter((c) => nullRank(c) >= 5)
  const pro = attack.length > 0 ? attack : idle.length > 0 ? idle : high
  if (pro.length === 0 || pro.length === p.legal.length) return null
  return { kind: attack.length > 0 ? 'attack' : idle.length > 0 ? 'idle' : 'high', pro }
}

const discardAttacked: Maxim = {
  id: 'null-discard',
  rule: 'Against Null, throw high cards of the suit you are attacking, so that you run out of it.',
  level: 'grand',
  look(p) {
    const x = idleCards(p)
    if (x?.kind !== 'attack') return null
    return {
      pro: x.pro,
      weight: 0.5,
      why: (c) =>
        `Throw ${t(c)}: the sooner you are out of ${suitName(suitOf(c))}, the sooner your partner can catch the declarer there.`,
      head: (c) => `out of ${suitName(suitOf(c))}`,
      think: (c) => [
        `A free discard. We attack ${suitName(suitOf(c))}, and my high ones there could only save the declarer. So they go first.`,
      ],
    }
  },
}

const discardIdle: Maxim = {
  id: 'null-discard-idle',
  rule: 'Against Null, throw cards of a suit the declarer is out of: they cannot catch anybody any more.',
  level: 'grand',
  look(p) {
    const x = idleCards(p)
    if (x?.kind !== 'idle') return null
    return {
      pro: x.pro,
      weight: 0.45,
      why: (c) => {
        const s = suitName(suitOf(c))
        return `The declarer is out of ${s}, so your ${s} cannot catch anybody any more. Throw ${t(c)} and keep the rest.`
      },
      head: () => 'it has done its duty',
      think: (c) => [
        `Which of my cards can still catch the declarer? Not the ${suitName(suitOf(c))}, there is none left on the other side.`,
      ],
    }
  },
}

const discardHigh: Maxim = {
  id: 'null-discard-high',
  rule: 'Against Null, throw your high cards when you cannot follow, and keep the low ones.',
  level: 'grand',
  look(p) {
    const x = idleCards(p)
    if (x?.kind !== 'high') return null
    return {
      pro: x.pro,
      also: (c) => nullRank(c) >= 5,
      weight: 0.45,
      why: (c) =>
        `Throw ${t(c)}. High cards only save the declarer, the low ones are your weapons.`,
      head: () => 'the high one goes',
      think: (c) => [
        `A free discard. My high ${suitName(suitOf(c))} could only save the declarer, so they go first.`,
      ],
    }
  },
}

export const NULL_MAXIMS: readonly Maxim[] = [
  loneEight,
  safeLead,
  clearHole,
  duck,
  throwDanger,
  hope,
  caught,
  keepItLow,
  dumpHigh,
  openHole,
  partnerVoid,
  singleton,
  attackShort,
  bringBack,
  discardAttacked,
  discardIdle,
  discardHigh,
]
