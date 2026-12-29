/** Level 1: what may be played, what is a pile worth. */
import {
  type Card,
  cardText,
  DECK,
  type Game,
  GRAND,
  isJack,
  isTrump,
  leadOf,
  legalCards,
  list,
  pointsOf,
  R10,
  RA,
  RJ,
  RK,
  RQ,
  rankOf,
  SUIT_NAME,
  sortHand,
  strength,
  suitOf,
  sumPoints,
  TRUMP,
} from '../../../engine/index.ts'
import { chance, int, mixed, pick, stream, sumChoices } from './common.ts'

// ---------------------------------------------------------------------------------------------- legal cards

type LegalKind =
  /** You hold the suit. */
  | 'follow'
  /** You hold the suit and, as a trap, the jack printed in it. */
  | 'jack-apart'
  /** The jack is your only card with that suit printed on it, so you cannot follow. */
  | 'jack-alone'
  /** Trump was led and you have several. */
  | 'trump'
  /** Trump was led and jacks are your only trumps. */
  | 'only-jacks'
  /** You have nothing of what was led. */
  | 'void'

export interface LegalQuestion {
  kind: LegalKind
  game: Game
  /** One or two cards on the table; the first one was led. */
  trick: Card[]
  /** Sorted for display. */
  hand: Card[]
  legal: Card[]
  why: string
}

const KINDS: readonly (readonly LegalKind[])[] = [
  ['follow', 'follow', 'trump', 'void'],
  ['jack-apart', 'jack-apart', 'jack-alone', 'only-jacks', 'trump', 'follow', 'void'],
  ['jack-apart', 'jack-alone', 'only-jacks', 'trump', 'void', 'follow'],
]

function legalKind(hand: readonly Card[], led: Card, game: Game): LegalKind {
  const lead = leadOf(led, game)
  const follow = hand.filter((c) => leadOf(c, game) === lead)
  if (lead === TRUMP)
    return follow.length === 0 ? 'void' : follow.every(isJack) ? 'only-jacks' : 'trump'
  const jack = hand.some((c) => isJack(c) && suitOf(c) === lead)
  if (follow.length === 0) return jack ? 'jack-alone' : 'void'
  return jack ? 'jack-apart' : 'follow'
}

export function legalQuestion(seed: number, step: number): LegalQuestion {
  const r = stream('legal-cards', seed)
  const want = pick(r, KINDS[Math.min(step, 3) - 1]!)
  const size = step <= 1 ? 6 : step === 2 ? 8 : 10
  for (;;) {
    const game: Game = step >= 3 && chance(r, 0.3) ? GRAND : (int(r, 0, 3) as Game)
    const cards = mixed(r, DECK)
    const hand = cards.slice(0, size)
    const trick = cards.slice(size, size + (step >= 2 && chance(r, step === 2 ? 0.4 : 0.7) ? 2 : 1))
    const led = trick[0]!
    const kind = legalKind(hand, led, game)
    if (kind !== want) continue
    const legal = legalCards(hand, trick, game)
    // Without a single jack among the followers "trump" is no different from "follow".
    if (kind === 'trump' && step > 1 && !legal.some(isJack)) continue
    if (step <= 1 && kind !== 'trump' && hand.some((c) => isJack(c) && suitOf(c) === suitOf(led)))
      continue
    if ((kind === 'follow' || kind === 'jack-apart') && legal.length > 4) continue
    return {
      kind,
      game,
      trick,
      hand: sortHand(hand, game),
      legal,
      why: whyLegal(kind, hand, led, legal, game),
    }
  }
}

const cards = (cs: readonly Card[], joint: 'and' | 'or' = 'and'): string =>
  list(
    cs.map((c) => cardText(c)),
    joint,
  )

