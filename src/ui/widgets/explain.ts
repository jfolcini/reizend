/** One-sentence explanations of who takes a trick and why. Used by widgets, drills and the coach. */
import {
  type Card,
  cardText,
  isJack,
  R10,
  RK,
  RQ,
  rankOf,
  SUIT_NAME,
  suitOf,
} from '../../engine/cards.ts'
import { type Game, isTrump, leadOf, NULL, winningIndex } from '../../engine/rules.ts'

/** The rank that surprises everybody: a ten that beats a king or a queen of its suit. Not in Null. */
function tenAbove(cards: readonly Card[], win: Card, game: Game): string {
  const beaten = cards.some(
    (c) => suitOf(c) === suitOf(win) && (rankOf(c) === RK || rankOf(c) === RQ),
  )
  return rankOf(win) === R10 && beaten && game !== NULL
    ? ' In Skat the ten ranks right below the ace: A 10 K Q 9 8 7.'
    : ''
}

export function whyWins(cards: readonly Card[], game: Game): string {
  const w = winningIndex(cards, game)
  const win = cards[w]!
  const ten = tenAbove(cards, win, game)
  const t = cardText
  if (game === NULL) {
    const off = cards.filter((c) => suitOf(c) !== suitOf(cards[0]!))
    return `No trumps in Null, so the highest card of the suit led wins: ${t(win)}.${off.length > 0 ? ` ${off.map((c) => t(c)).join(' and ')} did not follow and cannot win.` : ''}`
  }
  const trumps = cards.filter((c) => isTrump(c, game))
  if (trumps.length === 0) {
    const off = cards.filter((c) => leadOf(c, game) !== leadOf(cards[0]!, game))
    const base = `No trump was played, so the highest ${SUIT_NAME[suitOf(cards[0]!)]!.slice(0, -1)} wins: ${t(win)}.`
    if (off.length > 0)
      return `${base}${ten} ${off.map((c) => t(c)).join(' and ')} did not follow suit and cannot win, however high.`
    return `${base}${ten}`
  }
  if (trumps.length === 1) {
    const jack = isJack(win) ? ' A jack is always a trump, whatever suit is printed on it.' : ''
    return `${t(win)} is the only trump, and any trump beats any other suit.${jack}`
  }
  const jacks = trumps.filter(isJack)
  if (jacks.length >= 2)
    return `Among jacks the suit decides: ♣ over ♠ over ♥ over ♦. So ${t(win)} wins.`
  if (jacks.length === 1)
    return `Jacks are the highest trumps, so ${t(win)} beats the other trump${trumps.length > 2 ? 's' : ''}.`
  return `${trumps.length === 3 ? 'All three' : 'Two'} are trumps, and ${t(win)} is the highest of them.${ten}`
}
