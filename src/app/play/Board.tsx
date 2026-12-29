/** The table while a deal is running: both regulars, the middle, the memory aid, the coach's slip and your hand. */
import { computed, type ShallowRef, shallowRef, type VNodeChild, watch } from 'vue'

import type { MoveReview } from '../../coach/index.ts'
import { isSaying, saying } from '../../content/sayings.ts'
import {
  BIDS,
  type Card,
  GAME_NAME_DE,
  type Game,
  type GameState,
  GRAND,
  knowledge,
  kontraFactor,
  leadOf,
  legalCards,
  mySideHas,
  NULL,
  onlyJacks,
  POSITION_DE,
  pointsOf,
  positionOf,
  RAMSCH,
  type Seat,
  SUITS,
  type Suit,
  seatTally,
  sortHand,
  TRUMP,
  toAct,
  type View,
  viewOf,
  whyIllegal,
} from '../../engine/index.ts'
import { Both } from '../../ui/both.tsx'
import { Hand, SuitIcon, useCardName, CardFace } from '../../ui/cards.tsx'
import { component, whenDrawn } from '../../ui/component.ts'
import { Scope } from '../../ui/gloss.tsx'
import { rich } from '../../ui/rich.tsx'
import { useRoving } from '../../ui/roving.ts'
import { Fulls, NoneLeft } from '../seen.tsx'
import { handRows } from './cards-in-hand.ts'
import { Portrait, StillCard } from './Face.tsx'
import { Icon } from './icons.tsx'
import { PEOPLE, type Regular } from './people.ts'
import type { Mood } from './Regulars.tsx'
import { wordFor, wordForDe } from './review.ts'
import type { Bubble, TableState } from './state.ts'
import { gameEn } from './words.ts'

// -- the regulars -------------------------------------------------------------------------------------------

/** In a Ramsch everybody counts for himself, so the points stand beside the names. */
function OwnPoints({ g, seat }: { g: GameState; seat: Seat }) {
  if (!g.ramsch || g.phase === 'push') return null
  const { points } = seatTally(g.tricks)
  const most = points[seat] > 0 && points[seat] === Math.max(...points)
  return (
    <span
      class={`pl-own num${most ? ' most' : ''}`}
      role="img"
      aria-label={`${points[seat]} points`}
    >
      {points[seat]}
    </span>
  )
}

/** The one who plays against the two others. */
const Alone = () => (
  <span class="pl-alone">
    <Both side en="alone" de="allein" />
  </span>
)

export const Plate = component(
  (props: {
    s: TableState
    seat: Regular
    mood: Mood
    /** Show what the memory aid knows about this player. */
    aid: boolean
    onOpen: () => void
  }) =>
    () => {
      const { s, seat, mood, aid, onOpen } = props
      const g = s.game!
      const turn = s.thinking === seat
      const settled = g.declarer !== null && g.phase !== 'bidding'
      const alone = settled && g.declarer === seat
      const partner = settled && !alone && g.declarer !== 0
      const doubled = g.kontra?.by === seat ? 'Kontra' : alone && g.kontra?.re ? 'Re' : null
      const seatDe = POSITION_DE[positionOf(seat, g.dealer)]
      return (
        <button
          type="button"
          class={`pl-plate p${seat}${turn ? ' turn' : ''}`}
          onClick={onOpen}
          aria-label={`${PEOPLE[seat].name}, ${positionOf(seat, g.dealer)}${alone ? ', plays alone' : partner ? ', plays with you' : ''}. What do I know?`}
        >
          <span class="pl-photo">
            <Portrait seat={seat} mood={mood} />
            {alone && <Alone />}
            {partner && (
              <span class="pl-alone with">
                <Both side en="with you" de="mit dir" />
              </span>
            )}
            {aid && <OwnPoints g={g} seat={seat} />}
            {turn && <span class="pl-dots" aria-hidden="true" />}
          </span>
          <span class="pl-who">
            <b>{PEOPLE[seat].name}</b>
            <span lang="de">{doubled ?? seatDe}</span>
            {aid && <NoneLeft v={viewOf(g, 0)} seat={seat} />}
          </span>
        </button>
      )
    },
  ['s', 'seat', 'mood', 'aid', 'onOpen'],
)

