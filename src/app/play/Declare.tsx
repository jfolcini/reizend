/** Skat or hand, putting two cards away, and naming the game. */
import type { ComponentChildren } from 'preact'
import { useEffect, useState } from 'preact/hooks'

import {
  type Action,
  type Card,
  type Contract,
  cardName,
  cardText,
  contract,
  GAME_NAME,
  type Game,
  type GameState,
  GRAND,
  gameValue,
  matadors,
  NULL,
  nullHoles,
  nullValue,
  type Suit,
  sortHand,
  sumPoints,
  whyNotDeclare,
} from '../../engine/index.ts'
import { Both } from '../../ui/both.tsx'
import { PlayingCard, SuitIcon } from '../../ui/cards.tsx'
import { Glossed, Scope } from '../../ui/gloss.tsx'
import { rich } from '../../ui/rich.tsx'
import { Face } from './Face.tsx'
import { chantEn, gameDe, gameEn } from './words.ts'

const GAMES: readonly Game[] = [3, 2, 1, 0, GRAND, NULL]

interface Declaration {
  put: Card[]
  game: Game | null
  ouvert: boolean
  schneider: boolean
  schwarz: boolean
  /** Playing without the skat; chosen before the cards are seen. */
  hand: boolean
}

const EMPTY: Declaration = {
  put: [],
  game: null,
  ouvert: false,
  schneider: false,
  schwarz: false,
  hand: false,
}

export interface Declaring extends Declaration {
  contract: Contract | null
  /** Why it cannot be announced yet, or null. */
  missing: { en: string; de: string } | null
  set: (p: Partial<Declaration>) => void
  toggle: (c: Card) => void
  action: () => Action | null
}

/** Phases in which the learner has something to choose before the first card. */
const CHOOSING: ReadonlySet<GameState['phase']> = new Set(['skat', 'declare', 'push'])

/** The learner's unfinished declaration. Starts over with every new position before the first card. */
export function useDeclaration(g: GameState | null): Declaring {
  const [d, setD] = useState<Declaration>(EMPTY)
  const key = g && CHOOSING.has(g.phase) ? `${g.phase}${g.hands[0].join()}` : ''
  useEffect(() => {
    // A new question starts with nothing chosen.
    setD(EMPTY)
  }, [key])
  const c =
    d.game === null
      ? null
      : contract(d.game, {
          hand: d.hand,
          ouvert: d.ouvert,
          ...(d.game === NULL
            ? {}
            : { schneiderAnnounced: d.schneider, schwarzAnnounced: d.schwarz }),
        })
  let missing: Declaring['missing'] = null
  if (!d.hand && d.put.length < 2)
    missing =
      d.put.length > 0
        ? { en: 'Put one more card away', de: 'noch eine Karte drücken' }
        : { en: 'Put two cards away', de: 'zwei Karten drücken' }
  else if (!c) missing = { en: 'Choose a game', de: 'Spiel ansagen' }
  else if (g) {
    const why = whyNotDeclare(g, c, d.hand ? undefined : d.put)
    missing = why ? { en: why, de: 'geht nicht' } : null
  }
  return {
    ...d,
    contract: c,
    missing,
    set: (p) => setD((x) => ({ ...x, ...p })),
    toggle: (card) =>
      setD((x) => ({
        ...x,
        put: x.put.includes(card)
          ? x.put.filter((y) => y !== card)
          : x.put.length < 2
            ? [...x.put, card]
            : [x.put[1]!, card],
      })),
    action: () =>
      c && !missing
        ? {
            type: 'declare',
            contract: c,
            ...(d.hand ? {} : { discard: [d.put[0]!, d.put[1]!] as [Card, Card] }),
          }
        : null,
  }
}

/** The two cards nobody has seen yet. */
export const SkatBacks = ({ note }: { note?: ComponentChildren }) => (
  <div class="pl-skat">
    <div class="pl-backs">
      <PlayingCard c={null} />
      <PlayingCard c={null} />
    </div>
    <p>{note ?? <span lang="de">Skat</span>}</p>
  </div>
)

