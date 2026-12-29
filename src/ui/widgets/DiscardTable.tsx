/** Twelve cards, two have to go. Your choice is ranked against all others with win rates from a simulation. */
import { computed, shallowRef } from 'vue'

import {
  type Card,
  cardCode,
  cardText,
  isTrump,
  type Position,
  parseCards,
  RA,
  rankOf,
  SUIT_LETTER,
  SUIT_NAME,
  SUIT_SYMBOL,
  type Suit,
  sortHand,
  suitOf,
  sumPoints,
} from '../../engine/index.ts'
import { Label, Nth, SuitName } from '../both.tsx'
import { Hand } from '../cards.tsx'
import { component } from '../component.ts'
import { useFocusOn } from '../focus.ts'
import { glossed } from '../gloss.tsx'
import { rich } from '../rich.tsx'

export interface DiscardHand {
  id: string
  /** Shown above the cards; must not give the answer away. */
  title: string
  seat: Position
  cards: string
  /** Trump suits to choose from. With one entry the suit is fixed. */
  games: readonly Suit[]
  /**
   * Games won out of 100 per trump suit: "H10 D10 88, C9 D10 75". Played out by the lab's three players on the same
   * `deals` layouts for every pair. Every pair without a trump and without a side ace has to be here.
   */
  played: Partial<Record<Suit, string>>
  deals: number
  /** Comments on particular pairs, key = pairKey, with the letter of the trump suit in front if there is a choice. */
  notes: Record<string, string>
  /** What this hand teaches. */
  point: string
}

/** The same key whichever card was tapped first. */
export const pairKey = (a: Card, b: Card): string =>
  [a, b]
    .toSorted((x, y) => y - x)
    .map(cardCode)
    .join(' ')

export interface RatedPair {
  game: Suit
  key: string
  /** Games won out of 100. */
  win: number
}

/** The pairs that were played out, best first. */
export function ratePairs(h: DiscardHand): RatedPair[] {
  return h.games
    .flatMap((game) =>
      h.played[game]!.split(',').map((part) => {
        const [a, b, win] = part.trim().split(' ')
        return { game, key: pairKey(parseCards(a!)[0]!, parseCards(b!)[0]!), win: Number(win) }
      }),
    )
    .toSorted((a, b) => b.win - a.win)
}

/** Why a pair was not even played out. */
export function whyNot(pair: readonly Card[], game: Suit): string {
  const trumps = pair.filter((c) => isTrump(c, game))
  if (trumps.length > 0)
    return `${list(trumps)} ${trumps.length > 1 ? 'are trumps' : 'is a trump'}. Each trump pulls two of theirs, and you never have one to spare.`
  const aces = pair.filter((c) => rankOf(c) === RA)
  if (aces.length > 0)
    return `${list(aces)} would win ${aces.length > 1 ? 'tricks' : 'a trick'} and bring the cards of the others along. In the skat an ace is worth its eleven points and nothing more.`
  return 'We did not play this one out.'
}

/** Cards of a side suit that somebody can still take: everything below the unbroken run from the top. */
export function losersIn(held: readonly Card[], skat: readonly Card[], suit: Suit): Card[] {
  const out: Card[] = []
  let open = false
  for (let r = RA; r >= 0; r--) {
    const c = suit * 8 + r
    if (held.includes(c)) {
      if (open) out.push(c)
    } else if (!skat.includes(c)) open = true
  }
  return out
}

const list = (cards: readonly Card[]): string => cards.map((c) => cardText(c)).join(' ')

/** What to say about a pair that was played out: its own note, or the mistake that is easy to name. */
export function comment(h: DiscardHand, all: readonly RatedPair[], mine: RatedPair): string {
  const own = h.notes[`${SUIT_LETTER[mine.game]} ${mine.key}`] ?? h.notes[mine.key]
  if (own !== undefined) return own
  if (mine.game !== all[0]!.game) {
    const here = all.find((x) => x.game === mine.game)!
    const best = here.key === mine.key ? 'this is the best pair, and it' : 'even the best pair'
    return `The suit was the mistake. With ${SUIT_NAME[mine.game]} as trumps ${best} won only ${here.win}.`
  }
  const pair = parseCards(mine.key)
  return pair.some((c) => rankOf(c) === RA) ? whyNot(pair, mine.game) : ''
}

