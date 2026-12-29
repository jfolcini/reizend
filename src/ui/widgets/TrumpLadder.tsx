/** Pick a trump suit and watch the eleven trumps line up; the other suits stay below. */
import { useState } from 'preact/hooks'

import { type Game, GRAND, SUITS, trumpOrder } from '../../engine/index.ts'
import { Both, SuitName } from '../both.tsx'
import { Hand } from '../cards.tsx'
import { glossed } from '../gloss.tsx'

export function TrumpLadder({ start = 0, grand = false }: { start?: Game; grand?: boolean }) {
  const [game, setGame] = useState<Game>(start)
  const trumps = trumpOrder(game)
  return glossed(
    <div class="table">
      <fieldset class="seg" aria-label="Trump suit">
        {[...SUITS].toReversed().map((s) => (
          <button type="button" key={s} aria-pressed={game === s} onClick={() => setGame(s)}>
            <SuitName suit={s} plain />
          </button>
        ))}
        {grand && (
          <button type="button" aria-pressed={game === GRAND} onClick={() => setGame(GRAND)}>
            Grand
          </button>
        )}
      </fieldset>
      <p class="cap" style={{ margin: '18px 0 8px' }}>
        <Both
          en={`${game === GRAND ? 'Four' : 'Eleven'} trumps, highest first`}
          de={`${game === GRAND ? 'Vier' : 'Elf'} Trümpfe, der höchste zuerst`}
          side
        />
      </p>
      <Hand cards={trumps} size="clamp(58px, 17vw, 84px)" align="left" />
      <p class="cap" style={{ margin: '18px 0 8px' }}>
        <Both
          en={`${game === GRAND ? 'Four' : 'Three'} side suits, seven cards each`}
          de={`${game === GRAND ? 'Vier' : 'Drei andere'} Farben, je sieben Karten`}
          side
        />
      </p>
      <div class="sides">
        {[...SUITS]
          .toReversed()
          .filter((s) => s !== game)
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
