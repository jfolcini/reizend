/** Words and numbers about a hand before the first card, shared by the auction, the skat and the declaration. */
import { countGrand, countSuitGame, type HandCount } from '../ai/handcount.ts'
import {
  type Card,
  type Contract,
  cap,
  type Game,
  GRAND,
  gameValue,
  isTrump,
  leadOf,
  list,
  NULL,
  nextSeat,
  nullRank,
  RA,
  rankOf,
  type Suit,
  type View,
} from '../engine/index.ts'
import type { Reason } from './types.ts'
import { cards, count, gameName } from './words.ts'

/** Losing costs double, so a game has to win two times out of three. */
export const BREAK_EVEN = 2 / 3

/** Never "0%" or "100%": these are estimates. */
export const percent = (x: number): number => Math.min(99, Math.max(1, Math.round(100 * x)))
export const pct = (x: number): string => `${percent(x)}%`
export const half = (n: number): string => {
  const w = Math.floor(n)
  return n === w ? String(w) : `${w || ''}½`
}
export const isForehand = (v: View): boolean => v.seat === nextSeat(v.dealer)
export const salted = (v: View): { salt: number } => ({
  salt: v.hand.reduce((h, c) => Math.imul(h ^ (c + 1), 0x01000193) >>> 0, 17 + v.dealer),
})
export const trumpsIn = (hand: readonly Card[], game: Game): Card[] =>
  hand.filter((c) => isTrump(c, game))
export const suitIn = (hand: readonly Card[], game: Game, s: Suit): Card[] =>
  hand
    .filter((c) => leadOf(c, game) === s)
    .toSorted((a, b) => (game === NULL ? nullRank(b) - nullRank(a) : rankOf(b) - rankOf(a)))

export const handCount = (hand: readonly Card[], game: Game, forehand: boolean): HandCount | null =>
  game === NULL
    ? null
    : game === GRAND
      ? countGrand(hand, forehand)
      : countSuitGame(hand, game, forehand)

/** "in clubs", "as a Grand" */
export const asGame = (g: Game): string => (g < GRAND ? `in ${gameName(g)}` : `as a ${gameName(g)}`)

/** "Clubs cover 24", "a Grand covers 48", or without a number "clubs cover". */
export function covers(g: Game, value: number | null, start = true): string {
  const text = `${g < GRAND ? `${gameName(g)} cover` : `a ${gameName(g)} covers`}${value === null ? '' : ` ${value}`}`
  return start ? cap(text) : text
}

/** "6 for the trumps, 1 more for the trump ace, 1 for hearts" */
export function countText(c: HandCount): string {
  return list(
    c.lines.map((l) => {
      const n = half(l.points)
      const side = /^side strength in (\w+)/.exec(l.label)
      if (side) return `${n} for ${side[1]}`
      if (l.label.startsWith('trump ace')) return `${n} more for the trump ace`
      if (l.label.startsWith('trump ten')) return `${n} more for the trump ten`
      if (l.label.startsWith('jack of clubs')) return `${n} more for ♣J`
      if (l.label.startsWith('forehand')) return `${n} for the lead`
      if (l.label.includes('sure jack'))
        return `${n} for ${l.points === 1 ? 'a sure jack trick' : 'sure jack tricks'}`
      if (l.label.includes('ace')) return `${n} for ${l.points === 1 ? 'the ace' : 'the aces'}`
      if (l.label.includes('jack')) return `${n} for ${l.points === 1 ? 'the jack' : 'the jacks'}`
      return `${n} for the ${l.label.replace(/^\d+ /, '')}`
    }),
  )
}

export function valueReason(cardsKnown: readonly Card[], c: Contract, after = ''): Reason {
  const val = gameValue(cardsKnown, c)
  return {
    id: 'value',
    text:
      c.game === NULL
        ? `*${val.spoken}*. The value is fixed, the skat cannot change it.${after}`
        : `*${val.spoken}*.${after}`,
    weight: 0.6,
  }
}

/** "Six trumps in clubs with ♣J ♠J, and ♥A outside." */
export function shape(hand: readonly Card[], game: Game): string {
  if (game === NULL) return 'Null: my cards are more low than high.'
  const trumps = trumpsIn(hand, game).toSorted((a, b) => b - a)
  const jacks = trumps.filter((c) => c % 8 === 7)
  const aces = hand.filter((c) => rankOf(c) === RA && !isTrump(c, game))
  const outside = aces.length > 0 ? `${cards(aces)} outside` : 'no ace outside'
  if (game === GRAND)
    return `Grand: ${jacks.length > 0 ? cards(jacks) : 'no jack'}, ${aces.length > 0 ? `plus ${cards(aces)}` : 'no ace'}.`
  return `${cap(gameName(game))}: ${count(trumps.length, 'trump')}${jacks.length > 0 ? ` with ${cards(jacks)}` : ', no jack'}, ${outside}.`
}
