/** What are the chances that the skat helps? Tap the cards that would, and read off the exact odds. */
import { shallowRef } from 'vue'

import { percent, skatHolds } from '../../content/odds.ts'
import {
  type Card,
  cardText,
  type Game,
  parseCards,
  RANK_LABEL,
  RANK_LABEL_DE,
  type Suit,
  sortHand,
} from '../../engine/index.ts'
import { Both } from '../both.tsx'
import { GermanLetters, Hand, SuitIcon, useCardName } from '../cards.tsx'
import { component } from '../component.ts'
import { glossed } from '../gloss.tsx'

const COLS: readonly Suit[] = [3, 2, 1, 0]
const ROWS = [7, 6, 5, 4, 3, 2, 1, 0]
const BARS = Array.from({ length: 12 }, (_, i) => i + 1)

/** "about two times in three" for a probability. */
export function inWords(p: number): string {
  const FRACTIONS: [number, string][] = [
    [0, 'never'],
    [1 / 11, 'one time in eleven'],
    [1 / 6, 'one time in six'],
    [1 / 4, 'one time in four'],
    [1 / 3, 'one time in three'],
    [2 / 5, 'two times in five'],
    [1 / 2, 'every other time'],
    [3 / 5, 'three times in five'],
    [2 / 3, 'two times in three'],
    [3 / 4, 'three times in four'],
    [4 / 5, 'four times in five'],
    [9 / 10, 'nine times in ten'],
    [1, 'always'],
  ]
  return FRACTIONS.reduce((b, f) => (Math.abs(f[0] - p) < Math.abs(b[0] - p) ? f : b))[1]
}

export interface Preset {
  label: string
  de: string
  cards: string
}

export const SkatOdds = component(
  (props: { hand: string; game: Game; presets: readonly Preset[] }) => {
    const useful = shallowRef<readonly Card[]>(parseCards(props.presets[0]!.cards))
    return () => {
      const { hand, game, presets } = props
      const mine = parseCards(hand)
      const letters = GermanLetters.use() ? RANK_LABEL_DE : RANK_LABEL
      const nameOf = useCardName()
      const n = useful.value.length
      const one = skatHolds(n, 1)
      const two = skatHolds(n, 2)
      const same = (p: Preset): boolean => {
        const cards = parseCards(p.cards)
        return cards.length === n && cards.every((c) => useful.value.includes(c))
      }
      return glossed(
        <div class="table odds">
          <div class="odds-hand">
            <Hand
              cards={sortHand(mine, game)}
              size="clamp(54px, 16vw, 78px)"
              align="left"
              label="your ten cards"
            />
            <p class="cap">
              Your ten cards. The skat is two of the other 22. Which of them would help? Tap them,
              or start with one of these:
            </p>
            <fieldset class="seg" aria-label="Useful cards">
              {presets.map((p) => (
                <button
                  type="button"
                  key={p.label}
                  aria-pressed={same(p)}
                  onClick={() => {
                    useful.value = parseCards(p.cards)
                  }}
                >
                  <Both en={p.label} de={p.de} />
                </button>
              ))}
            </fieldset>
          </div>
          <div class="odds-grid">
            {COLS.map((s) => (
              <span key={s} class="odds-col">
                <SuitIcon suit={s} plain />
              </span>
            ))}
            {ROWS.map((r) =>
              COLS.map((s) => {
                const c = s * 8 + r
                if (mine.includes(c))
                  return (
                    <span key={c} class="odds-mine">
                      yours
                    </span>
                  )
                const on = useful.value.includes(c)
                return (
                  <button
                    type="button"
                    key={c}
                    class="odds-card"
                    aria-pressed={on}
                    aria-label={nameOf(c)}
                    onClick={() => {
                      useful.value = on ? useful.value.filter((x) => x !== c) : [...useful.value, c]
                    }}
                  >
                    <SuitIcon suit={s} plain />
                    {letters[r]}
                  </button>
                )
              }),
            )}
          </div>
          <div class="odds-out">
            <div class="odds-result num" aria-live="polite">
              <p>
                <b>{percent(one)}</b>
                <span>
                  at least one of your {n} card{n === 1 ? '' : 's'} is in the skat, {inWords(one)}
                </span>
              </p>
              <p>
                <b class="small">{percent(two)}</b>
                <span>both cards in the skat are useful</span>
              </p>
            </div>
            <div class="odds-bars num" role="img" aria-label={chartText}>
              {BARS.map((k) => (
                <span key={k} class={k === n ? 'now' : ''}>
                  <i style={{ height: `${skatHolds(k, 1) * 100}px` }} />
                  <small>{Math.round(skatHolds(k, 1) * 100)}</small>
                  <em>{k}</em>
                </span>
              ))}
            </div>
            <p class="cap">
              Number of useful cards, and the chance in percent that at least one of them is in the
              skat. Exact.
            </p>
          </div>
          <p class="vh">
            Marked as useful: {useful.value.map((c) => cardText(c)).join(' ') || 'none'}
          </p>
        </div>,
      )
    }
  },
  ['hand', 'game', 'presets'],
)

const chartText = `Chance of at least one useful card in the skat: ${BARS.map((k) => `${k} cards ${percent(skatHolds(k, 1), 0)}`).join(', ')}.`
