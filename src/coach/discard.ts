/** Putting two cards away: what it achieves, and what is wrong with it. Section 4 of docs/knowledge.md. */
import {
  type Card,
  DECK,
  type Game,
  GRAND,
  isTrump,
  leadOf,
  list,
  NULL,
  nullHoles,
  nullRank,
  R10,
  RA,
  rankOf,
  type Suit,
  sumPoints,
} from '../engine/index.ts'
import { suitIn } from './hands.ts'
import { cards, suitName, t } from './words.ts'

export interface Put {
  id: string
  text: string
  weight: number
}

/** The cards of a Null hand on which the declarer can still be caught, in a sentence. */
export function whatLeaks(hand: readonly Card[], put: readonly Card[] = []): string {
  const holes = nullHoles(hand, put).toSorted((a, b) => b - a)
  if (holes.length === 0) return 'What stays can go under in every suit.'
  return `The weak ${holes.length === 1 ? 'spot that stays is' : 'spots that stay are'} ${list(holes.map(t))}.`
}

/** Side suits I still hold in which the defenders have the highest card. An ace in my own skat is out of their reach. */
const openSuits = (ten: readonly Card[], game: Game, put: readonly Card[]): Suit[] =>
  ([3, 2, 1, 0] as Suit[]).filter((s) => {
    if (s === game) return false
    const top = suitIn(ten, game, s)[0]
    return (
      top !== undefined && DECK.some((c) => leadOf(c, game) === s && c > top && !put.includes(c))
    )
  })

/** What a discard achieves, in the order of thought of the knowledge base. */
export function discardPoints(twelve: readonly Card[], game: Game, put: readonly Card[]): Put[] {
  const out: Put[] = []
  const ten = twelve.filter((c) => !put.includes(c))
  if (game === NULL) {
    const high = [...put].toSorted((a, b) => nullRank(b) - nullRank(a))
    out.push({
      id: 'null-discard-high',
      text: `${cards(high)} ${high.length === 1 ? 'was' : 'were'} hard to duck with. ${whatLeaks(ten, put)}`,
      weight: 0.7,
    })
    return out
  }
  const suits = ([3, 2, 1, 0] as Suit[]).filter((s) => game === GRAND || s !== game)
  const voids = suits.filter(
    (s) => suitIn(twelve, game, s).length > 0 && suitIn(ten, game, s).length === 0,
  )
  const tens = put.filter(
    (c) => rankOf(c) === R10 && !isTrump(c, game) && !twelve.includes((c >> 3) * 8 + RA),
  )
  if (tens.length > 0)
    out.push({
      id: 'save-the-ten',
      text: `${cards(tens)} ${tens.length === 1 ? 'is' : 'are'} safe in the skat. In your hand ${cards(tens.map((c) => (c >> 3) * 8 + RA))} would catch ${tens.length === 1 ? 'it' : 'them'}.`,
      weight: 0.75,
    })
  // The ace goes and the ten stays: eleven points safe, and the ten does the ace's job.
  const traded = put.filter((c) => rankOf(c) === RA && !isTrump(c, game) && ten.includes(c - 1))
  if (traded.length > 0) {
    const one = traded.length === 1
    out.push({
      id: 'ace-away',
      text: `${cards(traded)} ${one ? 'is' : 'are'} safe in the skat, and ${cards(traded.map((c) => c - 1))} ${one ? 'does its job in your hand: it is the highest one left' : 'do their job in your hand: they are the highest ones left'}.`,
      weight: 0.72,
    })
  }
  if (voids.length > 0) {
    const gone = voids.flatMap((s) => suitIn(twelve, game, s))
    out.push({
      id: 'empty-a-suit',
      text: `${cards(gone)} ${gone.length === 1 ? 'goes' : 'go'}, and you have no ${list(voids.map(suitName), 'and no')} left: as soon as somebody leads one, you can trump or throw a loser.`,
      weight: 0.8,
    })
  }
  const aces = suits
    .map((s) => suitIn(ten, game, s))
    .filter((x) => x.length > 0 && rankOf(x[0]!) === RA)
    .map((x) => x.filter((c, i) => rankOf(c) === RA || (i === 1 && rankOf(c) === R10)))
  if (aces.length > 0)
    out.push({
      id: 'keep-aces',
      text: `${cards(aces.flat())} ${aces.flat().length === 1 ? 'stays' : 'stay'}: ${aces.flat().length === 1 ? 'it wins a trick by itself' : 'they win tricks by themselves'}.`,
      weight: 0.55,
    })
  const sum = sumPoints(put)
  if (sum >= 7)
    out.push({
      id: 'points-in-the-skat',
      text: `${sum} points are safe in the skat.`,
      weight: 0.5,
    })
  const open = openSuits(ten, game, put)
  if (open.length === 1)
    out.push({
      id: 'one-open-suit',
      text: `Only in ${suitName(open[0]!)} do the defenders still hold the highest card. A suit like that usually costs a trick, often a fat one.`,
      weight: 0.45,
    })
  return out.toSorted((a, b) => b.weight - a.weight)
}

/** What is wrong with a discard. */
export function discardFaults(
  twelve: readonly Card[],
  game: Game,
  put: readonly Card[],
  better: readonly Card[],
): Put[] {
  const out: Put[] = []
  if (game === NULL) return out
  for (const c of put) {
    if (better.includes(c)) continue
    if (isTrump(c, game))
      out.push({
        id: 'never-a-trump',
        text:
          game === GRAND
            ? `${t(c)} is one of four trumps in a Grand. Jacks stay in your hand.`
            : `${t(c)} is a trump. Length is what wins suit games, so trumps stay in your hand.`,
        weight: 0.9,
      })
    // With the ten still in hand the ace may go: the ten takes over its job.
    else if (rankOf(c) === RA && (put.includes(c - 1) || !twelve.includes(c - 1)))
      out.push({
        id: 'keep-aces',
        text: `${t(c)} usually wins a trick by itself, with points from both defenders on it.`,
        weight: 0.85,
      })
  }
  const ten = twelve.filter((c) => !put.includes(c))
  const suits = ([3, 2, 1, 0] as Suit[]).filter((s) => game === GRAND || s !== game)
  for (const s of suits) {
    const x = suitIn(ten, game, s)
    const ace = s * 8 + RA
    if (
      x.length > 0 &&
      rankOf(x[0]!) === R10 &&
      x.length <= 2 &&
      better.includes(x[0]!) &&
      !put.includes(ace)
    )
      out.push({
        id: 'save-the-ten',
        text: `${t(x[0]!)} is still in your hand${x.length === 1 ? ' on its own' : ''} with ${t(ace)} out. In the skat its ten points were safe.`,
        weight: 0.75,
      })
  }
  const voidsOf = (p: readonly Card[]): Suit[] =>
    suits.filter(
      (s) =>
        suitIn(twelve, game, s).length > 0 &&
        twelve.every((c) => leadOf(c, game) !== s || p.includes(c)),
    )
  const emptied = voidsOf(better)
  if (voidsOf(put).length === 0 && emptied.length > 0) {
    const gone = better.filter((c) => !isTrump(c, game) && emptied.includes((c >> 3) as Suit))
    out.push({
      id: 'empty-a-suit',
      text: `You could have emptied ${list(emptied.map(suitName))} with ${cards(gone)}. A suit you are out of can be trumped.`,
      weight: 0.7,
    })
  }
  return out.toSorted((a, b) => b.weight - a.weight)
}