/** Six chips with what each game is worth, too dear or too cheap for the bid included. */
function GameChips({ g, d }: { g: GameState; d: Declaring }) {
  return (
    <div class="pl-games" role="group" aria-label="Which game?">
      {GAMES.map((game) => {
        const c = contract(game, { hand: d.hand })
        const value = game === NULL ? nullValue(d.hand, d.ouvert) : gameValue(g.hands[0], c).value
        const best = game === NULL ? nullValue(d.hand, true) : value
        const over = best < g.bid
        return (
          <button
            type="button"
            key={game}
            class={`pl-game on-card${over ? ' over' : ''}`}
            aria-pressed={d.game === game}
            aria-label={`${GAME_NAME[game]}, ${value}${over ? `, worth less than your bid of ${g.bid}` : ''}`}
            onClick={() =>
              d.set({
                game,
                // Null that has to cover a higher bid only works with open cards.
                ouvert: game === NULL && nullValue(d.hand, false) < g.bid && best >= g.bid,
                schneider: false,
                schwarz: false,
              })
            }
          >
            <span lang="de">
              {game < 4 ? <SuitIcon suit={game as Suit} /> : game === GRAND ? 'Grand' : 'Null'}
            </span>
            <span class="num">{value}</span>
          </button>
        )
      })}
    </div>
  )
}

/** Says when a game does not cover the bid, and whether anything could still save it. */
function warning(g: GameState, c: Contract): string | null {
  if (c.game === NULL) return null
  const v = gameValue(g.hands[0], c)
  if (v.value >= g.bid) {
    if (!c.hand || c.ouvert) return null
    const m = matadors(g.hands[0], c.game)
    const drop = v.base * (v.multiplier - m.count + 1)
    return !m.with && drop < g.bid
      ? `Worth ${v.value} as long as no higher jack lies in the skat. Otherwise it can fall below your bid.`
      : null
  }
  const saved = gameValue(g.hands[0], c, { schneider: true }).value
  return saved >= g.bid && !c.schneiderAnnounced
    ? `*Überreizt*: ${v.value} does not cover your ${g.bid}. Only Schneider${c.hand ? ' or a lucky jack in the skat' : ''} would save it, with ${saved}.`
    : `*Überreizt*: ${v.value} does not cover your ${g.bid}, and not even Schneider would. Choose another game.`
}

const Toggle = ({
  on,
  onClick,
  children,
}: {
  on: boolean
  onClick: () => void
  children: ComponentChildren
}) => (
  <button type="button" class="pl-toggle" aria-pressed={on} onClick={onClick}>
    {children}
  </button>
)

function Extras({ g, d }: { g: GameState; d: Declaring }) {
  if (d.game === NULL) {
    const [shut, open] = [nullValue(d.hand, false), nullValue(d.hand, true)]
    return (
      <div class="pl-extras">
        <Toggle on={!d.ouvert} onClick={() => d.set({ ouvert: false })}>
          <Both
            en={`closed ${shut}${shut < g.bid ? ', too little' : ''}`}
            de={shut < g.bid ? 'einfach, das reicht nicht' : 'einfach'}
          />
        </Toggle>
        <Toggle on={d.ouvert} onClick={() => d.set({ ouvert: true })}>
          <Both en={`open ${open}`} de="ouvert" />
        </Toggle>
      </div>
    )
  }
  if (!d.hand || d.game === null) return null
  return (
    <details class="pl-more">
      <summary>
        <Both side en="Announce more" de="mehr ansagen" />
      </summary>
      <div class="pl-extras">
        <Toggle
          on={d.schneider || d.schwarz || d.ouvert}
          onClick={() =>
            d.set({
              schneider: !(d.schneider || d.schwarz || d.ouvert),
              schwarz: false,
              ouvert: false,
            })
          }
        >
          Schneider
        </Toggle>
        <Toggle
          on={d.schwarz || d.ouvert}
          onClick={() =>
            d.set({ schwarz: !(d.schwarz || d.ouvert), schneider: true, ouvert: false })
          }
        >
          Schwarz
        </Toggle>
        <Toggle
          on={d.ouvert}
          onClick={() => d.set({ ouvert: !d.ouvert, schwarz: true, schneider: true })}
        >
          <Both en="open cards" de="ouvert" />
        </Toggle>
      </div>
    </details>
  )
}

