import type { VNode } from 'vue'

import { parseCard, type Suit } from '../engine/cards.ts'
import { CardRef, Ranks, SuitIcon } from './cards.tsx'
import type { Slotted } from './component.ts'
import { Gloss, textBetween } from './gloss.tsx'

/**
 * Tiny markup for text that lives in data files:
 *   ♣J, ♥10     a card in its suit color        ♠    a suit on its own
 *   *Vorhand*   a German word (marked as German for screen readers and speech)
 *   **61**      emphasis
 *   A 10 K Q    three or more ranks in a row; with a German deck they read A 10 K D
 * Everything else is English and gets its German words where the text stands in a <Scope>.
 */
const TOKEN =
  /(\*\*[^*]+\*\*|\*[^*]+\*|[♦♥♠♣](?:10|[789TJQKA](?![a-z]))?|\b(?:(?:10|[AKQJ987]) ){2,}(?:10|[AKQJ987])\b)/g
const SUITS = '♦♥♠♣'

export const rich = (text: string): (string | VNode)[] => pieces(text, text, 0)

/** `at`: where the text begins in the whole string it was taken from. */
function pieces(text: string, whole: string, at: number): (string | VNode)[] {
  let next = at
  return text.split(TOKEN).map((part, i) => {
    const here = next
    next += part.length
    if (!part) return ''
    // What the pattern has found stands at the odd places. The rest is plain, an asterisk without a partner included.
    if (i % 2 === 0) return <Gloss key={i} text={part} within={whole} at={here} />
    if (part.startsWith('**'))
      return <strong key={i}>{pieces(part.slice(2, -2), whole, here + 2)}</strong>
    if (part.startsWith('*'))
      return (
        <i key={i} lang="de">
          {part.slice(1, -1)}
        </i>
      )
    const s = SUITS.indexOf(part[0]!)
    if (s < 0) return <Ranks key={i}>{part}</Ranks>
    return part.length === 1 ? (
      <SuitIcon key={i} suit={s as Suit} />
    ) : (
      <CardRef key={i} c={parseCard(part)} />
    )
  })
}

/** Renders a string with the tiny markup above. */
export const T = (_props: object, { slots }: Slotted) => <>{rich(textBetween(slots))}</>