export function moodOf(s: TableState, seat: Regular): Mood {
  const b = s.bubbles[seat]
  if (b?.say) return 'talk'
  const t = s.done
  const g = s.game!
  if (!t || t.points < 15) return 'calm'
  // In a Ramsch nobody wants a fat trick.
  if (g.ramsch) return t.winner === seat ? 'sour' : 'glad'
  return (t.winner === g.declarer) === (seat === g.declarer) ? 'glad' : 'sour'
}

export const SpeechBubble = component(
  (props: {
    b: Bubble
    /** An announcement during play: it steps out of the way of the cards after a moment. */
    brief: boolean
    /** The saying has been up long enough. */
    onRead: () => void
    onOpen: (id: string) => void
  }) => {
    const words = computed(() => (props.b.say ? saying(props.b.say) : null))
    whenDrawn([words, () => props.brief], (clean) => {
      const say = words.value
      if (!say && !props.brief) return
      const ms = say ? 3200 + (say.de.length + say.en.length) * 55 : 2600
      const t = setTimeout(() => props.onRead(), ms)
      clean(() => clearTimeout(t))
    })
    return () => {
      const { b, brief, onOpen } = props
      const say = words.value
      return (
        <div class={`pl-bubble from${b.seat}${say ? ' says' : ''}${brief ? ' beside' : ''}`}>
          {b.call && (
            <p class="pl-call">
              <b lang="de">{b.call.de}</b>
              {b.call.en !== b.call.de && <span class="num">{b.call.value ?? b.call.en}</span>}
            </p>
          )}
          {say && (
            <button type="button" class="pl-say" onClick={() => onOpen(say.id)}>
              <q lang="de">{say.de}</q>
              <span>{say.en}</span>
            </button>
          )}
        </div>
      )
    }
  },
  ['b', 'brief', 'onRead', 'onOpen'],
)

// -- the middle ---------------------------------------------------------------------------------------------

type Extra = 'hand' | 'open' | 'schneider' | 'schwarz'
const EXTRA_EN: Record<Extra, string> = {
  hand: 'hand',
  open: 'open',
  schneider: 'Schneider',
  schwarz: 'Schwarz',
}
const EXTRA_DE: Record<Extra, string> = {
  hand: 'Hand',
  open: 'ouvert',
  schneider: 'Schneider',
  schwarz: 'Schwarz',
}

/** Everybody who hands the skat on unseen doubles once more. */
const TIMES_DE: Readonly<Record<number, string>> = { 2: 'doppelt', 4: 'vierfach', 8: 'achtfach' }

/** What is played, by whom, for what bid. */
export function Contract({ g }: { g: GameState }) {
  const c = g.contract
  if (g.ramsch) {
    const n = 2 ** g.ramsch.shoved.length
    return (
      <div class="pl-contract">
        <span class="pl-chip on-card">
          <b lang="de">Ramsch</b>
        </span>
        <small>
          {n > 1 ? (
            <Both en={`counts ×${n}`} de={`zählt ${TIMES_DE[n]}`} />
          ) : (
            <Both en="each alone" de="jeder für sich" />
          )}
        </small>
      </div>
    )
  }
  if (!c) {
    const n = g.phase === 'bidding' ? g.bidding.value : g.bid
    return (
      <div class="pl-contract">
        {n ? <span class="pl-bidnow num">{n}</span> : <b lang="de">Reizen</b>}
        <small>{n ? <Both en="bid" de="gereizt" /> : 'the auction'}</small>
      </div>
    )
  }
  // Suit games and Grand with open cards include hand and both announcements.
  const extras: (Extra | false)[] = c.ouvert
    ? [c.game === NULL && c.hand && 'hand', 'open']
    : [c.hand && 'hand', c.schwarzAnnounced ? 'schwarz' : c.schneiderAnnounced && 'schneider']
  const said = (words: Record<Extra, string>): string[] =>
    extras.flatMap((x) => (x ? [words[x]] : []))
  const doubled = g.kontra && `${g.kontra.re ? 'Re' : 'Kontra'} ×${kontraFactor(g.kontra)}`
  return (
    <div class="pl-contract">
      <span class="pl-chip on-card" role="img" aria-label={`${gameEn(c)}, bid ${g.bid}`}>
        {c.game < 4 && <SuitIcon suit={c.game as Suit} />}
        <b lang="de">{GAME_NAME_DE[c.game]}</b>
      </span>
      {doubled ? (
        <small class="doubled">{[...said(EXTRA_EN), doubled].join(', ')}</small>
      ) : (
        <small>
          <Both
            en={[...said(EXTRA_EN), `bid ${g.bid}`].join(', ')}
            de={[...said(EXTRA_DE), 'gereizt'].join(', ')}
          />
        </small>
      )}
    </div>
  )
}

