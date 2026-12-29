/** The way back from what is shown to the text it was made from. */
import type { JSX } from 'preact'

import { type Card, cardText, SUIT_SYMBOL, type Suit } from '../../src/engine/index.ts'
import { CardRef, Ranks, SuitIcon } from '../../src/ui/cards.tsx'
import { Gloss } from '../../src/ui/gloss.tsx'

export type Piece = string | JSX.Element
export interface Props {
  children?: string | Piece[]
  c?: Card
  suit?: Suit
  within?: string
  at?: number
}

/** Writes down again what `rich` has made of a text. */
export function written(pieces: readonly Piece[]): string {
  return pieces
    .map((x) => {
      if (typeof x === 'string') return x
      const { children = '', c, suit } = x.props as Props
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
        case Ranks:
        case Gloss: {
          return inside
        }
        default: {
          throw new Error(`What is a ${String(x.type)}?`)
        }
      }
    })
    .join('')
}
