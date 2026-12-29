/** Pick a trump suit and watch the eleven trumps line up; the other suits stay below. */
import { shallowRef } from 'vue'

import { type Game, GRAND, SUITS, trumpOrder } from '../../engine/index.ts'
import { Both, SuitName } from '../both.tsx'
import { Hand } from '../cards.tsx'
import { component } from '../component.ts'
import { glossed } from '../gloss.tsx'

export const TrumpLadder = component(
  (props: { start?: Game; grand?: boolean }) => {
    const game = shallowRef<Game>(props.start ?? 0)
    return () => {
      const { grand = false } = props
      const trumps = trumpOrder(game.value)
      return glossed(
        <div class="table">
          <fieldset class="seg" aria-label="Trump suit">
            {[...SUITS].toReversed().map((s) => (
              <button
                type="button"
                key={s}
                aria-pressed={game.value === s}
                onClick={() => {
                  game.value = s
                }}
              >
                <SuitName suit={s} plain />
              </button>
            ))}
            {grand && (
              <button
                type="button"
                aria-pressed={game.value === GRAND}
                onClick={() => {
                  game.value = GRAND
                }}
              >
                Grand
              </button>
            )}
          </fieldset>
          <p class="cap" style={{ margin: '18px 0 8px' }}>
            <Both
              en={`${game.value === GRAND ? 'Four' : 'Eleven'} trumps, highest first`}
              de={`${game.value === GRAND ? 'Vier' : 'Elf'} Trümpfe, der höchste zuerst`}
              side
            />
          </p>
          <Hand cards={trumps} size="clamp(58px, 17vw, 84px)" align="left" />
          <p class="cap" style={{ margin: '18px 0 8px' }}>
            <Both
              en={`${game.value === GRAND ? 'Four' : 'Three'} side suits, seven cards each`}
              de={`${game.value === GRAND ? 'Vier' : 'Drei andere'} Farben, je sieben Karten`}
              side
            />
          </p>
          <div class="sides">
            {[...SUITS]
              .toReversed()
              .filter((s) => s !== game.value)
              .map((s) => (
                <Hand
                  key={s}
                  cards={[6, 5, 4, 3, 2, 1, 0].map((r) => s * 8 + r)}
                  size={46}
                  align="left"
                />
              ))}
          </div>
        </div>,
      )
    }
  },
  ['start', 'grand'],
)
