/** Four tricks are on the table. One clue after the other, until the six cards of the declarer lie open. */
import { shallowRef } from 'vue'

import { type Card, parseCards, type Seat, type Suit } from '../../engine/index.ts'
import { Both, Label } from '../both.tsx'
import { PlayingCard, SuitIcon } from '../cards.tsx'
import { component } from '../component.ts'
import { glossed } from '../gloss.tsx'
import { rich } from '../rich.tsx'
import { type PlayedTrick, Tags, TrickSheet } from './TrickSheet.tsx'

/** You sit in seat 0, the declarer on your left, your partner on your right. Spades are trumps. */
export const XRAY = {
  game: 2 as Suit,
  declarer: 1 as Seat,
  hands: [
    'SJ S10 S8 CK CQ C9 H8 DK D9 D8',
    'HJ DJ SA SK SQ S9 S7 C10 C8 C7',
    'CJ CA HA HK H9 H7 DA D10 DQ D7',
  ] as const,
  skat: 'H10 HQ',
  tricks: [
    [0, 'D8 S9 D7'],
    [1, 'C7 CA CQ'],
    [2, 'CJ S10 S7'],
    [2, 'HA H8 SA'],
  ] as const satisfies readonly (readonly [Seat, string])[],
}

export interface Clue {
  text: string
  /** Cards to look at. */
  mark: string
  /** A suit the declarer has none of. */
  none?: Suit
  /** Cards that are missing. */
  missing?: string
}

export const CLUES: readonly Clue[] = [
  {
    text: 'Trick 1. You led a diamond, and Left trumped it. **No diamonds** over there.',
    mark: 'D8 S9',
    none: 0,
  },
  { text: 'Trick 4. ♥A was trumped as well. **No hearts** either.', mark: 'HA SA', none: 1 },
  {
    text: 'So Left holds trumps and clubs, nothing else. Trumps first: there are eleven. Five were played, you have two. **Four are missing.**',
    mark: 'S9 CJ S10 S7 SA SJ S8',
    missing: 'HJ DJ SK SQ',
  },
  {
    text: 'Clubs without the jack: seven. Three were played, you have two. **Two are missing.**',
    mark: 'C7 CA CQ CK C9',
    missing: 'C10 C8',
  },
  {
    text: 'Left has six cards, and only these six are left that can be there. So it is **all of them**, and not one can be with your partner or in the skat. From here on you play as if the cards were open.',
    mark: '',
  },
]

const xrayTricks = (): PlayedTrick[] =>
  XRAY.tricks.map(([leader, cards]) => ({ leader, cards: parseCards(cards) }))

const played = new Set<Card>(XRAY.tricks.flatMap(([, cards]) => parseCards(cards)))
/** What is still in hand after the four tricks. */
export const xrayNow = (seat: Seat): Card[] =>
  parseCards(XRAY.hands[seat]).filter((c) => !played.has(c))

export const Xray = component(() => {
  const n = shallowRef(0)
  return () => {
    const clue = n.value > 0 ? CLUES[n.value - 1]! : null
    const seen = CLUES.slice(0, n.value)
    const none = seen.flatMap((c) => (c.none === undefined ? [] : [c.none]))
    const missing = seen.flatMap((c) => (c.missing ? parseCards(c.missing) : []))
    const done = n.value === CLUES.length
    const mark = clue ? parseCards(clue.mark) : []
    const six = xrayNow(XRAY.declarer)
    return glossed(
      <div class="xray">
        <p class="xray-q">
          Spades are trumps, and <b>Left plays alone</b>. After four tricks Left holds six cards.
          Which ones?
        </p>
        <div
          class="xray-slots"
          role="group"
          aria-label={done ? 'The declarer holds' : 'Six cards, face down'}
        >
          {six.map((c) => (
            <PlayingCard key={c} c={done ? c : null} />
          ))}
        </div>
        <p class="xray-say" aria-live="polite">
          {clue
            ? rich(clue.text)
            : 'Everything you need is on the table already: what was led, and who could not follow.'}
        </p>
        <div class="xray-nav">
          <button
            type="button"
            class="btn primary"
            onClick={() => {
              n.value = done ? 0 : n.value + 1
            }}
          >
            {done ? (
              <Both en="Turn them over again" de="Wieder umdrehen" />
            ) : n.value === 0 ? (
              <Both en="First clue" de="Erster Hinweis" />
            ) : (
              <Both en="Next clue" de="Nächster Hinweis" />
            )}
          </button>
          {n.value > 0 && !done && (
            <button
              type="button"
              class="btn"
              onClick={() => {
                n.value = n.value - 1
              }}
            >
              <Label en="Back" />
            </button>
          )}
          <span class="num">
            {n.value} of {CLUES.length}
          </span>
        </div>
        {(none.length > 0 || missing.length > 0) && (
          <div class="xray-notes">
            {none.map((s) => (
              <span key={s} class="xray-no">
                no <SuitIcon suit={s} plain />
              </span>
            ))}
            {missing.length > 0 && !done && (
              <span class="xray-miss">
                missing <Tags cards={missing} label="Missing cards" />
              </span>
            )}
          </div>
        )}
        <TrickSheet tricks={xrayTricks()} declarer={XRAY.declarer} mark={mark} />
        <p class="xray-mine">
          <span>You still hold</span> <Tags cards={xrayNow(0)} mark={mark} label="Your cards" />
        </p>
      </div>,
    )
  }
})