/** What a pair does to the hand, as plain facts. */
export function discardFacts(
  cards12: readonly Card[],
  pair: readonly Card[],
  game: Suit,
): string[] {
  const rest = cards12.filter((c) => !pair.includes(c))
  const facts: string[] = []
  const points = sumPoints(pair)
  facts.push(points ? `${points} points in the skat` : 'no points in the skat')
  const trumps = pair.filter((c) => isTrump(c, game))
  if (trumps.length > 0)
    facts.push(`${trumps.length === 1 ? 'one trump' : 'two trumps'} given away`)
  const gone: string[] = []
  const open: string[] = []
  for (let s = 3; s >= 0; s--) {
    if (s === game) continue
    const of = (cards: readonly Card[]): Card[] =>
      cards.filter((c) => suitOf(c) === s && !isTrump(c, game))
    if (of(cards12).length > 0 && of(rest).length === 0) gone.push(SUIT_NAME[s]!)
    const losers = losersIn(rest, pair, s as Suit)
    if (losers.length > 0) open.push(list(losers))
  }
  if (gone.length > 0) facts.push(`no ${gone.join(' and no ')} left, so you can trump`)
  facts.push(open.length > 0 ? `outside losers: ${open.join(', ')}` : 'no losers outside')
  return facts
}

const verdict = (gap: number): string =>
  gap === 0
    ? 'Nothing better.'
    : gap <= 4
      ? 'As good as the best.'
      : gap < 10
        ? 'Playable, but not the best.'
        : gap < 25
          ? 'That costs you.'
          : 'That is a gift to the others.'

function Bar({ label, pair, best }: { label: string; pair: RatedPair; best?: boolean }) {
  return glossed(
    <p class={`dt-bar${best ? ' best' : ''}`}>
      <span>{rich(label)}</span>
      <span class="dt-track">
        <i style={{ width: `${Math.max(1.5, pair.win)}%` }} />
      </span>
      <b class="num">{pair.win}</b>
    </p>,
  )
}

/** The game is only a question where there are several. */
const onlyGame = ({ games }: DiscardHand): Suit | null => (games.length === 1 ? games[0]! : null)