function whyLegal(
  kind: LegalKind,
  hand: readonly Card[],
  led: Card,
  legal: readonly Card[],
  game: Game,
): string {
  const lead = leadOf(led, game)
  const suit = SUIT_NAME[suitOf(led)]!
  const mine = sortHand(legal, game)
  const jack = cardText(suitOf(led) * 8 + RJ)
  switch (kind) {
    case 'follow': {
      return legal.length === 1
        ? `${cardText(led)} was led and you have to follow. ${cardText(legal[0]!)} is your only ${suit.slice(0, -1)}, so nothing else is allowed.`
        : `${cardText(led)} was led, so it has to be one of your ${suit}: ${cards(mine, 'or')}.`
    }
    case 'jack-apart': {
      return `You have to follow with a ${suit.slice(0, -1)}: ${cards(mine, 'or')}. ${jack} is a trump and no longer counts as one.`
    }
    case 'jack-alone': {
      return `${jack} is a trump, so you have no ${suit.slice(0, -1)} at all. You cannot follow and may play any card.`
    }
    case 'trump': {
      return game === GRAND
        ? `A jack was led, and in Grand the jacks are the trumps. It has to be ${cards(mine, 'or')}.`
        : `${cardText(led)} is a trump, so you have to play one: ${cards(mine, 'or')}. Jacks count${legal.some(isJack) ? '' : ' too, if you have any'}.`
    }
    case 'only-jacks': {
      return `Trump was led. ${legal.length === 1 ? `Your only trump is ${cardText(legal[0]!)}, so it has to go` : `Your only trumps are ${cards(mine)}, so one of them has to go`}, whatever suit is printed on it.`
    }
    case 'void': {
      const none = lead === TRUMP ? (game === GRAND ? 'jack' : 'trump') : suit.slice(0, -1)
      const ruff = lead !== TRUMP && hand.some((c) => isTrump(c, game))
      return `You have no ${none}, so every card is allowed. ${ruff ? 'You may trump, but nobody has to.' : 'Throw away what you like least.'}`
    }
  }
}

// ----------------------------------------------------------------------------------------------- add points

export interface Block {
  cards: Card[]
  sum: number
}
export interface AddQuestion {
  cards: Card[]
  total: number
  blocks: Block[]
  options: number[]
}

/** Cards per step. */
const PILE: readonly number[] = [3, 5, 7, 9]

/**
 * Groups cards the way counting is quickest: 25 (ace, ten, king), 21 (ace, ten), 20 (two tens), 22 (two aces), then
 * a lone full with king and queen (18, 17), then the small ones together. Cards without points come last.
 */
export function blocksOf(pile: readonly Card[]): Block[] {
  const of = (rank: number): Card[] =>
    pile.filter((c) => rankOf(c) === rank).toSorted((x, y) => y - x)
  const a = of(RA)
  const t = of(R10)
  const k = of(RK)
  const q = of(RQ)
  const j = of(RJ)
  const blocks: Card[][] = []
  while (a.length > 0 && t.length > 0) blocks.push([a.shift()!, t.shift()!])
  for (const b of blocks) if (k.length > 0) b.push(k.shift()!)
  while (t.length >= 2) blocks.push([t.shift()!, t.shift()!])
  while (a.length >= 2) blocks.push([a.shift()!, a.shift()!])
  const lone = a.shift() ?? t.shift()
  if (lone !== undefined)
    blocks.push(k.length > 0 && q.length > 0 ? [lone, k.shift()!, q.shift()!] : [lone])
  const small = [...k, ...q, ...j]
  if (small.length > 0) blocks.push(small)
  const zeros = pile
    .filter((c) => pointsOf(c) === 0)
    .toSorted((x, y) => strength(y, GRAND) - strength(x, GRAND) || y - x)
  if (zeros.length > 0) blocks.push(zeros)
  return blocks.map((c) => ({ cards: c, sum: sumPoints(c) }))
}

export function addQuestion(seed: number, step: number): AddQuestion {
  const r = stream('add-points', seed)
  const n = PILE[Math.min(step, PILE.length) - 1]!
  for (;;) {
    const pile = mixed(r, DECK).slice(0, n)
    const total = sumPoints(pile)
    const fulls = pile.filter((c) => pointsOf(c) >= 10).length
    const counting = pile.filter((c) => pointsOf(c) > 0).length
    // Something to add up: at least two cards with points, and usually a block of two fulls.
    if (counting < 2 || total < 8) continue
    if (fulls < 2 && chance(r, n === 3 ? 0.6 : 0.9)) continue
    const options = sumChoices(total, r, [total + 10, total + 20, total - 10, total - 20], 4)
    return { cards: pile, total, blocks: blocksOf(pile), options }
  }
}

/** How to see this total at a glance, in one sentence. */
export function howToAdd(q: AddQuestion): string {
  const [first, ...rest] = q.blocks.filter((x) => x.sum > 0)
  const more = rest.map((x) => String(x.sum))
  if (first!.cards.length === 1) return `${list([String(first!.sum), ...more])}, nothing more.`
  const [a, b, c] = first!.cards.map(rankOf)
  const name =
    a === RA && b === R10
      ? c === RK
        ? 'Ace, ten and king'
        : 'Ace and ten'
      : a === R10 && b === R10
        ? 'Two tens'
        : a === RA && b === RA
          ? 'Two aces'
          : cards(first!.cards)
  return `${name} make ${first!.sum}${more.length > 0 ? `, then ${list(more)}` : ', and that is all'}.`
}
