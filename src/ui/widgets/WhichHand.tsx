/** Two hands nobody would bid with. Which one would you rather hold when everybody passes? */
import { shallowRef } from 'vue'

import { parseCards, RAMSCH, sortHand } from '../../engine/index.ts'
import { Both } from '../both.tsx'
import { Hand } from '../cards.tsx'
import { component } from '../component.ts'
import { useFocusOn } from '../focus.ts'
import { glossed } from '../gloss.tsx'
import { rich } from '../rich.tsx'

export interface PassingHand {
  /** What people call such a hand. */
  name: string
  cards: string
  /** How often it pays for the Ramsch, out of 100 (lab/ramsch-lesson.ts, `examples`). */
  pays: number
}

export const WhichHand = component(
  (props: { hands: readonly [PassingHand, PassingHand]; why: string }) => {
    const picked = shallowRef<number | null>(null)
    const isDone = (): boolean => picked.value !== null
    const answer = useFocusOn<HTMLParagraphElement>(isDone, isDone)
    return () => {
      const { hands, why } = props
      const done = isDone()
      const best = hands[0].pays < hands[1].pays ? 0 : 1
      return glossed(
        <div class="table which">
          <p class="which-q">
            {rich(
              'Everybody says *weg*. At this table that means *Ramsch*: each plays alone, and whoever ends up with the most points pays. Which hand would you rather hold?',
            )}
          </p>
          {hands.map((h, i) => (
            <div key={h.cards} class={`which-hand${done && i === best ? ' is-best' : ''}`}>
              <p class="which-name">{h.name}</p>
              <Hand
                cards={sortHand(parseCards(h.cards), RAMSCH)}
                size="clamp(48px, 14vw, 64px)"
                align="left"
                label={h.name}
              />
              {done ? (
                <p class="which-bar num">
                  <span>
                    <i style={{ width: `${h.pays}%` }} />
                  </span>
                  <span>
                    pays in <b>{h.pays}</b> of 100
                  </span>
                </p>
              ) : (
                <button
                  type="button"
                  class="btn"
                  onClick={() => {
                    picked.value = i
                  }}
                >
                  <Both en="This one" de="Dieses" />
                </button>
              )}
            </div>
          ))}
          {done && (
            <p class="which-why" ref={answer} tabindex={-1}>
              <b>{picked.value === best ? 'Yes.' : 'Most beginners say that.'}</b> {rich(why)}
            </p>
          )}
        </div>,
      )
    }
  },
  ['hands', 'why'],
)
