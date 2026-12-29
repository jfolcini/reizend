/** The auction: what is being asked, and two big answers in both languages. */
import type { VNodeChild } from 'vue'

import {
  type Action,
  type GameState,
  minimumCall,
  POSITION_DE,
  positionOf,
  type Seat,
} from '../../engine/index.ts'
import { component } from '../../ui/component.ts'
import { nameOf } from './people.ts'
import { callDe } from './words.ts'

/** What is going on, in one or two short sentences. Uses the tiny markup of ui/rich.tsx. */
export function auctionText(g: GameState): string {
  const b = g.bidding
  const caller = nameOf(b.caller)
  const listener = nameOf(b.listener)
  const here = `*${POSITION_DE[positionOf(0, g.dealer)]}*`
  const spoken = b.history.some((e) => e.seat === 0)
  if (b.stage === 'fore-alone')
    return b.turn === 0
      ? 'Both have passed. Play for 18, or throw the cards in?'
      : `Nobody has bid. ${nameOf(b.turn)} may still play for 18.`
  if (b.turn === 0) {
    if (b.caller !== 0)
      return `${spoken ? '' : `You sit in ${here} and listen. `}${caller} asks for ${b.value}: yes, or pass?`
    const next = minimumCall(b)
    if (b.value === 0) return `You sit in ${here} and speak, ${listener} listens. ${next}, or pass?`
    return spoken
      ? `${listener} says yes to ${b.value}. On to ${next}, or stop?`
      : `You sit in ${here}. ${listener} is still in at ${b.value}. ${next}, or pass?`
  }
  if (b.history.some((e) => e.seat === 0 && e.kind === 'pass'))
    return `You are out. ${caller} asks ${listener}.`
  if (b.caller === 0) return `You ask ${listener}.`
  if (b.listener === 0) return `You sit in ${here} and listen. ${caller} speaks first.`
  return `${caller} asks ${listener}. You sit in ${here} and get the winner.`
}

export const BigButton = component(
  (props: {
    de: string
    en: VNodeChild
    yes?: boolean
    full?: boolean
    disabled?: boolean
    onClick: () => void
  }) =>
    () => {
      const { de, en, yes, full, disabled, onClick } = props
      return (
        <button
          type="button"
          class={`pl-big${yes ? ' yes' : ''}${full ? ' full' : ''}`}
          disabled={disabled}
          onClick={onClick}
        >
          <b lang="de">{de}</b>
          <span>{en}</span>
        </button>
      )
    },
  ['de', 'en', 'yes', 'full', 'disabled', 'onClick'],
)

export const AuctionButtons = component(
  (props: { g: GameState; onAct: (a: Action) => void }) => () => {
    const { g, onAct } = props
    const b = g.bidding
    const on = b.turn === (0 as Seat) && b.stage !== 'done'
    const next = b.stage === 'fore-alone' ? 18 : minimumCall(b)
    const listens = b.listener === 0 && b.stage !== 'fore-alone'
    return (
      <div class={`pl-bigs${on ? '' : ' off'}`}>
        <BigButton
          de="Weg"
          en={b.stage === 'fore-alone' ? 'throw it in' : 'pass'}
          disabled={!on}
          onClick={() => onAct({ type: 'pass' })}
        />
        {listens ? (
          <BigButton
            de="Ja"
            en={b.value ? `yes to ${b.value}` : 'yes'}
            yes
            disabled={!on}
            onClick={() => onAct({ type: 'hold' })}
          />
        ) : (
          <BigButton
            de={next ? callDe(next) : 'Ja'}
            en={next ? `say ${next}` : ''}
            yes
            disabled={!on || !next}
            onClick={() => next && onAct({ type: 'bid', value: next })}
          />
        )}
      </div>
    )
  },
  ['g', 'onAct'],
)
