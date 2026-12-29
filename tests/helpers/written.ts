/** The way back from what is shown to the text it was made from. */
import type { VNode } from 'vue'

import { type Card, cardText, SUIT_SYMBOL, type Suit } from '../../src/engine/index.ts'
import { CardRef, Ranks, SuitIcon } from '../../src/ui/cards.tsx'
import { Gloss } from '../../src/ui/gloss.tsx'

export type Piece = string | VNode
/** What a card, a suit or a German word is told. */
export interface Props {
  c?: Card
  suit?: Suit
  text?: string
  within?: string
  at?: number
}

/** What stands between the tags. A component is given it as a function. */
const between = ({ children }: VNode): string | Piece[] =>
  (children && typeof children === 'object' && 'default' in children
    ? (children['default'] as () => Piece[])()
    : (children ?? '')) as string | Piece[]

/** Writes down again what `rich` has made of a text. */
export function written(pieces: readonly Piece[]): string {
  return pieces
    .map((x) => {
      if (typeof x === 'string') return x
      const { text = '', c, suit } = (x.props ?? {}) as Props
      const children = between(x)
      const inside = typeof children === 'string' ? children : written(children)
      switch (x.type) {
        case 'strong': {
          return `**${inside}**`
        }
        case 'i': {
          return `*${inside}*`
        }
        case SuitIcon: {
          return SUIT_SYMBOL[suit!]
        }
        case CardRef: {
          return cardText(c!)
        }
        case Ranks: {
          return inside
        }
        case Gloss: {
          return text
        }
        default: {
          throw new Error(`What is ${JSON.stringify(x.props)} made of?`)
        }
      }
    })
    .join('')
}
