/** The counter-suit signal in a Grand: read your partner's discard, then send one yourself. */
import { shallowRef } from 'vue'

import {
  cardText,
  parseCard,
  parseCards,
  SUIT_NAME,
  SUIT_SYMBOL,
  type Suit,
} from '../../engine/index.ts'
import { Both, Label, SuitName } from '../both.tsx'
import { Hand, TrickRow } from '../cards.tsx'
import { component } from '../component.ts'
import { useFocusOn } from '../focus.ts'
import { glossed } from '../gloss.tsx'
import { rich } from '../rich.tsx'

/** The other suit of the same color: ♦ and ♥, ♠ and ♣. */
export const counterSuit = (s: Suit): Suit => (s ^ 1) as Suit

export interface SignalRound {
  kind: 'read' | 'send'
  /** Declarer's card and your card; for "read" also the partner's discard. */
  declarer: string
  mine?: string
  thrown?: string
  /** For "send": what you hold. */
  hand?: string
  /** For "send": the suit you would like to see. */
  want?: Suit
}

export const SIGNAL_ROUNDS: readonly SignalRound[] = [
  { kind: 'read', declarer: 'SA', mine: 'S8', thrown: 'D9' },
  { kind: 'read', declarer: 'HA', mine: 'H9', thrown: 'S7' },
  { kind: 'send', declarer: 'SK', hand: 'HA H10 H8 D9 D7 C8', want: 1 },
  { kind: 'send', declarer: 'HK', hand: 'CA CK C7 S9 S8 DQ', want: 3 },
]

export const signalAnswer = (r: SignalRound): Suit =>
  r.kind === 'read' ? counterSuit((parseCard(r.thrown!) >> 3) as Suit) : counterSuit(r.want!)

const SUITS: readonly Suit[] = [3, 2, 1, 0]

function reply(r: SignalRound, s: Suit): string {
  const right = signalAnswer(r)
  const running = (parseCard(r.declarer) >> 3) as Suit
  if (r.kind === 'read') {
    const t = parseCard(r.thrown!)
    if (s === right)
      return `**Yes.** ${cardText(t)} asks for the other ${right < 2 ? 'red' : 'black'} suit. Lead ${SUIT_SYMBOL[right]} and hope for the ace.`
    if (s === running) return `**No.** ${SUIT_SYMBOL[s]} is the suit the declarer is running.`
    if (s === t >> 3)
      return '**No.** That is what the card says in everyday life. In the counter-suit code the suit that is thrown is the one not wanted.'
    return `**No.** Same color, other suit: ${cardText(t)} points to ${SUIT_SYMBOL[right]}.`
  }
  if (s === right)
    return `**Yes.** A small ${SUIT_SYMBOL[s]} says: please lead ${SUIT_SYMBOL[r.want!]}. And you did not need it anyway.`
  if (s === r.want) return '**No.** You would throw away the very cards you want to win with.'
  if (s === running) return '**No.** You have none. If you had, you would have to follow.'
  return `**No.** ${SUIT_SYMBOL[s]} asks for ${SUIT_SYMBOL[counterSuit(s)]}. You want ${SUIT_SYMBOL[r.want!]}.`
}

export const CounterSuit = component(() => {
  const i = shallowRef(0)
  const picked = shallowRef<Suit | null>(null)
  const head = useFocusOn<HTMLParagraphElement>(
    () => i.value,
    () => true,
    true,
  )
  return () => {
    const r = SIGNAL_ROUNDS[i.value]!
    const right = signalAnswer(r)
    return glossed(
      <div class="table cs">
        <p class="cap num" ref={head} tabindex={-1}>
          <Both
            en={`${r.kind === 'read' ? 'Your partner speaks' : 'Your turn to speak'}, ${i.value + 1} of ${SIGNAL_ROUNDS.length}`}
            de={r.kind === 'read' ? 'Dein Partner spricht' : 'Jetzt sprichst du'}
            side
          />
        </p>
        {r.kind === 'read' ? (
          <TrickRow
            slots={[
              { c: parseCard(r.declarer), who: <Label en="declarer" /> },
              { c: parseCard(r.mine!), who: <Both en="you" de="du" /> },
              { c: parseCard(r.thrown!), who: <Label en="partner" /> },
            ]}
            size="clamp(66px, 19vw, 84px)"
          />
        ) : (
          <div class="cs-send">
            <TrickRow
              slots={[{ c: parseCard(r.declarer), who: <Label en="declarer" /> }]}
              size="clamp(58px, 17vw, 76px)"
            />
            <Hand
              cards={parseCards(r.hand!)}
              size="clamp(58px, 17vw, 76px)"
              align="left"
              label="Your hand"
            />
          </div>
        )}
        <p class="cs-q">
          {r.kind === 'read'
            ? 'Your partner cannot follow and throws this card first. You win the next trick. What do you lead?'
            : `You cannot follow and would love to see ${SUIT_NAME[r.want!]}. Which suit do you throw?`}
        </p>
        <fieldset class="seg" aria-label="Choose a suit">
          {SUITS.map((s) => (
            <button
              type="button"
              key={s}
              aria-pressed={picked.value === s}
              onClick={() => {
                picked.value = s
              }}
            >
              <SuitName suit={s} plain />
            </button>
          ))}
        </fieldset>
        <div class="cs-out" aria-live="polite">
          {picked.value !== null && <p>{rich(reply(r, picked.value))}</p>}
          {picked.value === right && (
            <button
              type="button"
              class="btn primary"
              onClick={() => {
                i.value = (i.value + 1) % SIGNAL_ROUNDS.length
                picked.value = null
              }}
            >
              <Label en={i.value + 1 < SIGNAL_ROUNDS.length ? 'Next' : 'From the start'} />
            </button>
          )}
        </div>
      </div>,
    )
  }
})
