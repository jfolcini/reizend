/** The table while a deal is running. */
import { type Action, type Card, type GameState, isJack, viewOf } from '../../engine/index.ts'
import { Both } from '../../ui/both.tsx'
import { component } from '../../ui/component.ts'
import { rich } from '../../ui/rich.tsx'
import type { Settings } from '../progress.ts'
import { Answers } from './Answers.tsx'
import {
  Contract,
  Corners,
  Ladder,
  legalNow,
  Middle,
  MyHand,
  moodOf,
  OpenHand,
  Plate,
  Slip,
  SpeechBubble,
  Strip,
  useRefusal,
} from './Board.tsx'
import { useReveal } from './Coach.tsx'
import { DeclareMiddle, type Declaring, SkatBacks, useDeclaration } from './Declare.tsx'
import { Icon } from './icons.tsx'
import { adviceOn, bubblesOf, isChoosing, promptOf, spokenOf, type Task, taskOf } from './moment.ts'
import { type Open, OpenPanel } from './OpenPanel.tsx'
import { justLifted, PushMiddle } from './Push.tsx'
import { Quiz } from './Quiz.tsx'
import { isBad } from './review.ts'
import { aidOf } from './Setup.tsx'
import { type Deal, goalOf, mayKontra, type TableState } from './state.ts'
import type { Table } from './table.ts'

/** The second tap of a double tap must not play another card. */
const DOUBLE_TAP = 280

const isPlaying = (g: GameState): boolean => g.phase === 'play' || g.phase === 'done'

/** What lies between the two regulars and the learner: the trick, the two cards to choose, or the skat. */
function Center({
  s,
  g,
  task,
  d,
}: {
  s: TableState
  g: GameState
  task: Task | null
  d: Declaring
}) {
  if (task === 'push') return <PushMiddle g={g} put={d.put} onTake={d.toggle} />
  if (task === 'declare') return <DeclareMiddle g={g} d={d} T={rich} />
  if (isPlaying(g))
    return (
      <>
        <OpenHand g={g} />
        <Middle s={s} myTurn={task === 'play'} />
      </>
    )
  return (
    <div class="pl-wait0">
      <SkatBacks />
      {g.phase === 'bidding' && <Ladder value={g.bidding.value} />}
    </div>
  )
}

/** Menu, take back, Kontra or the last trick, and the coach. */
const ActionBar = component(
  (props: {
    table: Table
    g: GameState
    task: Task | null
    /** The coach has just complained about a card, so taking it back is what comes to mind. */
    criticized: boolean
    onOpen: (open: Open) => void
    onAct: (a: Action) => void
  }) =>
    () => {
      const { table, g, task, criticized, onOpen, onAct } = props
      return (
        <div class="pl-bar">
          <button
            type="button"
            class="pl-act icon"
            aria-label="Menu"
            onClick={() => onOpen({ what: 'menu' })}
          >
            <Icon name="menu" />
          </button>
          <button
            type="button"
            class={`pl-act${criticized ? ' offer' : ''}`}
            disabled={!table.canTakeBack}
            onClick={() => table.takeBack()}
          >
            <Icon name="back" />
            <Both en="Take back" de="zurück" />
          </button>
          {mayKontra(g) && !table.state.quiz ? (
            <button
              type="button"
              class="pl-act kontra"
              onClick={() => onAct({ type: 'kontra', seat: 0 })}
            >
              <span>
                <b lang="de">Kontra</b> <small>double</small>
              </span>
            </button>
          ) : (
            g.phase === 'play' && (
              <button
                type="button"
                class="pl-act last"
                disabled={g.tricks.length === 0}
                aria-label="Last trick"
                onClick={() => onOpen({ what: 'last' })}
              >
                <Icon name="trick" />
                <Both en="Last trick" de="letzter Stich" />
              </button>
            )
          )}
          <button
            type="button"
            class="pl-act coach"
            disabled={task === null}
            onClick={() => onOpen({ what: 'coach' })}
          >
            <Both en="Coach" de="Trainer" />
          </button>
        </div>
      )
    },
  ['table', 'g', 'task', 'criticized', 'onOpen', 'onAct'],
)

