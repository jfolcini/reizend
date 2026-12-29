/** The smaller sheets: menu, score sheet, what is known about a player, the last trick, a saying explained. */
import { onMounted, shallowRef, type VNodeChild } from 'vue'

import { BID_MEANS } from '../../content/glossary.ts'
import { saying } from '../../content/sayings.ts'
import {
  canConcede,
  type Game,
  type GameState,
  highestBidOf,
  knowledge,
  list,
  NULL,
  nextSeat,
  POSITION_DE,
  positionOf,
  RAMSCH,
  type Seat,
  SUIT_NAME,
  type Suit,
  shownVoids,
  signed,
  sumPoints,
  TRUMP,
  viewOf,
} from '../../engine/index.ts'
import { Both } from '../../ui/both.tsx'
import { Hand, SuitIcon, TrickRow } from '../../ui/cards.tsx'
import { component } from '../../ui/component.ts'
import { useFocusOn } from '../../ui/focus.ts'
import { Glossed } from '../../ui/gloss.tsx'
import { rich } from '../../ui/rich.tsx'
import { SpeakButton, useSpeech } from '../../ui/speak.tsx'
import {
  AUCTIONS,
  Choose,
  COACHES,
  RulesChoice,
  SPEEDS,
  STRENGTHS,
  setTalk,
  TALK,
  talkOf,
} from '../choose.tsx'
import { skipsAuction, strengthOf } from '../learn-next.ts'
import { type Settings, setSettings, progress } from '../progress.ts'
import { BalanceTable } from './Balance.tsx'
import { dealNumber } from './deal-number.ts'
import { Portrait } from './Face.tsx'
import { nameOf, PEOPLE, partnerAgainst, type Regular } from './people.ts'
import { AIDS, aidOf, setAid } from './Setup.tsx'
import { hasPubScores, priceOfGivingUp, rowScores, type SheetRow, totals } from './state.ts'
import type { Table } from './table.ts'
import { gameEn } from './words.ts'

const VOICE = [
  { value: 'off', label: 'Off', de: 'aus', about: 'You read what they say.' },
  { value: 'on', label: 'On', de: 'an', about: 'Bids and sayings are read aloud in German.' },
] as const

/** Asks once more, in the place of the button that has just been pressed, and takes the keyboard along. */
const Sure = component(
  (props: { question: string; yes: VNodeChild; onYes: () => void; onNo: () => void }) => {
    const box = shallowRef<HTMLDivElement | null>(null)
    onMounted(() => box.value?.focus({ preventScroll: true }))
    return () => {
      const { question, yes, onYes, onNo } = props
      return (
        <div class="pl-sure" role="group" aria-label="Sure?" tabindex={-1} ref={box}>
          <p>{question}</p>
          <button type="button" class="btn primary" onClick={onYes}>
            {yes}
          </button>
          <button type="button" class="btn" onClick={onNo}>
            <Both side en="Play on" de="weiterspielen" />
          </button>
        </div>
      )
    }
  },
  ['question', 'yes', 'onYes', 'onNo'],
)