/** What the rules ask of you right now, in two or three words. */
function duty(g: GameState): VNodeChild {
  const { game } = g.contract!
  if (g.trick.length === 0) return <Both en="you lead" de="spiel aus" />
  const lead = leadOf(g.trick[0]!, game)
  const must = g.hands[0].some((c) => leadOf(c, game) === lead)
  if (!must) return <Both en="any card" de="freie Wahl" />
  return (
    <Both
      en={<>follow {lead === TRUMP ? 'trump' : <SuitIcon suit={lead as Suit} plain />}</>}
      de={lead === TRUMP ? 'Trumpf bedienen' : 'bedienen'}
    />
  )
}

/** Your own corner, and what lies on the table. */
export const Corners = component(
  (props: { s: TableState; points: boolean; onOpen: () => void }) => () => {
    const { s, points, onOpen } = props
    const g = s.game!
    const cards = s.done?.cards ?? g.trick
    const sum = cards.reduce((n, c) => n + pointsOf(c), 0)
    const isNull = g.contract?.game === NULL
    return (
      <>
        <button
          type="button"
          class="pl-you"
          onClick={onOpen}
          aria-label="Your seat and the cards you put away"
        >
          <b>You</b>
          <span lang="de">{POSITION_DE[positionOf(0, g.dealer)]}</span>
          {g.declarer === 0 && g.phase !== 'bidding' && <Alone />}
          {points && <OwnPoints g={g} seat={0} />}
        </button>
        {points && !isNull && g.phase === 'play' && cards.length > 0 && (
          <p class="pl-pot num">
            <b>{sum}</b>
            {s.done ? (
              <Both en="points" de="Augen" />
            ) : (
              <Both en="on the table" de="Augen liegen" />
            )}
          </p>
        )}
      </>
    )
  },
  ['s', 'points', 'onOpen'],
)

export function Middle({ s, myTurn }: { s: TableState; myTurn: boolean }) {
  const g = s.game!
  const t = s.done ?? { leader: g.leader, cards: g.trick, winner: null, leaving: false }
  const at = (seat: Seat): number => (seat - t.leader + 3) % 3
  return (
    <div class={`pl-trick${t.leaving ? ` gone to${t.winner}` : ''}`}>
      {([1, 2, 0] as Seat[]).map((seat) => {
        const i = at(seat)
        const c = t.cards[i]
        return (
          <div
            key={seat}
            class={`pl-slot p${seat}`}
            style={{ zIndex: c === undefined ? 0 : i + 1 }}
          >
            {c === undefined ? (
              <span class={`pl-empty${seat === 0 && myTurn && !s.done ? ' mine' : ''}`}>
                {seat === 0 && myTurn && !s.done ? <span>{duty(g)}</span> : null}
              </span>
            ) : (
              <>
                <StillCard
                  key={c}
                  c={c}
                  class={t.winner === null ? '' : t.winner === seat ? 'win' : 'dim'}
                />
                {i === 0 && (
                  <span class="pl-led">
                    <Both side en="led" de="ausgespielt" />
                  </span>
                )}
              </>
            )}
          </div>
        )
      })}
    </div>
  )
}

