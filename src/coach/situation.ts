/** "What should I know right now?" Three to six short facts, in the order a good player keeps them. */
import {
  type Card,
  cap,
  type Game,
  gameValue,
  highestBidOf,
  isVoid,
  leadOf,
  list,
  NULL,
  nullHoles,
  nullRank,
  positionOf,
  type Seat,
  SUIT_NAME,
  type Suit,
  sumPoints,
  TRUMP,
  type View,
} from '../engine/index.ts'
import { kontraFact } from './kontra.ts'
import { decided } from './points.ts'
import { pushFacts } from './push.ts'
import { ramschFacts } from './ramsch.ts'
import { isRamsch } from './ramschRead.ts'
import { isNull, type Pos, read, sideSuits } from './read.ts'
import type { Names } from './types.ts'
import { cards, count, gameName, leadName, pts, seated, suitName, t, whoAt } from './words.ts'

const bold = (x: string | number): string => `**${x}**`
const others = (p: Pos): Seat[] => ([0, 1, 2] as Seat[]).filter((s) => s !== p.me)

/** `game`: the one the learner has picked while naming it. In a Null other things count than in the rest. */
export function situation(v: View, names?: Names, game: Game | null = null): string[] {
  if (v.phase === 'bidding') return auction(v, names)
  if (v.phase === 'push') return pushFacts(v, names)
  if (isRamsch(v)) return ramschFacts(v, names)
  if (v.phase === 'skat' || v.phase === 'declare')
    return game === NULL ? beforeNull(v) : beforeNaming(v)
  const p = read(v, names)
  const facts = isNull(p) ? nullFacts(p) : trumpFacts(p)
  return facts.slice(0, 6)
}

const trumpFacts = (p: Pos): string[] =>
  [
    trumpsOutFact(p),
    pointsFact(p),
    trickFact(p),
    kontraFact(p.v, p.names),
    fullsFact(p),
    ...voidFacts(p),
  ].filter((x) => x !== null)

function trumpsOutFact(p: Pos): string {
  const n = p.trumpsOut.length
  if (n === 0) return `Trumps out: ${bold('none')}.`
  const [without, second] = others(p).filter((s) => isVoid(p.k, s, TRUMP) && p.k.cardsLeft[s] > 0)
  const names = n <= 4 ? `: ${cards(p.trumpsOut)}` : `, the highest is ${t(p.trumpsOut[0]!)}`
  const where =
    without !== undefined && second === undefined ? ` ${cap(whoAt(p, without))} has none.` : ''
  return `Trumps out: ${bold(n)}${names}.${where}`
}

/** The game is won or lost already, and what is left to play for. */
function decidedFact(p: Pos, state: 'won' | 'lost'): string {
  if (state === 'won')
    return p.solo
      ? `You have ${bold(p.have)}. The game is won${p.have >= 90 ? ', and they are Schneider' : '; from 90 on they are Schneider'}.`
      : `Your side has ${bold(p.have)}. The declarer is beaten.`
  return p.solo
    ? `They have ${bold(p.theirs)}. The game is lost${p.have >= 31 ? ', but you are out of Schneider' : `; you need 31 to stay out of Schneider and have ${p.have}`}.`
    : `The declarer has ${bold(p.theirs)} without the skat. What is left to play for: 31 points${p.have >= 31 ? ', and you have them' : `, you have ${p.have}`}.`
}

function pointsFact(p: Pos): string {
  const state = decided(p)
  if (state) return decidedFact(p, state)
  const { skatPoints } = p.k
  if (!p.solo)
    return `Your side has ${bold(p.have)}, ${bold(p.need)} missing to ${p.target}. The declarer has ${p.theirs} plus the skat.`
  return skatPoints === null
    ? `You have ${bold(p.have)} plus whatever lies in the skat, ${bold(p.need)} missing to ${p.target} without it. They have ${p.theirs}.`
    : `You have ${bold(p.have)}${skatPoints ? ` (${skatPoints} in the skat)` : ''}, ${bold(p.need)} missing to ${p.target}. They have ${p.theirs}.`
}

