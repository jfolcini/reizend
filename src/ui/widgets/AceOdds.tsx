/** Will my ace go round? One dot per deal out of a hundred, for every length of the suit. */
import { shallowRef } from 'vue'

import { goesRound, percent } from '../../content/odds.ts'
import { parseCards, SPADES } from '../../engine/index.ts'
import { PlayingCard } from '../cards.tsx'
import { component } from '../component.ts'
import { glossed } from '../gloss.tsx'

export interface AceHolding {
  label: string
  cards: string
  /** How many rounds have to stand up: 1 for the ace alone, 2 for ace and ten. */
  rounds: 1 | 2
  note: string
}

export const ACE_HOLDINGS: readonly AceHolding[] = [
  { label: 'A', cards: 'SA', rounds: 1, note: 'A bare ace is as good as cash.' },
  {
    label: 'A + 1',
    cards: 'SA S8',
    rounds: 1,
    note: 'Still nearly always safe on the first round.',
  },
  { label: 'A + 2', cards: 'SA S9 S8', rounds: 1, note: 'One deal in eleven goes wrong.' },
  {
    label: 'A + 3',
    cards: 'SA SQ S9 S8',
    rounds: 1,
    note: 'Three cards for two opponents: one time out of five somebody has none.',
  },
  {
    label: 'A + 4',
    cards: 'SA SK SQ S9 S8',
    rounds: 1,
    note: 'A coin toss. A long suit outside trumps is a reason to draw trumps first.',
  },
  {
    label: 'A 10',
    cards: 'SA S10',
    rounds: 2,
    note: 'Both cards, one after the other. The ace alone is safe; the ten behind it is good seven times out of ten.',
  },
  {
    label: 'A 10 + 1',
    cards: 'SA S10 S8',
    rounds: 2,
    note: 'With a third card in your hand the ten can be trumped more often than not, unless you draw trumps first.',
  },
]

export const aceChance = (h: AceHolding): number => goesRound(parseCards(h.cards).length, h.rounds)

export const AceOdds = component(() => {
  const k = shallowRef(2)
  return () => {
    const h = ACE_HOLDINGS[k.value]!
    const mine = parseCards(h.cards)
    const p = aceChance(h)
    const n = Math.round(p * 100)
    return glossed(
      <div class="table aceodds">
        <fieldset class="seg" aria-label="What you hold in the suit">
          {ACE_HOLDINGS.map((x, i) => (
            <button
              type="button"
              key={x.label}
              aria-pressed={k.value === i}
              onClick={() => {
                k.value = i
              }}
            >
              {x.label}
            </button>
          ))}
        </fieldset>
        <div
          class="ao-suit"
          role="img"
          aria-label={`You hold ${mine.length} of the seven spades, the others ${7 - mine.length}`}
        >
          <span>
            {mine.map((c) => (
              <PlayingCard key={c} c={c} />
            ))}
          </span>
          <span>
            {Array.from({ length: 7 - mine.length }, (_, i) => (
              <PlayingCard key={`${SPADES}-${i}`} c={null} />
            ))}
          </span>
          <small>yours</small>
          <small>theirs: {7 - mine.length}</small>
        </div>
        <div class="ao-body" aria-live="polite">
          <svg viewBox="0 0 100 100" role="img" aria-label={`${n} of 100 dots are filled`}>
            {Array.from({ length: 100 }, (_, i) => (
              <circle
                key={i}
                cx={5 + (i % 10) * 10}
                cy={5 + Math.floor(i / 10) * 10}
                r="3.7"
                class={i < n ? 'yes' : 'no'}
              />
            ))}
          </svg>
          <p>
            <b class="ao-num num">{percent(p)}</b>
            {h.rounds === 1 ? 'The ace goes round.' : 'Ace and ten both go round.'}
          </p>
          <p class="ao-note">{h.note}</p>
        </div>
      </div>,
    )
  }
})
