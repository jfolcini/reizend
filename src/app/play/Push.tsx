/** Before a Schieberamsch: look at the skat or hand it on unseen, and choose the two cards that go on. */
import {
  type Card,
  cardName,
  type GameState,
  nextSeat,
  sumPoints,
  whyNotPush,
} from '../../engine/index.ts'
import { Both } from '../../ui/both.tsx'
import { CardFace } from '../../ui/cards.tsx'
import { component } from '../../ui/component.ts'
import { Glossed, Scope } from '../../ui/gloss.tsx'
import { nameOf } from './people.ts'

/** The two cards just taken from the skat: whatever has not been dealt to the learner. */
export const justLifted = (g: GameState): Card[] =>
  g.phase === 'push' && g.skat.length === 0
    ? g.hands[0].filter((c) => !g.dealt.hands[0].includes(c))
    : []

/** Who gets the two cards. */
const receiver = (g: GameState): string => (g.dealer === 0 ? 'the skat' : nameOf(nextSeat(0)))

export const PushMiddle = component(
  (props: { g: GameState; put: readonly Card[]; onTake: (c: Card) => void }) => () => {
    const { g, put, onTake } = props
    return (
      <div class="pl-declare">
        <div class="pl-put">
          {[0, 1].map((i) => {
            const c = put[i]
            return c === undefined ? (
              <span key={i} class="pl-empty" />
            ) : (
              <button
                type="button"
                key={c}
                class="card pl-in0"
                aria-label={`Take the ${cardName(c)} back into your hand`}
                onClick={() => onTake(c)}
              >
                <CardFace c={c} />
              </button>
            )
          })}
          <Scope as="p" page={put.length === 0}>
            {put.length === 0 ? (
              <Glossed>
                Tap two cards for {receiver(g)}.<small>Not the jacks: they stay with you.</small>
              </Glossed>
            ) : (
              <Glossed>
                <b class="num">{sumPoints(put)}</b> points {g.dealer === 0 ? 'into' : 'handed to'}{' '}
                {receiver(g)}
                {put.length === 1 && <small>One more card.</small>}
                {put.length === 2 && g.dealer === 0 && (
                  <small>The last trick brings them back to somebody.</small>
                )}
              </Glossed>
            )}
          </Scope>
        </div>
      </div>
    )
  },
  ['g', 'put', 'onTake'],
)

export const PushButton = component(
  (props: { g: GameState; put: readonly Card[]; onGo: (cards: [Card, Card]) => void }) => () => {
    const { g, put, onGo } = props
    const [a, b] = put
    const missing = whyNotPush(g.hands[0], put)
    return (
      <button
        type="button"
        class="pl-big yes full"
        disabled={missing !== null}
        onClick={() => a !== undefined && b !== undefined && onGo([a, b])}
      >
        {missing === null ? (
          <>
            <b lang="de">{g.dealer === 0 ? 'Drücken' : 'Weitergeben'}</b>
            <span>{g.dealer === 0 ? 'put them into the skat' : 'hand them on'}</span>
          </>
        ) : (
          <Both
            en={put.length === 1 ? 'Choose one more card' : 'Choose two cards'}
            de={put.length === 1 ? 'noch eine Karte' : 'zwei Karten'}
          />
        )}
      </button>
    )
  },
  ['g', 'put', 'onGo'],
)
