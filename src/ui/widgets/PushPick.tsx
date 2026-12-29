/** Schieberamsch: twelve cards and four pairs to hand on. What each of them leads to was played out. */
import { computed, shallowRef } from 'vue'

import data from '../../../data/lab/ramsch-hands.json' with { type: 'json' }
import { cardText, parseCards, per100, RAMSCH, sortHand } from '../../engine/index.ts'
import { Label, Nth } from '../both.tsx'
import { Hand } from '../cards.tsx'
import { component } from '../component.ts'
import { useFocusOn } from '../focus.ts'
import { Scope } from '../gloss.tsx'
import { rich } from '../rich.tsx'

export interface PushChoice {
  pair: string
  /** How often you pay in the end, out of 100. */
  pays: number
}
export const PUSHES: readonly { cards: string; deals: number; choices: readonly PushChoice[] }[] =
  data.pairs.map((h) => ({
    cards: h.cards,
    deals: h.deals,
    choices: h.choices.map((c) => ({ pair: c.pair, pays: per100(c.pays) })),
  }))

/** So close to the best that nobody could tell the difference; the error of each number is about four. */
export const CLOSE = 5
export const bestPush = (choices: readonly PushChoice[]): number =>
  Math.min(...choices.map((c) => c.pays))
const both = (pair: string): string =>
  sortHand(parseCards(pair), RAMSCH)
    .map((c) => cardText(c))
    .join(' ')

/** `why` is said after the choice, whatever it was: one text per hand. */
export const PushPick = component(
  (props: { why: readonly string[] }) => {
    const k = shallowRef(0)
    const said = shallowRef<string | null>(null)
    const cards = computed(() => sortHand(parseCards(PUSHES[k.value]!.cards), RAMSCH))
    const head = useFocusOn<HTMLParagraphElement>(
      () => k.value,
      () => true,
      true,
    )
    const onward = useFocusOn<HTMLButtonElement>(
      () => `${k.value}/${said.value}`,
      () => said.value !== null,
    )
    return () => {
      const { why } = props
      const h = PUSHES[k.value]!
      const best = bestPush(h.choices)
      const mine = h.choices.find((c) => c.pair === said.value)
      const good = mine !== undefined && mine.pays - best <= CLOSE
      return (
        <Scope class="quiz pushpick" page={k.value}>
          <p class="count num">
            <Nth what="Hand" n={k.value + 1} of={PUSHES.length} side />
          </p>
          <p class="q" ref={head} tabindex={-1}>
            You are in forehand and have looked at the skat. Which two cards do you hand on?
          </p>
          <div class="cards">
            <Hand cards={cards.value} size={62} align="left" label="your twelve cards" />
          </div>
          {mine === undefined ? (
            <div class="pushpick-nav">
              {h.choices.map((c) => (
                <button
                  type="button"
                  class="btn"
                  key={c.pair}
                  onClick={() => {
                    said.value = c.pair
                  }}
                >
                  {rich(both(c.pair))}
                </button>
              ))}
            </div>
          ) : (
            <>
              <p class="cap pushpick-cap">How often you pay in the end, out of 100:</p>
              <ul
                class="bars num"
                style={{ '--label': '4.6rem' }}
                aria-label="How often you pay, out of 100"
              >
                {h.choices.map((c) => (
                  <li key={c.pair} class={c.pays - best > CLOSE ? 'low' : undefined}>
                    <span>{rich(both(c.pair))}</span>
                    <span class="track">
                      <span class="fill" style={{ width: `${c.pays * 0.8}%` }} />
                      <span class="val">{c.pays}</span>
                    </span>
                  </li>
                ))}
              </ul>
              <p class="fb" aria-live="polite">
                <b class={good ? '' : 'no'}>
                  <Label en={good ? 'Yes.' : 'Not the best.'} side />
                </b>{' '}
                {rich(why[k.value] ?? '')}
              </p>
              <button
                type="button"
                class="btn primary next"
                ref={onward}
                onClick={() => {
                  said.value = null
                  k.value = (k.value + 1) % PUSHES.length
                }}
              >
                <Label en={k.value + 1 < PUSHES.length ? 'Next hand' : 'From the start'} />
              </button>
            </>
          )}
          <p class="cap say-it-source">
            Each pair was handed on in the same {h.deals} deals, played by three computer players.
            The error is about four.
          </p>
        </Scope>
      )
    }
  },
  ['why'],
)