export const Running = component(
  (props: {
    table: Table
    g: GameState
    deal: Deal
    settings: Settings
    /** Names the position. */
    position: string
    open: Open
    onOpen: (open: Open) => void
    onLeave: (() => void) | undefined
  }) => {
    const declaration = useDeclaration(() => props.g)
    const [isRevealed, reveal] = useReveal(() => props.position)
    const [refusal, refuse] = useRefusal(() => props.g)
    let lastTap = 0
    // oxlint-disable-next-line eslint/complexity -- one condition for each thing that may lie on the table
    return () => {
      const { table, g, deal, settings, position, open, onOpen, onLeave } = props
      const s = table.state
      const d = declaration.value
      const refused = refusal.value

      const task = taskOf(s, table.myTurn, d.hand)
      const choosing = isChoosing(task)
      const legal = task === 'play' ? legalNow(g) : null
      const aid = aidOf(settings.tracker, s.prefs.test)
      // The answer to a question of the memory test may be read off.
      const covered = aid === 'test' && (s.quiz?.picked ?? null) === null
      const knows = aid === 'shown' || (aid === 'test' && !covered)
      const spoken = refused || task === 're' ? null : spokenOf(s, settings.coach)

      const act = (a: Action): void => {
        onOpen(null)
        table.act(a)
      }
      const pick = (c: Card): void => {
        const now = Date.now()
        if (now - lastTap < DOUBLE_TAP) return
        lastTap = now
        if (task === 'push' && isJack(c)) refuse(c)
        else if (choosing) {
          // In a hand game nothing is put away, so a tap on a card means nothing.
          if (!d.hand) d.toggle(c)
        } else if (g.phase === 'play') {
          if (!legal) table.hurry()
          else if (legal.includes(c)) act({ type: 'play', card: c })
          else refuse(c)
        }
      }
      const plate = (seat: 1 | 2) => (
        <Plate
          s={s}
          seat={seat}
          mood={moodOf(s, seat)}
          aid={knows}
          onOpen={() => onOpen({ what: 'player', seat })}
        />
      )

      return (
        <>
          <div class={`pl-board ph-${choosing ? 'declare' : g.phase}`}>
            <div class="pl-top">
              {plate(1)}
              <Contract g={g} />
              {plate(2)}
            </div>
            {/* oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- a tap on the table hurries the others along, nothing depends on it; whoever plays with the keyboard can set the speed */}
            <div class="pl-mid" onClick={() => table.hurry()}>
              {!choosing &&
                bubblesOf(s).map((b) => (
                  <SpeechBubble
                    key={b.n}
                    b={b}
                    brief={g.phase === 'play'}
                    onRead={() => table.hush(b.n)}
                    onOpen={(id) => onOpen({ what: 'saying', id, seat: b.seat })}
                  />
                ))}
              <Center s={s} g={g} task={task} d={d} />
              {isPlaying(g) && (
                <Corners s={s} points={aid === 'shown'} onOpen={() => onOpen({ what: 'you' })} />
              )}
              {s.quiz && <Quiz table={table} />}
            </div>
            {isPlaying(g) && aid !== 'hidden' && (
              <Strip
                v={viewOf(g, 0)}
                goal={goalOf(g)}
                covered={covered}
                onOpen={() => onOpen({ what: 'strip' })}
              />
            )}
            {(!choosing || refused) &&
              (spoken ? (
                <Slip
                  review={spoken.review}
                  onWhy={() => onOpen({ what: 'why', move: spoken.id })}
                />
              ) : (
                <Slip text={rich(refused ?? promptOf(g, task))} />
              ))}
            <Answers g={g} task={task} d={d} onAct={act} onPlayOn={() => table.playOn()} />
            <ActionBar
              table={table}
              g={g}
              task={task}
              criticized={isBad(spoken?.review)}
              onOpen={onOpen}
              onAct={act}
            />
            <MyHand
              g={g}
              label="Your cards"
              {...(choosing && d.game !== null ? { game: d.game } : {})}
              onPick={pick}
              legal={task === 'push' ? g.hands[0].filter((c) => !isJack(c)) : legal}
              dealing={deal.log.length === 0 && deal.base.phase === 'bidding'}
              without={choosing ? d.put : []}
              fresh={g.phase === 'declare' && g.declarer === 0 ? g.dealt.skat : justLifted(g)}
            />
          </div>
          <OpenPanel
            open={open}
            onOpen={onOpen}
            table={table}
            g={g}
            game={choosing ? d.game : null}
            settings={settings}
            aid={aid}
            position={position}
            advice={adviceOn(task, s)}
            revealed={isRevealed()}
            onReveal={reveal}
            onAct={act}
            onLeave={onLeave}
          />
        </>
      )
    }
  },
  ['table', 'g', 'deal', 'settings', 'position', 'open', 'onOpen', 'onLeave'],
)
