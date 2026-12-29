/** Level 7: what a bid gives away, which cards must be where, and the last three tricks. */
import { useState } from 'preact/hooks'

import { SEAT_NAME } from '../../../content/labels.ts'
import {
  BIDS,
  type Card,
  cap,
  cardNameDe,
  cardText,
  type Game,
  isTrump,
  list,
  type Seat,
  sortHand,
  spokenBid,
} from '../../../engine/index.ts'
import { Both, Label } from '../../../ui/both.tsx'
import { Hand } from '../../../ui/cards.tsx'
import { rich } from '../../../ui/rich.tsx'
import { Player, roleOf } from '../../../ui/TrickTable.tsx'
import { Choices, Frame, NumberChoices } from '../frame.tsx'
import { gameWord, word } from '../gen/common.ts'
import { tricksOf } from '../gen/endgame.ts'
import { factText, type LastQuestion, lastQuestion, whyLast } from '../gen/last.ts'
import {
  aboutRebuilt,
  type BlackJacks,
  jacksText,
  type RebuildQuestion,
  rebuildQuestion,
  type StopQuestion,
  stopQuestion,
  whyRebuild,
  whyStop,
} from '../gen/ouvert.ts'
import { type CardMark, CardRows, CardTag, GameChoices, OnTable, TrickList } from '../parts.tsx'
import { ReelTable, useReel } from '../reel.tsx'
import { type DrillProps, type Run, type Spec, useRun } from '../run.ts'
import { Asking, Watching } from './kreuz.tsx'

interface Props<Q> {
  run: Run<Q>
  q: Q
}

// ----------------------------------------------------------------------------------- what the bid gives away

const STOPS: Spec<StopQuestion, null> = {
  id: 'stops-at',
  steps: ['from number to game', 'your jacks help', 'longer runs'],
  make: stopQuestion,
}

export function WhatTheBidGivesAway(p: DrillProps) {
  const run = useRun(STOPS, p)
  return <Stop key={run.n} run={run} q={run.q} />
}

const JACKS: readonly BlackJacks[] = ['both', 'clubs', 'spades', 'neither']

function Stop({ run, q }: Props<StopQuestion>) {
  const done = run.outcome !== null
  const name = SEAT_NAME[q.who]
  const said = BIDS.filter((b) => b <= q.stop)
  const calls = q.who === 2
  return (
    <Frame
      run={run}
      task={
        <>
          {q.kind === 'game'
            ? `What does ${name} want to play?`
            : `Which black jacks does ${name} hold?`}
          <small>Assume both bid to the limit, not further.</small>
        </>
      }
      panel={
        q.kind === 'game' ? (
          <GameChoices onPick={(g) => run.answer(q.games.includes(g) ? 'right' : 'wrong')} />
        ) : (
          <Choices
            cols={2}
            items={[
              { key: 'both', label: <Both en={rich('♣J and ♠J')} de="Kreuz- und Pik-Bube" /> },
              { key: 'clubs', label: <Both en={rich('only ♣J')} de="nur Kreuz-Bube" /> },
              { key: 'spades', label: <Both en={rich('only ♠J')} de="nur Pik-Bube" /> },
              { key: 'neither', label: <Both en="neither" de="keinen von beiden" /> },
            ]}
            onPick={(i) => run.answer(JACKS[i] === q.jacks ? 'right' : 'wrong')}
          />
        )
      }
      feedback={
        done
          ? {
              ...(q.kind === 'game'
                ? { answer: q.games.map(gameWord).join(' or ') }
                : { says: jacksText(q.jacks!) }),
              why: whyStop(q),
            }
          : null
      }
    >
      <div class="d-duel">
        <p>
          {rich(
            calls
              ? `**${name}** calls the numbers, Left says *ja*:`
              : `**${name}** answers Right’s numbers with *ja*:`,
          )}
        </p>
        <ol class="num" aria-label={`Numbers up to ${q.stop}`}>
          {said.map((b) => (
            <li key={b} class={b === q.stop ? 'stop' : undefined}>
              {b}
            </li>
          ))}
          <li class="over">
            <s>{q.next}</s>
          </li>
        </ol>
        <p class="d-duelend">
          {calls ? 'Instead of' : 'At'} <span lang="de">{spokenBid(q.next)}</span>{' '}
          <small>({q.next})</small>: <q lang="de">Weg.</q>
        </p>
      </div>
      {q.hand.length > 0 && (
        <div>
          <p class="cap is-extra">
            <Both en="You hold" de="Du hast" side />
          </p>
          <CardRows
            cards={q.hand}
            glow={(c) => done && q.kind === 'jacks' && c >= 23 && (c & 7) === 7}
            dim={(c) => done && (c & 7) !== 7}
          />
        </div>
      )}
    </Frame>
  )
}

// ---------------------------------------------------------------------------------------- rebuild the hand