function fullsFact(p: Pos): string {
  // Aces before tens, and in the order of the suits.
  const fulls = [...p.k.fullsOut].toSorted((a, b) => (b % 8) - (a % 8) || b - a)
  return `Fulls still out: ${fulls.length > 0 ? cards(fulls) : 'none'}.`
}

/** Who is out of which suit, as long as it can still be led. */
const voidFacts = (p: Pos): string[] =>
  others(p).flatMap((s) => {
    const suits = sideSuits(p)
      .filter((x) => isVoid(p.k, s, x.suit) && x.out.length > 0)
      .map((x) => suitName(x.suit))
    return suits.length > 0 ? [`${cap(whoAt(p, s))} has no ${list(suits, 'and no')}.`] : []
  })

/** Who leads, who is winning, who still plays. Before a *Re* it may be somebody else's turn, so the seats count and not the cards. */
function trickFact(p: Pos): string {
  const { leader, trick } = p.v
  const mine = (p.me - leader + 3) % 3
  const behind = Array.from({ length: 2 - mine }, (_, i) => ((p.me + 1 + i) % 3) as Seat)
  if (trick.length === 0) {
    if (mine > 0)
      return `${cap(whoAt(p, leader))} leads, you play ${mine === 1 ? 'second' : 'last'}.`
    const [a, b] = behind as [Seat, Seat]
    return p.solo
      ? 'You lead, both defenders answer.'
      : `You lead. ${cap(whoAt(p, a))} plays next, ${whoAt(p, b)} last.`
  }
  const owner = p.topSeat === null ? '' : cap(whoAt(p, p.topSeat))
  const [next] = behind
  const rest =
    trick.length < mine
      ? `${cap(whoAt(p, ((p.me + 2) % 3) as Seat))} plays before you.`
      : next === undefined
        ? 'You play last.'
        : `${cap(whoAt(p, next))} still plays after you.`
  return `${owner} ${owner === 'You' ? 'are' : 'is'} winning with ${t(p.top!)}, ${pts(p.pot)} on the table. ${rest}`
}

function nullFacts(p: Pos): string[] {
  const out: string[] = []
  out.push(
    p.solo
      ? `Null: one trick and you have lost. ${cap(count(p.left, 'trick'))} to go.`
      : `Null: one trick for the declarer and you have won. ${cap(count(p.left, 'trick'))} left.`,
  )
  out.push(trickFact(p).replace(/, (?:no|\d+) points? on the table/, ''))
  const word = kontraFact(p.v, p.names)
  if (word) out.push(word)
  if (p.solo) {
    for (const s of sideSuits(p)) {
      if (s.mine.length === 0 || out.length >= 5) continue
      const low = s.mine.at(-1)!
      const under = s.out.filter((c) => nullRank(c) < nullRank(low))
      if (under.length > 0)
        out.push(`${cap(suitName(s.suit))}: ${cards(under)} below your ${t(low)} still out.`)
    }
    if (out.length < 3) out.push('No low card is out that could catch your lowest in any suit.')
  } else {
    if (p.v.open?.length) out.push(`The declarer holds ${cards(p.v.open)}.`)
    out.push(...voidFacts(p))
    const led =
      p.v.tricks.length > 0
        ? [
            ...new Set(
              p.v.tricks.filter((x) => x.leader !== p.decl).map((x) => leadOf(x.cards[0]!, NULL)),
            ),
          ]
        : []
    if (led.length > 0) out.push(`Attacked so far: ${list(led.map((l) => leadName(l)))}.`)
  }
  return out
}

/** Both names, because the table uses the German ones. */
const WAY = {
  forehand: 'forehand (*Vorhand*): you lead',
  middlehand: 'middlehand (*Mittelhand*)',
  rearhand: 'rearhand (*Hinterhand*)',
} as const

