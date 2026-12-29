/** The same decision from two seats: last to play you know everything, in the middle you have to guess. */
import { shallowRef } from 'vue'

import { type Card, CLUBS, cardText, parseCards, sortHand } from '../../engine/index.ts'
import { Both } from '../both.tsx'
import { Hand } from '../cards.tsx'
import { component } from '../component.ts'
import { glossed } from '../gloss.tsx'
import { rich } from '../rich.tsx'
import { TrickTable } from '../TrickTable.tsx'
import { TrumpChip } from './Spot.tsx'

export const SEAT_HAND = 'CJ CA C8 SA SK H9 H7'
/** Cards the other two still hold when you play last; in the middle ♠8 has not been played yet. */
export const SEAT_OUT = 'HJ CK CQ S10 SQ S9 HA H10 HK HQ DA DQ'
/** Your points before this trick, skat included. */
export const SEAT_HAS = 24

type Where = 'last' | 'middle'
/** Share of all possible layouts in which the game is won, everybody playing with open cards afterwards. */
export const SEAT_WINS: Record<Where, Record<'SK' | 'SA', number>> = {
  last: { SK: 96, SA: 65 },
  middle: { SK: 64, SA: 68 },
}

const TEXT: Record<Where, Record<'SK' | 'SA', string>> = {
  last: {
    SK: 'No risk at all: both cards are on the table and neither beats your king. ♠A stays at home and waits for the ten.',
    SA: 'It wins, but the king could have done that. Now ♠10 is the highest spade and your king will fall to it.',
  },
  middle: {
    SK: 'A gamble. If ♠10 sits behind you, the king is gone, and fourteen points with it. If not, you are as well off as in last seat.',
    SA: 'Safe for this trick, and your king is left behind with ♠10 still out. It costs about as much as it saves.',
  },
}

export const SeatSwitch = component(() => {
  const where = shallowRef<Where>('last')
  const pick = shallowRef<Card | null>(null)
  return () => {
    const [king, ace] = parseCards('SK SA') as [Card, Card]
    const s7 = parseCards('S7')[0]!
    const s8 = parseCards('S8')[0]!
    const last = where.value === 'last'
    const code = pick.value === king ? 'SK' : 'SA'
    const hand = sortHand(parseCards(SEAT_HAND), CLUBS)
    return glossed(
      <div class="table seats">
        <p class="gs-info num">
          <TrumpChip game={CLUBS} />
          <span>
            You have <b>{SEAT_HAS}</b>
          </span>
        </p>
        <div class="seg" role="group" aria-label="Your seat in this trick">
          {(['last', 'middle'] as Where[]).map((w) => (
            <button
              type="button"
              key={w}
              aria-pressed={where.value === w}
              onClick={() => {
                where.value = w
                pick.value = null
              }}
            >
              {w === 'last' ? (
                <Both en="You play last" de="Du sitzt hinten" />
              ) : (
                <Both en="You sit in the middle" de="Du sitzt in der Mitte" />
              )}
            </button>
          ))}
        </div>
        <TrickTable
          cards={[pick.value, last ? s7 : null, last ? s8 : s7]}
          leader={last ? 1 : 2}
          size="clamp(60px, 17vw, 78px)"
        />
        <Hand
          cards={hand}
          size={62}
          align="left"
          onPick={(c) => {
            if (c === king || c === ace) pick.value = c
          }}
          picked={pick.value === null ? [] : [pick.value]}
          dim={hand.filter((c) => c !== king && c !== ace)}
        />
        <div class="seats-foot" aria-live="polite">
          {pick.value === null ? (
            <p>Spades are led and you have to follow. Ace or king?</p>
          ) : (
            <p>
              <strong>
                {rich(cardText(pick.value))}: won in {SEAT_WINS[where.value][code]} of 100 layouts.
              </strong>{' '}
              {rich(TEXT[where.value][code])}
            </p>
          )}
        </div>
      </div>,
    )
  }
})
