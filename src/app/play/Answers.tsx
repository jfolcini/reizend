/** The big buttons for what has to be decided before the first card. */
import type { Action, GameState } from '../../engine/index.ts'
import { component } from '../../ui/component.ts'
import { AuctionButtons, BigButton } from './Auction.tsx'
import { DeclareButton, type Declaring } from './Declare.tsx'
import type { Task } from './moment.ts'
import { PushButton } from './Push.tsx'

export const Answers = component(
  (props: {
    g: GameState
    task: Task | null
    d: Declaring
    onAct: (a: Action) => void
    /** Leaves a Kontra unanswered. */
    onPlayOn: () => void
  }) =>
    () => {
      const { g, task, d, onAct, onPlayOn } = props
      // The buttons of the auction stay in place while the others speak, so that nothing jumps.
      if (g.phase === 'bidding') return <AuctionButtons g={g} onAct={onAct} />
      switch (task) {
        case 'skat': {
          return (
            <div class="pl-bigs">
              <BigButton de="Hand" en="play without it" onClick={() => d.set({ hand: true })} />
              <BigButton
                de="Aufnehmen"
                en="pick up the skat"
                yes
                onClick={() => onAct({ type: 'pickup' })}
              />
            </div>
          )
        }
        case 'declare': {
          return (
            <div class="pl-bigs">
              {d.hand && (
                <BigButton
                  de="Zurück"
                  en="back"
                  onClick={() => d.set({ hand: false, game: null, ouvert: false })}
                />
              )}
              <DeclareButton d={d} onGo={onAct} />
            </div>
          )
        }
        case 'look': {
          return (
            <div class="pl-bigs">
              <BigButton
                de="Schieben"
                en="unseen, counts double"
                onClick={() => onAct({ type: 'shove' })}
              />
              <BigButton
                de="Aufnehmen"
                en="look at the skat"
                yes
                onClick={() => onAct({ type: 'pickup' })}
              />
            </div>
          )
        }
        case 'push': {
          return (
            <div class="pl-bigs">
              <PushButton g={g} put={d.put} onGo={(cards) => onAct({ type: 'push', cards })} />
            </div>
          )
        }
        case 're': {
          return (
            <div class="pl-bigs">
              {/* The usual answer is none, and it is the one that the Enter key should give. */}
              <BigButton de="Weiterspielen" en="play on" yes onClick={onPlayOn} />
              <BigButton de="Re" en="double again" onClick={() => onAct({ type: 're' })} />
            </div>
          )
        }
        default: {
          return null
        }
      }
    },
  ['g', 'task', 'd', 'onAct', 'onPlayOn'],
)