const REBUILD: Spec<RebuildQuestion, null> = {
  id: 'rebuild-the-hand',
  steps: ['count the trumps', 'name the cards', 'from memory'],
  make: rebuildQuestion,
}

export function RebuildTheHand(p: DrillProps) {
  const run = useRun(REBUILD, p)
  return <Rebuild key={run.n} run={run} q={run.q} />
}

/** Cards as small white tags that can be switched on and off. */
function TagPicker({
  cards,
  picked,
  onToggle,
}: {
  cards: readonly Card[]
  picked: readonly Card[]
  onToggle: (c: Card) => void
}) {
  return (
    <div
      class="d-picker"
      style={{ '--cols': cards.length > 10 ? 6 : Math.ceil(cards.length / 2) }}
      role="group"
      aria-label="Cards still out"
    >
      {cards.map((c) => (
        <button
          type="button"
          key={c}
          class="d-pick on-card"
          aria-pressed={picked.includes(c)}
          onClick={() => onToggle(c)}
        >
          {rich(cardText(c))}
        </button>
      ))}
    </div>
  )
}

function Rebuild({ run, q }: Props<RebuildQuestion>) {
  const memory = run.step >= 3
  const reel = useReel(memory ? q.tricks : [])
  const [picked, setPicked] = useState<Card[]>([])
  const done = run.outcome !== null
  const count = run.step <= 1
  const partner = SEAT_NAME[q.partner]
  const toggle = (c: Card): void =>
    setPicked(picked.includes(c) ? picked.filter((x) => x !== c) : [...picked, c])
  const check = (): void =>
    run.answer(
      picked.length === q.must.length && picked.every((c) => q.must.includes(c))
        ? 'right'
        : 'wrong',
    )
  const picker = (
    <>
      <TagPicker cards={q.unseen} picked={picked} onToggle={toggle} />
      <button type="button" class="btn primary d-go" disabled={picked.length === 0} onClick={check}>
        <Label en="Check" />
      </button>
    </>
  )
  return (
    <Frame
      run={run}
      task={
        reel.watching ? (
          <>
            Watch the tricks.
            <small>
              {SEAT_NAME[q.declarer]} plays {gameWord(q.game)}, {partner} is your partner. Who runs
              out of what?
            </small>
          </>
        ) : (
          <>
            {count
              ? 'How many trumps does the declarer still hold?'
              : 'Which cards must the declarer still hold?'}
            <small>
              {SEAT_NAME[q.declarer]} plays {gameWord(q.game)}, {partner} is your partner.{' '}
              {cap(word(q.cardsLeft))} cards each are left. No trump and no ace lies in the skat.
            </small>
          </>
        )
      }
      panel={
        reel.watching ? (
          <Watching reel={reel} total={q.tricks.length} hint="" />
        ) : count ? (
          <NumberChoices
            cols={4}
            options={[0, 1, 2, 3, 4, 5, 6, 7]}
            onPick={(n) => run.answer(n === q.trumps ? 'right' : 'wrong')}
          />
        ) : memory ? (
          <Asking reel={reel}>{picker}</Asking>
        ) : (
          picker
        )
      }
      feedback={
        done
          ? {
              ...(count
                ? { answer: String(q.trumps) }
                : run.outcome === 'wrong'
                  ? { answer: list(q.must.map((c) => cardText(c))) }
                  : {}),
              why: count ? whyRebuild(q) : aboutRebuilt(q, picked),
            }
          : null
      }
    >
      {reel.watching ? (
        <ReelTable
          tricks={q.tricks}
          reel={reel}
          hand={q.hand}
          game={q.game}
          declarer={q.declarer}
        />
      ) : (
        <>
          {(!memory || done) && (
            <TrickList
              tricks={q.tricks}
              declarer={q.declarer}
              strong={(c, seat, i) => {
                const t = q.tricks[i]!
                const led = t.cards[0]!
                // Afterwards: the moments in which partner could not follow.
                return (
                  done &&
                  seat === q.partner &&
                  seat !== t.leader &&
                  kind(c, q.game) !== kind(led, q.game)
                )
              }}
            />
          )}
          {count && (
            <div class="d-mine">
              <p class="cap">
                <Both en="You still hold" de="Du hast noch" side />
              </p>
              <p class="d-tags">
                {q.now.map((c) => (
                  <CardTag key={c} c={c} />
                ))}
              </p>
            </div>
          )}
          {done && (
            <div class="d-mine">
              <p class="cap">
                <Both en="The declarer really held" de="Der Alleinspieler hatte wirklich" side />
              </p>
              <p class="d-tags">
                {q.truth.map((c) => (
                  <CardTag key={c} c={c} class={q.must.includes(c) ? 'strong' : ''} />
                ))}
              </p>
            </div>
          )}
          {memory && !done && (
            <div class="d-pile">
              <Hand
                cards={q.tricks.map(() => null)}
                size="var(--reel)"
                label={`${q.tricks.length} tricks, face down`}
              />
            </div>
          )}
        </>
      )}
    </Frame>
  )
}