/** What the two cards are good for. In a Null points mean nothing, there the question is what can still be caught. */
function PutText({ g, d }: { g: GameState; d: Declaring }) {
  const { put } = d
  const oneMore = put.length === 1 && <small>One more card.</small>
  if (d.game === NULL) {
    const rest = g.hands[0].filter((c) => !put.includes(c))
    const caught = nullHoles(rest, put)
    return (
      <Scope as="p" page={put.length === 0}>
        <Glossed>
          {put.length === 0 ? 'Put away what can be caught.' : ''}
          <small>
            {caught.length > 0 ? (
              <>
                Can be caught:{' '}
                {rich(
                  sortHand(caught, NULL)
                    .map((c) => cardText(c))
                    .join(' '),
                )}
              </>
            ) : (
              'Nothing can be caught: this hand is watertight.'
            )}
          </small>
          {oneMore}
        </Glossed>
      </Scope>
    )
  }
  const points = sumPoints(put)
  return (
    <Scope as="p" page={put.length === 0}>
      {put.length === 0 ? (
        <Glossed>
          Tap two cards to put them away.
          <small>They count for you, and nobody can catch them there.</small>
        </Glossed>
      ) : (
        <Glossed>
          <b class="num">{points}</b> {points === 1 ? 'point' : 'points'} safe in the skat
          {oneMore}
        </Glossed>
      )}
    </Scope>
  )
}

export function DeclareMiddle({
  g,
  d,
  T,
}: {
  g: GameState
  d: Declaring
  T: (s: string) => ComponentChildren
}) {
  const value = d.contract && gameValue(g.hands[0], d.contract)
  const warn = d.contract && warning(g, d.contract)
  return (
    <div class="pl-declare">
      {!d.hand && (
        <div class="pl-put">
          {[0, 1].map((i) => {
            const c = d.put[i]
            return c === undefined ? (
              <span key={i} class="pl-empty" />
            ) : (
              <button
                type="button"
                key={c}
                class="card pl-in0"
                aria-label={`Take the ${cardName(c)} back into your hand`}
                onClick={() => d.toggle(c)}
              >
                <Face c={c} />
              </button>
            )
          })}
          <PutText g={g} d={d} />
        </div>
      )}
      <GameChips g={g} d={d} />
      {d.game !== NULL && (
        <div class="pl-chant" aria-live="polite">
          {warn ? (
            <p class="warn">{T(warn)}</p>
          ) : value && d.contract ? (
            <>
              <p lang="de">{value.spoken}</p>
              <small>{chantEn(value, d.contract)}</small>
            </>
          ) : (
            <small>
              {d.hand
                ? 'Without the skat every game counts one step more. What do you play?'
                : 'What do you play? The number is what the game is worth.'}
            </small>
          )}
        </div>
      )}
      <Extras g={g} d={d} />
    </div>
  )
}

export function DeclareButton({ d, onGo }: { d: Declaring; onGo: (a: Action) => void }) {
  const a = d.action()
  return (
    <button type="button" class="pl-big yes full" disabled={!a} onClick={() => a && onGo(a)}>
      {d.contract && !d.missing ? (
        <>
          <b lang="de">{gameDe(d.contract)}</b>
          <span>announce {gameEn(d.contract)}</span>
        </>
      ) : (
        d.missing && <Both en={d.missing.en} de={d.missing.de} />
      )}
    </button>
  )
}
