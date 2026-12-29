/** A hand "without two", bid to its limit: what happens when a black jack turns up in the skat? */
import { shallowRef } from 'vue'

import {
  cap,
  contract,
  gameValue,
  matadors,
  parseCards,
  SPADES,
  sortHand,
} from '../../engine/index.ts'
import { Both } from '../both.tsx'
import { Hand } from '../cards.tsx'
import { component } from '../component.ts'
import { glossed } from '../gloss.tsx'
import { rich } from '../rich.tsx'

export const TRAP_HAND = 'HJ SA S10 SK S9 S8 S7 CA C9 D8'
/** What could be lying in the skat. The odds are exact: 231 possible skats, two black jacks among 22 unseen cards. */
export const TRAP_SKATS = [
  { id: 'none', label: 'Two other cards', de: 'Zwei andere Karten', cards: 'HQ D7' },
  { id: 'SJ', label: '♠J', de: 'Pik-Bube', cards: 'SJ D7' },
  { id: 'CJ', label: '♣J', de: 'Kreuz-Bube', cards: 'CJ D7' },
  { id: 'both', label: '♣J and ♠J', de: 'Beide', cards: 'CJ SJ' },
] as const
const TRAP_BIDS = [22, 30, 33] as const

const SCALE = 48
const g = SPADES

export function trapValues(skat: string): { plain: number; schneider: number; text: string } {
  const cards = [...parseCards(TRAP_HAND), ...parseCards(skat)]
  const m = matadors(cards, g)
  return {
    plain: gameValue(cards, contract(g)).value,
    schneider: gameValue(cards, contract(g), { schneider: true }).value,
    text: `${m.with ? 'with' : 'without'} ${m.count}`,
  }
}

export const SkatTrap = component(() => {
  const skat = shallowRef<(typeof TRAP_SKATS)[number]>(TRAP_SKATS[0])
  const bid = shallowRef<number>(33)
  return () => {
    const v = trapValues(skat.value.cards)
    const short = v.plain < bid.value
    const steps = v.plain / 11
    return glossed(
      <div class="table trap">
        <Hand
          cards={sortHand(parseCards(TRAP_HAND), g)}
          size="clamp(58px, 17vw, 84px)"
          align="left"
        />
        <fieldset class="seg" aria-label="Your bid">
          <legend class="cap">
            <Both en="You got the game for" de="Du hast das Spiel bekommen für" side />
          </legend>
          {TRAP_BIDS.map((b) => (
            <button
              type="button"
              key={b}
              class="num"
              aria-pressed={bid.value === b}
              onClick={() => {
                bid.value = b
              }}
            >
              {b}
            </button>
          ))}
        </fieldset>
        <fieldset class="seg" aria-label="Cards in the skat">
          <legend class="cap">
            <Both en="You pick up the skat and find" de="Du nimmst den Skat auf und findest" side />
          </legend>
          {TRAP_SKATS.map((s) => (
            <button
              type="button"
              key={s.id}
              aria-pressed={skat.value.id === s.id}
              onClick={() => {
                skat.value = s
              }}
            >
              <Both en={rich(s.label)} de={s.de} />
            </button>
          ))}
        </fieldset>
        <div class="trap-scale num" aria-hidden="true">
          <span
            class={`trap-value${short ? ' short' : ''}`}
            style={{ width: `${(v.plain / SCALE) * 100}%` }}
          >
            {v.plain}
          </span>
          <span class="trap-bid" style={{ left: `${(bid.value / SCALE) * 100}%` }}>
            bid {bid.value}
          </span>
        </div>
        <p aria-live="polite" class="trap-text">
          <strong>
            {cap(v.text)}, game {steps}: spades are worth {v.plain}.
          </strong>{' '}
          {short
            ? `You promised ${bid.value}. Played as plain spades this is lost, with 61 points and even with 89. ${
                v.schneider >= bid.value
                  ? `Leave the defenders with 30 points or fewer and Schneider lifts it to ${v.schneider}, just enough.`
                  : ''
              }`
            : v.plain > 33
              ? 'Two black jacks turn a hand without two into a hand with three. It happens once in 231 deals.'
              : skat.value.id === 'none'
                ? `Nothing changed, and ${bid.value} is covered.`
                : `The game shrank by a step, but nobody drove you above ${bid.value}. You are safe.`}
        </p>
      </div>,
    )
  }
})