export const MenuBody = component(
  (props: {
    table: Table
    settings: Settings
    onSheet: () => void
    onDone: () => void
    onLeave?: (() => void) | undefined
  }) => {
    const ask = shallowRef<'concede' | 'drop' | null>(null)
    const rows = useFocusOn<HTMLDivElement>(
      () => ask.value,
      () => ask.value === null,
    )
    const speech = useSpeech()
    return () => {
      const { table, settings, onSheet, onDone, onLeave } = props
      const { game: g, deal, prefs } = table.state
      const p = progress()
      const mayGiveUp = !!g && g.declarer === 0 && canConcede(g)
      return (
        <div class="pl-menu">
          <div class="pl-rows" ref={rows} tabindex={-1}>
            <button type="button" onClick={onSheet}>
              <Both side en="Score sheet" de="Spielliste" />
            </button>
            {mayGiveUp &&
              (ask.value === 'concede' ? (
                <Sure
                  question={`Give up now and the game is lost: minus ${priceOfGivingUp(g)}${
                    g.contract?.hand ? ', unless the skat changes its value' : ''
                  }. Sure?`}
                  yes={<Both side en="Give up" de="aufgeben" />}
                  onYes={() => {
                    table.act({ type: 'concede' })
                    onDone()
                  }}
                  onNo={() => {
                    ask.value = null
                  }}
                />
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    ask.value = 'concede'
                  }}
                >
                  <Both side en="Give up this game" de="aufgeben" />
                </button>
              ))}
            {g &&
              (ask.value === 'drop' && !table.over ? (
                <Sure
                  question="These cards will be gone. They do not go on the sheet."
                  yes={<Both side en="Put them away" de="weglegen" />}
                  onYes={() => {
                    table.leave()
                    onDone()
                  }}
                  onNo={() => {
                    ask.value = null
                  }}
                />
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    if (!table.over) {
                      ask.value = 'drop'
                      return
                    }
                    table.leave()
                    onDone()
                  }}
                >
                  {deal?.practice === 'puzzle' ? (
                    <Both side en="Put these cards away" de="Karten weglegen" />
                  ) : (
                    <Both side en="New cards and other settings" de="neue Karten" />
                  )}
                </button>
              ))}
            {onLeave && (
              <button type="button" onClick={onLeave}>
                <Both side en="Leave the table" de="aufstehen" />
              </button>
            )}
          </div>
          <Choose
            title="Speed"
            de="das Tempo"
            options={SPEEDS}
            value={settings.speed}
            change={(speed) => setSettings({ speed })}
          />
          <Choose
            title="The coach speaks"
            de="der Trainer meldet sich"
            options={COACHES}
            value={settings.coach}
            change={(coach) => setSettings({ coach })}
          />
          <Choose
            title="Memory aid"
            de="die Merkhilfe"
            options={AIDS}
            value={aidOf(settings.tracker, prefs.test)}
            change={(a) => setAid(table, a)}
          />
          <Choose
            title="Renate and Jupp play like"
            de="spielen wie"
            options={STRENGTHS}
            value={strengthOf(p)}
            change={(strength) => setSettings({ strength })}
          />
          <Choose
            title="The auction, from the next deal on"
            de="das Reizen"
            options={AUCTIONS}
            value={skipsAuction(p) ? 'skip' : 'bid'}
            change={(auction) => setSettings({ auction })}
          />
          <RulesChoice title="The rules, from the next deal on" />
          <Choose
            title="Table talk"
            de="die Sprüche"
            options={TALK}
            value={talkOf(settings)}
            change={setTalk}
          />
          {speech.value && (
            <Choose
              title="Voices"
              de="die Stimmen"
              options={VOICE}
              value={prefs.voice ? 'on' : 'off'}
              change={(x) => table.setPrefs({ voice: x === 'on' })}
            />
          )}
          {g && g.seed > 0 && (
            <p class="pl-small num">
              <Both side en={`Deal number ${dealNumber(g.seed, g.dealer)}`} de="Spielnummer" />
            </p>
          )}
        </div>
      )
    }
  },
  ['table', 'settings', 'onSheet', 'onDone', 'onLeave'],
)

const minus = (n: number): string => (n < 0 ? `−${-n}` : `${n}`)