const kind = (c: Card, game: Game): number => (isTrump(c, game) ? 4 : c >> 3)

// -------------------------------------------------------------------------------------- the last three tricks

const LAST: Spec<LastQuestion, null> = {
  id: 'last-three',
  steps: ['all cards open', 'closed hands', 'inside a trick too'],
  make: lastQuestion,
}

export function LastThree(p: DrillProps) {
  const run = useRun(LAST, p)
  return <Last key={run.n} run={run} q={run.q} />
}

function Last({ run, q }: Props<LastQuestion>) {
  const [chosen, setChosen] = useState<Card | null>(null)
  /** Which line is on the sheet after a wrong answer. */
  const [mineShown, setMineShown] = useState(true)
  const done = run.outcome !== null && chosen !== null
  const alone = q.declarer === 0
  const { ending } = q
  const inside = ending.trick.length > 0
  const choose = (c: Card): void => {
    if (!q.legal.includes(c)) return
    setChosen(c)
    run.answer(c === q.answer ? 'right' : 'wrong')
  }
  // After a wrong answer: first what happens to the chosen card, then the line that wins.
  const wrong = done && chosen !== q.answer
  const shown = wrong && mineShown ? chosen : q.answer
  const line = q.lines.get(shown)!
  const open = q.closed === null || done
  const marks = new Map<Card, CardMark>(
    done ? [[chosen, chosen === q.answer ? 'yes' : 'no'] as [Card, CardMark]] : [],
  )
  const sheet = tricksOf(ending, line.cards)
  const mine = (winner: Seat): boolean => (winner === q.declarer) === alone
  return (
    <Frame
      run={run}
      task={
        <>
          You need {q.need} of the {q.left} points that are left.
          <small>
            {alone
              ? `You play ${gameWord(q.game)} alone`
              : `You defend against ${gameWord(q.game)}, ${SEAT_NAME[q.declarer]} plays alone`}
            {inside ? '. It is your turn.' : '. You lead.'} One card gets there.
          </small>
        </>
      }
      panel={
        <p class="d-hint">
          {q.closed
            ? 'Place the other cards first, then play it through in your head.'
            : 'Play it through in your head before you touch a card.'}
        </p>
      }
      feedback={done ? { answer: cardText(q.answer), why: whyLast(q, chosen) } : null}
    >
      {open ? (
        <div class="d-ends">
          {([1, 2] as Seat[]).map((s) => (
            <div key={s}>
              <p>
                <Player seat={s} tags={[roleOf(s, q.declarer)]} />
              </p>
              <CardRows
                cards={sortHand(ending.hands[s], q.game)}
                cols={3}
                label={`${SEAT_NAME[s]} holds`}
              />
            </div>
          ))}
        </div>
      ) : (
        <div class="d-facts">
          <p>
            {ending.hands[1].length === ending.hands[2].length
              ? `Still out, ${word(ending.hands[1].length)} each:`
              : `Left holds ${word(ending.hands[1].length)} of these, Right ${word(ending.hands[2].length)}:`}
          </p>
          <p class="d-tags is-row">
            {q.closed!.unseen.map((c) => (
              <CardTag key={c} c={c} />
            ))}
          </p>
          {factText(q).map((x) => (
            <p key={x}>{x}</p>
          ))}
        </div>
      )}
      {inside && !done && <OnTable cards={ending.trick} leader={ending.leader} />}
      {wrong && (
        <div class="d-seg" role="group" aria-label="How it goes on">
          <button type="button" aria-pressed={mineShown} onClick={() => setMineShown(true)}>
            <Both en={<>After {rich(cardText(chosen))}</>} de={`Nach ${cardNameDe(chosen)}`} />
          </button>
          <button type="button" aria-pressed={!mineShown} onClick={() => setMineShown(false)}>
            <Both en={<>After {rich(cardText(q.answer))}</>} de={`Nach ${cardNameDe(q.answer)}`} />
          </button>
        </div>
      )}
      {done ? (
        <TrickList
          tricks={sheet}
          declarer={q.declarer}
          head={{ en: 'you get', de: 'du bekommst' }}
          strong={(c) => c === shown}
          lines={sheet.map((t, i) => ({
            change: mine(t.winner) ? `+${t.points}` : undefined,
            after: sheet.slice(0, i + 1).reduce((n, x) => n + (mine(x.winner) ? x.points : 0), 0),
          }))}
        />
      ) : null}
      <CardRows
        cards={q.hand}
        cols={3}
        onTap={choose}
        disabled={done}
        marks={marks}
        glow={(c) => done && c === q.answer}
        dim={(c) => !q.legal.includes(c)}
      />
    </Frame>
  )
}
