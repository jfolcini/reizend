/** Labels in both languages: English to read, German to learn. */
import type { VNodeChild } from 'vue'

import { COUNTED, type CountedThing, LABELS, type LabelText } from '../content/labels.ts'
import { SUIT_NAME, SUIT_NAME_DE, type Suit } from '../engine/cards.ts'
import { type Game, NULL, onlyJacks } from '../engine/rules.ts'
import { SuitIcon } from './cards.tsx'
import { component } from './component.ts'
import { useShown } from './gloss.tsx'

interface Layout {
  /** On one line, where there is width but no height. Otherwise the German stands below. */
  side?: boolean
}

const SMALL_WORDS: Readonly<Record<string, string>> = { and: 'und', of: 'von', to: 'bis' }
/** What is left to learn from a label, without its number in front: "6. Grand and Null" → "grand und null". */
const gist = (label: string): string =>
  label
    .toLowerCase()
    .replace(/^(?:level )?\d+(?: of \d+)?[.:] /, '')
    .replace(/\b(?:and|of|to)\b/g, (word) => SMALL_WORDS[word] ?? word)

export const Both = component(
  (props: Layout & { en: VNodeChild; de: string }) => {
    const shown = useShown(() => props.de)
    return () => {
      shown()
      const { en, de, side } = props
      // "Partner", "3 of 7", "Kontra and Re": whoever reads the English has read the German, and once is enough.
      if (typeof en === 'string' && gist(en) === gist(de)) return en
      return (
        <span class={side ? 'duo is-side' : 'duo'}>
          <span>{en}</span>{' '}
          <span class="duo-de" lang="de">
            {de}
          </span>
        </span>
      )
    }
  },
  ['side', 'en', 'de'],
)

/** A label from the common list. */
export const Label = ({ en, side = false }: Layout & { en: LabelText }) => (
  <Both en={en} de={LABELS[en]} side={side} />
)

/** "You 23", "Du": a number with its name. */
export const Count = ({
  of,
  n,
  side = false,
  mark,
}: Layout & { of: LabelText; n: number | '?'; mark?: string }) => (
  <span>
    <Label en={of} side={side} /> <b class={mark}>{n}</b>
  </span>
)

/** "Hand 2 of 5", "Blatt": nobody learns German from the numbers. */
export const Nth = ({
  what,
  n,
  of,
  side = false,
}: Layout & { what: CountedThing; n: number; of: number }) => (
  <Both en={`${what} ${n} of ${of}`} de={COUNTED[what]} side={side} />
)

/** "♣ clubs", "Kreuz". `plain` leaves the symbol in the color of the text, as on buttons. */
export const SuitName = ({
  suit,
  plain = false,
  side = false,
}: Layout & { suit: Suit; plain?: boolean }) => (
  <>
    <SuitIcon suit={suit} plain={plain} silent />{' '}
    <Both en={SUIT_NAME[suit]} de={SUIT_NAME_DE[suit]!} side={side} />
  </>
)

/** "♥ hearts are trumps", "Herz ist Trumpf": the sentence that is said at the table. */
export const TrumpIs = ({ game, side = false }: Layout & { game: Game }) => {
  if (game === NULL) return <Both en="no trumps" de="kein Trumpf" side={side} />
  if (onlyJacks(game))
    return <Both en="only the jacks are trumps" de="nur die Buben sind Trumpf" side={side} />
  return (
    <>
      <SuitIcon suit={game as Suit} />{' '}
      <Both
        en={`${SUIT_NAME[game]} are trumps`}
        de={`${SUIT_NAME_DE[game]} ist Trumpf`}
        side={side}
      />
    </>
  )
}