/** What was played, in the first column of the sheet. */
function RowName({ r }: { r: SheetRow }) {
  const factor = r.factor ?? 1
  const times = factor > 1 ? ` ×${factor}` : ''
  if (r.ramsch)
    return (
      <>
        Ramsch{' '}
        <span class={r.ramsch.some((x) => x > 0) ? 'won' : 'lost'}>
          {signed(r.ramsch.find((x) => x !== 0) ?? 0)}
        </span>
        {times && <small>{times}</small>}
      </>
    )
  if (!r.contract || r.declarer === null)
    return (
      <small>
        <Both en="passed in" de="eingepasst" />
      </small>
    )
  const suit = r.contract.game < 4
  const how = [
    r.tops,
    r.contract.hand && 'hand',
    r.contract.ouvert && 'open',
    factor > 1 && (factor > 2 ? 'Re' : 'Kontra'),
  ].filter(Boolean)
  return (
    <>
      {suit ? <SuitIcon suit={r.contract.game as Suit} /> : gameEn(r.contract).split(',')[0]}{' '}
      <small>{how.join(', ')}</small> <span class={r.won ? 'won' : 'lost'}>{signed(r.score)}</span>
    </>
  )
}

/** The sheet as it is kept at the table: only the declarer's column moves, always with the running total. */
export const ScoreSheet = component(
  (props: { rows: readonly SheetRow[]; onClear?: () => void }) => {
    const sure = shallowRef(false)
    return () => {
      const { rows, onClear } = props
      if (rows.length === 0)
        return (
          <div class="pl-sheet">
            <p class="pl-empty-text">
              Nothing written down yet. After every deal the declarer's score goes on the sheet: the
              value of the game if it is won, minus twice the value if it is lost. After a Ramsch
              the loser writes down his points as a minus.
            </p>
            <BalanceTable />
          </div>
        )
      const sums = totals(rows)
      const pub = hasPubScores(rows)
      const run: [number, number, number] = [0, 0, 0]
      const line = (f: (s: Seat) => string) =>
        ([0, 1, 2] as Seat[]).map((s) => <td key={s}>{f(s)}</td>)
      return (
        <div class="pl-sheet">
          <table class="num">
            <thead>
              <tr>
                <th>
                  <Both en="Game" de="Spiel" />
                </th>
                <th>
                  <Both en="You" de="du" />
                </th>
                <th>{PEOPLE[1].name}</th>
                <th>{PEOPLE[2].name}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => {
                const change = rowScores(r)
                for (const s of [0, 1, 2] as Seat[]) run[s] += change[s]
                const now = [...run]
                return (
                  <tr key={i}>
                    <th scope="row">
                      <RowName r={r} />
                    </th>
                    {line((s) => (change[s] !== 0 || s === r.declarer ? minus(now[s]!) : ''))}
                  </tr>
                )
              })}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">
                  <Both en="Sum" de="Summe" />
                </th>
                {line((s) => minus(sums[s].plain))}
              </tr>
              <tr>
                <th scope="row">
                  <Both en="Won, lost" de="gewonnen, verloren" />
                </th>
                {line((s) => `${sums[s].won}, ${sums[s].lost}`)}
              </tr>
              <tr>
                <th scope="row">
                  <Both en="Tournament" de="Turnier" />
                </th>
                {line((s) => minus(sums[s].tournament))}
              </tr>
            </tfoot>
          </table>
          <p class="pl-small">
            Tournament: the sum, plus 50 for every game won, minus 50 for every game lost, plus 40
            for every game somebody else loses.
            {pub && ' There a Kontra does not count, and a Ramsch does not exist.'}
          </p>
          {onClear &&
            (sure.value ? (
              <div class="pl-sure">
                <p>Tear off this sheet and start a new one?</p>
                <button
                  type="button"
                  class="btn primary"
                  onClick={() => {
                    onClear()
                    sure.value = false
                  }}
                >
                  <Both side en="New sheet" de="neue Liste" />
                </button>
                <button
                  type="button"
                  class="btn"
                  onClick={() => {
                    sure.value = false
                  }}
                >
                  <Both side en="Keep it" de="behalten" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                class="btn"
                onClick={() => {
                  sure.value = true
                }}
              >
                <Both side en="New sheet" de="neue Liste" />
              </button>
            ))}
          <BalanceTable />
        </div>
      )
    }
  },
  ['rows', 'onClear'],
)

