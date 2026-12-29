/** Ace and ten are gone and the declarer is out of the suit: go on or leave it? The same cards, with him in either seat. */
import { shallowRef } from 'vue'

import { DEAD_LINES, KONTRA_SPOTS } from '../../content/games/kontra.ts'
import { Label } from '../both.tsx'
import { component } from '../component.ts'
import { rich } from '../rich.tsx'
import { BothWays } from './Spot.tsx'

const SEATS = [
  { name: 'He plays last', spot: KONTRA_SPOTS.deadLast, lines: DEAD_LINES.last },
  { name: 'He plays next', spot: KONTRA_SPOTS.deadNext, lines: DEAD_LINES.next },
] as const

export const DeadSuit = component(() => {
  const k = shallowRef(0)
  return () => {
    const seat = SEATS[k.value]!
    return (
      <div class="table dead">
        <div class="seg" role="group" aria-label="Where does the declarer sit?">
          {SEATS.map(({ name }, i) => (
            <button
              type="button"
              key={name}
              aria-pressed={i === k.value}
              onClick={() => {
                k.value = i
              }}
            >
              <Label en={name} />
            </button>
          ))}
        </div>
        <BothWays
          key={seat.name}
          spot={seat.spot}
          title={rich('Three cards left, ♦A and ♦10 are gone. You two have 40. What do you lead?')}
          lines={seat.lines}
        />
      </div>
    )
  }
})