export const DiscardTable = component(
  (props: { hands: readonly DiscardHand[] }) => {
    const i = shallowRef(0)
    const hand = computed(() => props.hands[i.value]!)
    const game = shallowRef(onlyGame(hand.value))
    const picked = shallowRef<readonly Card[]>([])
    const done = shallowRef(false)
    const cards = computed(() => parseCards(hand.value.cards))
    const all = computed(() => ratePairs(hand.value))
    const head = useFocusOn<HTMLParagraphElement>(
      () => i.value,
      () => true,
      true,
    )
    const onward = useFocusOn<HTMLButtonElement>(
      () => `${i.value}/${done.value}`,
      () => done.value,
    )
    return () => {
      const { hands } = props
      const h = hand.value
      const sorted = sortHand(cards.value, game.value ?? h.games[0]!)
      const go = (n: number): void => {
        i.value = n
        game.value = onlyGame(hands[n]!)
        picked.value = []
        done.value = false
      }
      const pick = (c: Card): void => {
        if (done.value) return
        picked.value = picked.value.includes(c)
          ? picked.value.filter((x) => x !== c)
          : [...picked.value.slice(-1), c]
      }
      const best = all.value[0]!
      const key = picked.value.length === 2 ? pairKey(picked.value[0]!, picked.value[1]!) : ''
      const mine = done.value
        ? all.value.find((x) => x.game === game.value && x.key === key)
        : undefined
      const rank = mine ? all.value.filter((x) => x.win > mine.win).length + 1 : 0
      const isBest = rank === 1
      // Several pairs can be level at the top; then light up the one that was chosen.
      const bestCards = parseCards(mine && isBest ? mine.key : best.key)
      const note = mine ? comment(h, all.value, mine) : ''
      const several = h.games.length > 1
      const label = (x: RatedPair): string =>
        `${list(parseCards(x.key))}${several ? `, ${SUIT_NAME[x.game]}` : ''}`

      return glossed(
        <div class="table dt">
          <p class="judge-head" ref={head} tabindex={-1}>
            <strong>{h.title}</strong>
            <span class="num">
              <Nth what="Hand" n={i.value + 1} of={hands.length} />
            </span>
          </p>
          <p class="cap">
            {h.seat === 'forehand' ? 'You are forehand and lead.' : `You are ${h.seat}.`}{' '}
            {rich(
              several
                ? 'Choose the trump suit and two cards to put away.'
                : `${SUIT_SYMBOL[h.games[0]!]} ${SUIT_NAME[h.games[0]!]} are trumps. Tap two cards to put away.`,
            )}
          </p>
          <div class="dt-cards">
            {[sorted.slice(0, 6), sorted.slice(6)].map((row, k) => (
              <Hand
                key={k}
                cards={row}
                size="clamp(62px, 18vw, 88px)"
                align="left"
                picked={picked.value.filter((c) => row.includes(c))}
                onPick={pick}
                win={done.value ? row.filter((c) => bestCards.includes(c)) : []}
                label={k === 0 ? 'first six cards' : 'other six cards'}
              />
            ))}
          </div>
          {several && (
            <fieldset class="seg" aria-label="Trump suit">
              {h.games.map((g) => (
                <button
                  type="button"
                  key={g}
                  aria-pressed={game.value === g}
                  disabled={done.value}
                  onClick={() => {
                    game.value = g
                  }}
                >
                  <SuitName suit={g} plain />
                </button>
              ))}
            </fieldset>
          )}
          <div class="dt-out" aria-live="polite">
            {!done.value || game.value === null ? (
              <>
                <button
                  type="button"
                  class="btn primary"
                  disabled={picked.value.length !== 2 || game.value === null}
                  onClick={() => {
                    done.value = true
                  }}
                >
                  <Label en="Put them away" />
                </button>
                <p class="cap">
                  {game.value === null
                    ? 'First the trump suit.'
                    : picked.value.length === 2
                      ? `Into the skat: ${picked.value.map((c) => cardText(c)).join(' and ')}.`
                      : `${2 - picked.value.length} more to choose.`}
                </p>
              </>
            ) : (
              <>
                <p>
                  <strong>{mine ? verdict(best.win - mine.win) : 'Nobody does that.'}</strong>{' '}
                  {rich(mine ? note : whyNot(picked.value, game.value))}
                </p>
                <div class="dt-bars">
                  <p class="cap">Games won out of 100</p>
                  {mine && <Bar label={`Yours: ${label(mine)}`} pair={mine} best={isBest} />}
                  {!isBest && <Bar label={`Best: ${label(best)}`} pair={best} best />}
                </div>
                <ul class="dt-facts">
                  <li>
                    <b>Yours</b>
                    {mine && `, number ${rank} of ${all.value.length} we played out`}:{' '}
                    {rich(discardFacts(cards.value, picked.value, game.value).join('; '))}.
                  </li>
                  {!isBest && (
                    <li>
                      <b>Best</b>:{' '}
                      {rich(discardFacts(cards.value, bestCards, best.game).join('; '))}.
                    </li>
                  )}
                </ul>
                <p>{rich(h.point)}</p>
                <div class="judge-say">
                  <button
                    type="button"
                    class="btn primary"
                    ref={onward}
                    onClick={() => go((i.value + 1) % hands.length)}
                  >
                    <Label en={i.value + 1 < hands.length ? 'Next hand' : 'From the start'} />
                  </button>
                  <button
                    type="button"
                    class="btn"
                    onClick={() => {
                      picked.value = []
                      done.value = false
                    }}
                  >
                    <Label en="Try again" />
                  </button>
                </div>
              </>
            )}
          </div>
        </div>,
      )
    }
  },
  ['hands'],
)