/** What it usually means when somebody stops at a number, in a sentence. */
const stopsAt = (n: number): string => {
  const means = BID_MEANS[n]
  return means ? ` That usually means ${means.replaceAll('with/without', 'with or without')}.` : ''
}

/** Everything the learner may know about one of the regulars. */
export function PlayerBody({ g, seat, voids }: { g: GameState; seat: Regular; voids: boolean }) {
  const p = PEOPLE[seat]
  const at = positionOf(seat, g.dealer)
  const top = highestBidOf(g.bidding, seat)
  const passed = g.bidding.history.some((e) => e.seat === seat && e.kind === 'pass')
  const k = g.contract ? knowledge(viewOf(g, 0)) : null
  const out = k ? shownVoids(k, seat) : []
  return (
    <div class="pl-player">
      <div class="pl-portrait">
        <span class="pl-photo">
          <Portrait seat={seat} />
        </span>
        <p>{p.about}</p>
      </div>
      <ul class="pl-facts">
        <li>
          Sits in {at} (<span lang="de">{POSITION_DE[at]}</span>)
          {at === 'forehand'
            ? ' and leads to the first trick.'
            : at === 'rearhand'
              ? ' and dealt.'
              : '.'}
        </li>
        <li>
          {top === 0
            ? passed
              ? 'Passed without a number: nothing that was worth the bid.'
              : 'Has not said a number yet.'
            : passed
              ? rich(
                  `Went up to **${top}** and stopped.${stopsAt(top)}${seat === 2 ? ' With Jupp, take it with a grain of salt.' : ''}`,
                )
              : rich(`Said **${top}** and is still in, so the real limit may be higher.`)}
        </li>
        {g.declarer === seat && <li>Plays alone{g.kontra?.re ? ', and has answered Re' : ''}.</li>}
        {g.kontra?.by === seat && <li>Has said Kontra: expects the game to be lost.</li>}
        {g.ramsch?.shoved.includes(seat) && <li>Has handed the skat on without looking at it.</li>}
        {k && voids && (
          <li>
            {out.length > 0
              ? `Has shown to be out of ${list(out.map((l) => (l === TRUMP ? 'trumps' : SUIT_NAME[l]!)))}.`
              : 'Has followed every suit so far.'}
          </li>
        )}
      </ul>
      {top > 0 && passed && (
        <p class="pl-small">
          What a bid suggests is a habit, not a rule: 22 can hide a long club suit.
        </p>
      )}
    </div>
  )
}

/** Your own seat, your bids, and the two cards only you know. */
export function YouBody({ g, skipped }: { g: GameState; skipped: boolean }) {
  const at = positionOf(0, g.dealer)
  const top = highestBidOf(g.bidding, 0)
  const alone = g.declarer === 0
  const passed = g.ramsch?.passed[0] ?? null
  return (
    <div class="pl-player">
      <ul class="pl-facts">
        <li>
          You sit in {at} (<span lang="de">{POSITION_DE[at]}</span>)
          {at === 'forehand'
            ? ' and lead to the first trick.'
            : at === 'rearhand'
              ? ' and dealt.'
              : '.'}
        </li>
        <li>
          {skipped
            ? top
              ? rich(`The coach bid for you, up to **${top}**.`)
              : 'The coach passed for you, without a number.'
            : top
              ? rich(`You went up to **${top}**.`)
              : 'You passed without a number.'}
        </li>
        <li>
          {alone
            ? 'You play alone.'
            : g.ramsch
              ? 'Everybody plays alone, and the most points lose.'
              : g.declarer === null
                ? 'Nobody plays yet.'
                : `${nameOf(g.declarer)} plays alone, ${nameOf(partnerAgainst(g.declarer))} is your partner.`}
        </li>
      </ul>
      {passed && (
        <div>
          <h3>
            {g.dealer === 0 ? (
              <Both side en="You put into the skat" de="gedrückt" />
            ) : (
              <Both side en={`You handed on to ${nameOf(nextSeat(0))}`} de="weitergegeben" />
            )}
          </h3>
          <Hand cards={passed} size="72px" align="left" />
          <p class="pl-small">
            {g.dealer === 0
              ? `${sumPoints(passed)} points. They go to whoever takes the last trick.`
              : 'Unless they were handed on again, they are still there.'}
          </p>
        </div>
      )}
      {alone && g.pickedUp && g.skat.length === 2 && (
        <div>
          <h3>
            <Both side en="You put away" de="gedrückt" />
          </h3>
          <Hand cards={g.skat} size="72px" align="left" />
          <p class="pl-small">
            {sumPoints(g.skat)} points, and they are already counted for you. At the table only you
            may know them.
          </p>
        </div>
      )}
      {alone && !g.pickedUp && (
        <p class="pl-small">The skat is still closed. Its points count for you at the end.</p>
      )}
    </div>
  )
}