/** The next numbers of the auction. */
export function Ladder({ value, mark }: { value: number; mark?: number }) {
  const from = Math.max(0, BIDS.indexOf(value) - 1)
  return (
    <ol class="pl-ladder num" aria-label="The numbers of the auction">
      {BIDS.slice(value ? from : 0, (value ? from : 0) + 8).map((n) => (
        <li key={n} class={n === value ? 'now' : n < value ? 'past' : n === mark ? 'mark' : ''}>
          {n}
        </li>
      ))}
    </ol>
  )
}

// -- the memory aid -----------------------------------------------------------------------------------------

export const Strip = component(
  (props: {
    v: View
    /** Points your side needs, if points decide. */
    goal: number | null
    covered: boolean
    onOpen: () => void
  }) =>
    () => {
      const { v, goal, covered, onOpen } = props
      const k = knowledge(v)
      const q = <span aria-hidden="true">?</span>
      if (k.game === NULL)
        return (
          <button type="button" class="pl-strip" onClick={onOpen} aria-label="Memory aid">
            <span class="pl-lab">
              <Both en="still out" de="noch draußen" />
            </span>
            {[...SUITS].toReversed().map((s) => (
              <span key={s} class="pl-cell num">
                <SuitIcon suit={s} plain /> <b>{covered ? q : k.suitOut[s].length}</b>
              </span>
            ))}
          </button>
        )
      const mine = mySideHas(v, k)
      return (
        <button
          type="button"
          class={`pl-strip${covered ? ' covered' : ''}`}
          onClick={onOpen}
          aria-label={
            covered
              ? 'Memory aid, covered for the memory test'
              : `Memory aid: ${k.trumpsOut.length} trumps out, ${k.game === RAMSCH ? 'you have' : 'your side has'} ${mine} points, ${k.fullsOut.length} fulls out`
          }
        >
          <span class="pl-cell num">
            <b>{covered ? q : k.trumpsOut.length}</b>
            <span class="pl-lab">
              <Both
                en={
                  <>
                    {onlyJacks(k.game) ? 'jacks' : 'trumps'}
                    <br />
                    out
                  </>
                }
                de={onlyJacks(k.game) ? 'Buben' : 'Trümpfe'}
              />
            </span>
          </span>
          <span class="pl-cell num">
            <b class={!covered && goal !== null && mine >= goal ? 'made' : ''}>
              {covered ? q : mine}
            </b>
            <span class="pl-lab">
              <Both
                en={
                  k.game === RAMSCH || goal === null ? (
                    'points'
                  ) : (
                    <>
                      points
                      <br />
                      of {goal}
                    </>
                  )
                }
                de="Augen"
              />
            </span>
          </span>
          <Fulls v={v} covered={covered} />
        </button>
      )
    },
  ['v', 'goal', 'covered', 'onOpen'],
)

// -- the coach's slip ---------------------------------------------------------------------------------------

export interface SlipProps {
  review?: MoveReview | null
  text?: VNodeChild
  onWhy?: (() => void) | undefined
}

/** A tick for good cards, whose comment starts with praise anyway; a word for everything else, with its German if there is room. */
export const Verdict = ({ r, both = false }: { r: MoveReview; both?: boolean }) =>
  r.verdict === 'best' || r.verdict === 'good' ? (
    <span class="pl-tick" role="img" aria-label={wordFor(r)}>
      <Icon name="yes" />
    </span>
  ) : (
    <b>{both ? <Both side en={wordFor(r)} de={wordForDe(r)} /> : wordFor(r)}.</b>
  )

/** One slip of paper on the table: either what happens next or what the coach thinks of your last decision. */
export const Slip = component(
  (props: SlipProps) => () => {
    const { review, text, onWhy } = props
    if (!review) return <div class="pl-slip plain">{text && <Scope as="p">{text}</Scope>}</div>
    return (
      <button
        type="button"
        class={`pl-slip note on-card v-${review.verdict}`}
        {...(onWhy && { onClick: onWhy })}
      >
        <span class="pl-sliptext">
          <Verdict r={review} /> {rich(review.text)}
          {isSaying(review.saying) && (
            <>
              {' '}
              <q lang="de">{saying(review.saying).de}</q>
            </>
          )}
        </span>
        <Icon name="next" />
      </button>
    )
  },
  ['review', 'text', 'onWhy'],
)

