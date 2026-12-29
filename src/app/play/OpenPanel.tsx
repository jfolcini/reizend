/** Whatever has been opened over the table. */
import type { VNodeChild } from 'vue'

import { type Action, type Game, type GameState, GRAND, type Seat } from '../../engine/index.ts'
import { Both } from '../../ui/both.tsx'
import { component } from '../../ui/component.ts'
import type { Settings } from '../progress.ts'
import { CoachBody, TakeOver } from './Coach.tsx'
import { MissedChance, MoveDetail } from './MoveDetail.tsx'
import { Panel } from './Panel.tsx'
import {
  LastTrickBody,
  MenuBody,
  PlayerBody,
  SayingBody,
  ScoreSheet,
  StripHelp,
  YouBody,
} from './Panels.tsx'
import { PEOPLE, type Regular } from './people.ts'
import type { Aid } from './Setup.tsx'
import type { Advice } from './state.ts'
import type { Table } from './table.ts'

export type Open =
  | { what: 'coach' | 'menu' | 'sheet' | 'last' | 'strip' | 'you' }
  | { what: 'why'; move: number }
  | { what: 'player'; seat: Regular }
  | { what: 'saying'; id: string; seat: Seat }
  | null

/** Panels that are about one position and close when it has gone. */
export const isOfTheMoment = (open: Open): boolean =>
  open?.what === 'coach' || open?.what === 'last' || open?.what === 'why'

interface OpenPanelProps {
  open: Open
  onOpen: (open: Open) => void
  table: Table
  g: GameState
  /** The game the learner has picked while naming it. */
  game: Game | null
  settings: Settings
  aid: Aid
  /** Names the position. */
  position: string
  advice: Advice | null
  revealed: boolean
  onReveal: () => void
  onAct: (a: Action) => void
  onLeave: (() => void) | undefined
}

export const OpenPanel = component(
  (p: OpenPanelProps) => () => {
    const { open, onOpen, table, g } = p
    const s = table.state
    const close = (): void => onOpen(null)
    const panel = (title: string, de: string | undefined, body: VNodeChild, foot?: VNodeChild) => (
      // A panel that follows another is a new one: it takes the focus and says its name.
      <Panel key={title} title={title} {...(de ? { de } : {})} onClose={close} foot={foot}>
        {body}
      </Panel>
    )
    switch (open?.what) {
      case 'coach': {
        return panel(
          'Coach',
          'der Trainer',
          <CoachBody
            g={g}
            game={p.game}
            position={p.position}
            advice={p.advice}
            doubling={s.doubling}
            open={p.revealed}
            onOpen={p.onReveal}
          />,
          p.revealed && p.advice && (
            <TakeOver g={g} advice={p.advice} doubling={s.doubling} onAct={p.onAct} />
          ),
        )
      }
      case 'why': {
        const move = s.deal?.moves.find((m) => m.id === open.move)
        if (!s.deal || !move) return null
        return panel(
          'Your last decision',
          'deine letzte Entscheidung',
          <>
            {s.deal.moves.find((m) => m.action.type === 'play') === move && (
              <MissedChance d={s.deal} g={g} />
            )}
            <MoveDetail d={s.deal} m={move} />
          </>,
          <button
            type="button"
            class="btn primary"
            onClick={() => {
              close()
              table.rewind(move.id)
            }}
          >
            <Both side en="Take back and try again" de="zurücknehmen" />
          </button>,
        )
      }
      case 'menu': {
        return panel(
          'At the table',
          'am Tisch',
          <MenuBody
            table={table}
            settings={p.settings}
            onSheet={() => onOpen({ what: 'sheet' })}
            onDone={close}
            onLeave={p.onLeave}
          />,
        )
      }
      case 'sheet': {
        return panel('Score sheet', 'Spielliste', <ScoreSheet rows={s.sheet} />)
      }
      case 'last': {
        return panel('The last trick', 'der letzte Stich', <LastTrickBody g={g} />)
      }
      case 'player': {
        return panel(
          PEOPLE[open.seat].name,
          undefined,
          <PlayerBody g={g} seat={open.seat} voids={p.aid === 'shown'} />,
        )
      }
      case 'you': {
        return panel('You', 'du', <YouBody g={g} skipped={!!s.deal?.skip} />)
      }
      case 'saying': {
        return panel('What they say', 'die Sprüche', <SayingBody id={open.id} seat={open.seat} />)
      }
      case 'strip': {
        return panel(
          'Memory aid',
          'die Merkhilfe',
          <StripHelp aid={p.aid} game={g.contract?.game ?? GRAND} />,
        )
      }
      default: {
        return null
      }
    }
  },
  [
    'open',
    'onOpen',
    'table',
    'g',
    'game',
    'settings',
    'aid',
    'position',
    'advice',
    'revealed',
    'onReveal',
    'onAct',
    'onLeave',
  ],
)