export function LastTrickBody({ g }: { g: GameState }) {
  const t = g.tricks.at(-1)
  if (!t) return null
  return (
    <div class="pl-last">
      <TrickRow
        size="clamp(76px, 24vw, 104px)"
        slots={t.cards.map((c, i) => {
          const seat = ((t.leader + i) % 3) as Seat
          return { c, who: nameOf(seat), note: i === 0 ? 'led' : undefined, win: seat === t.winner }
        })}
      />
      <p>
        {nameOf(t.winner)} took it, <b class="num">{t.points}</b> points.
      </p>
      <p class="pl-small">
        At a real table you may look at the last trick until the next card is played. Not further
        back.
      </p>
    </div>
  )
}

export function SayingBody({ id, seat }: { id: string; seat?: Seat }) {
  const s = saying(id)
  return (
    <div class="pl-sayingbody">
      <q lang="de">{s.de}</q>
      <p class="lit">{s.en}</p>
      <p>{s.means}</p>
      <p class="pl-small">
        {seat !== undefined && seat !== 0 ? `${nameOf(seat)} said it. ` : ''}
        {s.advice ? 'Real advice, you can play by it.' : 'Table music, not advice.'}
        {s.coarse ? ' Coarse, and very common.' : ''}
      </p>
      <SpeakButton text={s.de} label={`Hear it in German: ${s.de}`} />
    </div>
  )
}

/** What the memory aid shows. In a Null it is something else: how many cards of each suit can still come. */
export function StripHelp({ aid, game }: { aid: string; game: Game }) {
  return (
    <div class="pl-help">
      <Glossed>
        {game === NULL ? (
          <>
            <p>
              In a Null there are no trumps, and points mean nothing. What counts are the cards
              still out:
            </p>
            <ul>
              <li>
                <b>Still out.</b> Cards of each suit that you have not seen: neither in your hand
                nor played.
              </li>
              <li>
                <b>What hurts.</b> The declarer can only be caught by a card below his. Once the
                small ones of a suit are gone, that hole is closed.
              </li>
            </ul>
          </>
        ) : (
          <>
            <p>What a good player keeps in mind, in the order you should learn it:</p>
            <ol>
              <li>
                <b>Trumps out.</b> Trumps you have not seen: neither in your hand nor played.
              </li>
              <li>
                <b>{game === RAMSCH ? 'Your points.' : 'Points of your side.'}</b>{' '}
                {game === RAMSCH
                  ? 'Whoever has the most at the end pays.'
                  : 'As declarer with the two cards you put away.'}
              </li>
              <li>
                <b>The eight fulls.</b> White: still out there. Outlined: yours. Faded: gone.
              </li>
              <li>
                <b>Who is out of what.</b> Suits under a name: that player has none left.
              </li>
            </ol>
          </>
        )}
        <p>
          {aid === 'test'
            ? 'It is covered because you asked to be tested. Twice a deal the table asks one question.'
            : 'In the menu you can hide it, or have the table test you instead.'}
        </p>
      </Glossed>
    </div>
  )
}