// -- your hand ----------------------------------------------------------------------------------------------

export interface MyHandProps {
  g: GameState
  /** Order the cards as for this game. */
  game?: Game
  onPick?: ((c: Card) => void) | undefined
  /** Dim what may not be played. */
  legal?: readonly Card[] | null
  /** Taken out of the hand for now. */
  without?: readonly Card[]
  /** Just picked up. */
  fresh?: readonly Card[]
  single?: boolean
  /** Freshly dealt: the cards come in one after the other. */
  dealing?: boolean
  label: string
}

export const MyHand = component(
  (props: MyHandProps) => {
    const rows = computed(() => {
      const { g, game, single = false, without = [] } = props
      return handRows(g, game ?? g.contract?.game ?? GRAND, single)
        .map((r) => r.filter((c) => !without.includes(c)))
        .filter((r) => r.length > 0)
    })
    const roving = useRoving(
      () => rows.value.flat(),
      (c) => !props.legal || props.legal.includes(c),
    )
    return () => {
      const { onPick, legal, fresh = [], dealing = false, label } = props
      const nameOf = useCardName()
      return (
        <div
          class={`pl-hand rows${rows.value.length}${dealing ? ' dealing' : ''}`}
          role="group"
          aria-label={label}
        >
          {rows.value.map((row, i) => (
            <div
              key={`${rows.value.length}-${i}`}
              class="pl-row"
              style={{ '--n': Math.max(2, row.length) }}
            >
              {row.map((c) => {
                const no = legal ? !legal.includes(c) : false
                const cls = ['card', no && 'dim', fresh.includes(c) && 'fresh']
                  .filter(Boolean)
                  .join(' ')
                return onPick ? (
                  <button
                    type="button"
                    key={c}
                    class={cls}
                    aria-label={nameOf(c)}
                    aria-disabled={no}
                    data-card={c}
                    onClick={() => onPick(c)}
                    {...roving(c)}
                  >
                    <CardFace c={c} />
                  </button>
                ) : (
                  <span key={c} class={cls} role="img" aria-label={nameOf(c)}>
                    <CardFace c={c} />
                  </span>
                )
              })}
            </div>
          ))}
        </div>
      )
    }
  },
  ['g', 'game', 'onPick', 'legal', 'without', 'fresh', 'single', 'dealing', 'label'],
)

/** A declarer's open cards, for the two others to see. */
export function OpenHand({ g }: { g: GameState }) {
  if (!g.contract?.ouvert || g.declarer === null || g.declarer === 0) return null
  return (
    <div class="pl-openhand">
      <Hand
        cards={sortHand(g.hands[g.declarer], g.contract.game)}
        size="clamp(34px, 11cqw, 52px)"
        label={`${PEOPLE[g.declarer as Regular].name}'s open cards`}
      />
    </div>
  )
}

/** Tells why a dimmed card cannot be played, and forgets it again after a while. */
export function useRefusal(
  position: () => GameState,
): [why: Readonly<ShallowRef<string | null>>, refuse: (c: Card) => void] {
  const why = shallowRef<string | null>(null)
  whenDrawn([why], (clean) => {
    if (!why.value) return
    const t = setTimeout(() => {
      why.value = null
    }, 5000)
    clean(() => clearTimeout(t))
  })
  // In a new position nothing is refused yet.
  watch(position, () => {
    why.value = null
  })
  const refuse = (c: Card): void => {
    const g = position()
    if (g.phase === 'push') why.value = 'Jacks stay with you. Choose another card to hand on.'
    else if (g.contract) why.value = whyIllegal(c, g.hands[0], g.trick, g.contract.game)
  }
  return [why, refuse]
}

export const legalNow = (g: GameState): Card[] | null =>
  g.phase === 'play' && toAct(g) === 0 ? legalCards(g.hands[0], g.trick, g.contract!.game) : null
