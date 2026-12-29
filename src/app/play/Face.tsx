/** Portraits, and cards that nobody can tap. */
import type { Card } from '../../engine/index.ts'
import { CardFace, useCardName } from '../../ui/cards.tsx'
import { component, type Slotted } from '../../ui/component.ts'
import type { Regular } from './people.ts'
import { Bust, type Mood } from './Regulars.tsx'

export const Portrait = ({ seat, mood = 'calm' }: { seat: Regular; mood?: Mood }) => (
  <Bust seat={seat} mood={mood} label={false} />
)

/** A card that lies somewhere and is not a button. */
export const StillCard = component(
  (props: { c: Card; class?: string }, { slots }: Slotted) =>
    () => {
      const { c, class: k } = props
      return (
        <span class={`card${k ? ` ${k}` : ''}`} role="img" aria-label={useCardName()(c)}>
          <CardFace c={c} />
          {slots.default?.()}
        </span>
      )
    },
  ['c', 'class'],
)
