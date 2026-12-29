/** Opening lead: the same thirty cards, once with the declarer right after you and once with him last. */
import { shallowRef } from 'vue'

import { LEAD_CHOICES, LEAD_DEAL, type LeadLine } from '../../content/games/kontra.ts'
import type { LabelText } from '../../content/labels.ts'
import {
  type Card,
  cardText,
  HEARTS,
  parseCards,
  trickPoints,
  winningIndex,
} from '../../engine/index.ts'
import { Both, Label } from '../both.tsx'
import { Hand, PlayingCard } from '../cards.tsx'
import { component } from '../component.ts'
import { glossed } from '../gloss.tsx'
import { rich } from '../rich.tsx'
import { TrumpChip } from './Spot.tsx'

export type LeadSeat = 'next' | 'last'
/** Who plays when: you lead, then either the declarer or your partner. */
export const ORDER: Record<LeadSeat, readonly [LabelText, LabelText, LabelText]> = {
  next: ['You', 'Declarer', 'Partner'],
  last: ['You', 'Partner', 'Declarer'],
}

export interface LeadOutcome {
  cards: Card[]
  winner: number
  points: number
  /** True if the first trick goes to the defenders. */
  ours: boolean
}

export function leadOutcome(led: Card, l: LeadLine, seat: LeadSeat): LeadOutcome {
  const cards = [led, ...parseCards(l.answers)]
  const winner = winningIndex(cards, HEARTS)
  return { cards, winner, points: trickPoints(cards), ours: ORDER[seat][winner] !== 'Declarer' }
}

const YOURS = parseCards(LEAD_DEAL.you)

function Panel({
  seat,
  led,
  line,
}: {
  seat: LeadSeat
  led: Card | null
  line: LeadLine | undefined
}) {
  const o = led !== null && line ? leadOutcome(led, line, seat) : null
  return glossed(
    <div class="lbs-panel">
      <h2>
        {seat === 'next' ? (
          <Both en="The declarer plays next" de="Der Alleinspieler kommt als Nächster" />
        ) : (
          <Both en="The declarer plays last" de="Der Alleinspieler kommt zuletzt" />
        )}
      </h2>
      <div class="trick lbs-trick">
        {ORDER[seat].map((who, i) => (
          <figure key={who}>
            {o ? (
              <PlayingCard c={o.cards[i]!} win={o.winner === i} dim={o.winner !== i} />
            ) : (
              <span class="lbs-empty">{i + 1}</span>
            )}
            <figcaption class={who === 'Declarer' ? 'foe' : ''}>
              <Label en={who} />
            </figcaption>
          </figure>
        ))}
      </div>
      {line && o && (
        <>
          <p>
            <strong>
              {o.points === 0
                ? 'An empty trick.'
                : `${o.points} for ${o.ours ? 'you two' : 'him'}.`}
            </strong>{' '}
            {rich(line.text)}
          </p>
          <p class={`lbs-end num${line.ours >= 60 ? ' won' : ''}`}>
            In the end <b>{line.ours}</b> for you two:{' '}
            {line.ours >= 60 ? 'he is beaten.' : 'he makes it.'}
          </p>
        </>
      )}
    </div>,
  )
}

export const LeadBySeat = component(() => {
  const led = shallowRef<Card | null>(null)
  return () => {
    const choice = LEAD_CHOICES.find(
      (x) => led.value !== null && parseCards(x.cards).includes(led.value),
    )
    return glossed(
      <div class="table lbs">
        <p class="lbs-head">
          <TrumpChip game={HEARTS} />
        </p>
        <Hand
          cards={YOURS}
          size="clamp(54px, 16vw, 76px)"
          align="left"
          onPick={(next) => {
            led.value = next
          }}
          picked={led.value === null ? [] : [led.value]}
          label="your ten cards, tap the one you would lead"
        />
        <p class="lbs-ask">
          {led.value !== null && choice ? (
            <>You lead {rich(`${cardText(led.value)}, ${choice.kind}`)}. Same cards, two seats:</>
          ) : (
            <strong>You defend and lead. Tap the card you would play.</strong>
          )}
        </p>
        <div class="lbs-panels" aria-live="polite">
          <Panel seat="next" led={led.value} line={choice?.next} />
          <Panel seat="last" led={led.value} line={choice?.last} />
        </div>
      </div>,
    )
  }
})
