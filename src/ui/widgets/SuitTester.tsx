/** Null: hold any cards of one suit and see whether the defenders can break it, and how. */
import { shallowRef } from 'vue'

import { type Card, cardText, nullRank, parseCards, type Suit } from '../../engine/index.ts'
import { PlayingCard, Ranks } from '../cards.tsx'
import { component } from '../component.ts'
import { glossed } from '../gloss.tsx'
import { rich } from '../rich.tsx'

interface SuitRound {
  /** What a defender leads. */
  lead: Card
  /** The best answer: the highest card that still loses, or the lowest one if none does. */
  answer: Card
  taken: boolean
}
export interface SuitCheck {
  safe: boolean
  rounds: SuitRound[]
}

const byNullRank = (a: Card, b: Card): number => nullRank(a) - nullRank(b)

/**
 * The worst case for the declarer: one defender holds every missing card of the suit and leads them from the bottom
 * up, the other one has none and cannot overtake. Whoever survives that survives everything, so one line is enough.
 */
export function checkNullSuit(held: readonly Card[], suit: Suit): SuitCheck {
  const mine = [...held].toSorted(byNullRank)
  const missing = Array.from({ length: 8 }, (_, r) => suit * 8 + r)
    .filter((c) => !held.includes(c))
    .toSorted(byNullRank)
  const rounds: SuitRound[] = []
  for (const lead of missing) {
    if (mine.length === 0) break
    const under = mine.filter((c) => nullRank(c) < nullRank(lead))
    const answer = under.at(-1) ?? mine[0]!
    rounds.push({ lead, answer, taken: under.length === 0 })
    if (under.length === 0) return { safe: false, rounds }
    mine.splice(mine.indexOf(answer), 1)
  }
  return { safe: true, rounds }
}

const SPADES = 2 as Suit
const ORDER = parseCards('SA SK SQ SJ S10 S9 S8 S7')
const PRESETS: [string, string][] = [
  ['7 9 J', 'S7 S9 SJ'],
  ['7 9 Q', 'S7 S9 SQ'],
  ['8', 'S8'],
  ['7 10', 'S7 S10'],
  ['7 8 10 K A', 'S7 S8 S10 SK SA'],
]

const same = (a: readonly Card[], b: readonly Card[]): boolean =>
  a.length === b.length && a.every((c) => b.includes(c))

function verdict(held: readonly Card[], check: SuitCheck): string {
  if (held.length === 0)
    return '**Void.** Nothing can happen to you here, and when spades are led you may throw away a dangerous card from elsewhere.'
  if (held.length === 8) return '**Watertight.** You hold the whole suit. Nobody can lead it.'
  if (check.safe)
    return '**Watertight.** Whatever they lead and however the cards lie, you can go under.'
  const bad = check.rounds.at(-1)!
  const n = check.rounds.length
  if (n === 1)
    return `**A hole.** Nothing you hold is lower than ${cardText(bad.lead)}. If that is led and the other defender has no spade to play over you, the trick is yours.`
  return `**A hole.** It holds for ${n === 2 ? 'one round' : `${n - 1} rounds`}. Then ${cardText(bad.lead)} is led and ${cardText(bad.answer)} is the lowest you have left.`
}

export const SuitTester = component(() => {
  const held = shallowRef<Card[]>(parseCards('S7 S9 SJ'))
  return () => {
    const check = checkNullSuit(held.value, SPADES)
    return glossed(
      <div class="table st">
        <p class="cap">Tap cards to hold them or put them back. Null order, high to low.</p>
        <div class="st-cards" role="group" aria-label="Cards of the suit you hold">
          {ORDER.map((c) => {
            const on = held.value.includes(c)
            return (
              <PlayingCard
                key={c}
                c={c}
                up={on}
                dim={!on}
                pressed={on}
                onClick={() => {
                  held.value = on ? held.value.filter((x) => x !== c) : [...held.value, c]
                }}
              />
            )
          })}
        </div>
        <fieldset class="seg st-presets" aria-label="Examples">
          {PRESETS.map(([label, cards]) => {
            const set = parseCards(cards)
            return (
              <button
                type="button"
                key={label}
                aria-pressed={same(set, held.value)}
                aria-label={`Hold ${label}`}
                onClick={() => {
                  held.value = set
                }}
              >
                <Ranks>{label}</Ranks>
              </button>
            )
          })}
        </fieldset>
        <div class="st-out" aria-live="polite">
          <p>{rich(verdict(held.value, check))}</p>
          {check.rounds.length > 0 && (
            <ol class="st-rounds">
              {check.rounds.map((r) => (
                <li key={r.lead} class={r.taken ? 'bad' : undefined}>
                  <span>
                    They lead <b>{cardText(r.lead)}</b>
                  </span>
                  <span>
                    you play <b>{cardText(r.answer)}</b>
                  </span>
                  <span>{r.taken ? 'caught' : 'under it'}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>,
    )
  }
})