function auction(v: View, names?: Names): string[] {
  const b = v.bidding
  const out: string[] = [`You sit in ${WAY[positionOf(v.seat, v.dealer)]}.`]
  if (b.value) out.push(`The bidding stands at ${bold(b.value)}.`)
  else out.push('Nobody has said a number yet.')
  for (const s of [1, 2].map((d) => ((v.seat + d) % 3) as Seat)) {
    const high = highestBidOf(b, s)
    const gone = b.history.some((e) => e.seat === s && e.kind === 'pass')
    const name = cap(seated(names, v.seat, s))
    if (high && gone) out.push(`${name} stopped after ${high}.`)
    else if (high) out.push(`${name} has gone to ${high}.`)
    else if (gone) out.push(`${name} has passed.`)
  }
  const jacks = v.hand.filter((c) => c % 8 === 7)
  const aces = v.hand.filter((c) => c % 8 === 6)
  out.push(`${cap(count(jacks.length, 'jack'))} and ${count(aces.length, 'ace')} in your hand.`)
  return out
}

/** Twelve cards and a Null in mind: no points, no long suit, only what can be caught. */
function beforeNull(v: View): string[] {
  const holes = nullHoles(v.hand).toSorted((a, b) => a - b)
  const puts = v.hand.length > 10
  return [
    `You play alone at ${bold(v.bid)}. A Null is worth ${v.bid > 23 ? '23, too little for that. Only with open cards it covers your bid: 46' : '23, with open cards 46'}.`,
    holes.length > 0
      ? `Can be caught: ${cards(holes)}.`
      : 'Nothing can be caught: this hand is watertight.',
    ...(puts && holes.length > 0
      ? [
          holes.length > 2
            ? 'Two of them can go away. The others stay, and the defenders may find them.'
            : 'Two cards go away, so nothing of that has to stay.',
        ]
      : []),
    'Points mean nothing in a Null. Aces and tens hurt only where a small card beside them is missing.',
  ]
}

function beforeNaming(v: View): string[] {
  const out: string[] = []
  out.push(`You play alone at ${bold(v.bid)}. The game has to be worth at least that.`)
  if (v.phase === 'skat') {
    out.push(
      'The skat is still closed. Leave it closed and a suit game or Grand is worth one step more, Null 35 instead of 23.',
    )
  } else {
    out.push(
      v.hand.length > 10
        ? 'Two cards go away. They count for you.'
        : 'The skat stays closed: a hand game, worth one step more.',
    )
  }
  const best = ([0, 1, 2, 3, 4] as const)
    .map((g) => ({
      g,
      v: gameValue(v.hand, {
        game: g,
        hand: v.phase === 'skat',
        schneiderAnnounced: false,
        schwarzAnnounced: false,
        ouvert: false,
      }).value,
    }))
    .filter((x) => x.v < v.bid)
  if (best.length > 0)
    out.push(
      `Too cheap for ${v.bid} on these cards: ${list(best.map((x) => `${gameName(x.g)} (${x.v})`))}.`,
    )
  const lengths = ([3, 2, 1, 0] as Suit[]).map((s) => ({
    s,
    n: v.hand.filter((c) => c % 8 !== 7 && c >> 3 === s).length,
  }))
  const longest = Math.max(...lengths.map((x) => x.n))
  out.push(
    `Your longest suit: ${list(
      lengths.filter((x) => x.n === longest).map((x) => SUIT_NAME[x.s]!),
      'or',
    )} with ${longest}, plus ${count(v.hand.filter((c) => c % 8 === 7).length, 'jack')}.`,
  )
  const fulls = v.hand.filter((c: Card) => c % 8 === 5)
  if (v.phase === 'declare' && fulls.length > 0)
    out.push(`Tens to think about: ${cards(fulls)} (${sumPoints(fulls)} points).`)
  return out
}
