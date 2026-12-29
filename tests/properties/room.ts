/**
 * A table whose clock and whose players are in the hands of the test. Every question to a computer player stays open until
 * somebody answers it: sooner or later, one way or another, or not at all. Time passes only when it is told to.
 *
 * The room watches every change of state and complains as soon as something is said that cannot be: a card out of nowhere, a
 * deal that counts twice, a regular who has changed their mind.
 */
import { expect, vi } from 'vitest'
import { watch } from 'vue'

import { simplePush } from '../../src/ai/ramsch.ts'
import {
  bidAction,
  pushAction,
  simpleBid,
  simpleDeclare,
  simpleKontra,
  simplePlay,
} from '../../src/ai/simple.ts'
import type { Ai, BidAdvice } from '../../src/ai/types.ts'
import { limitFor } from '../../src/app/play/people.ts'
import type { Saved } from '../../src/app/play/saved.ts'
import {
  actionCode,
  type Deal,
  mayKontra,
  owesAnswer,
  type Prefs,
  positionBefore,
  replayLog,
  skipping,
  type TableState,
  whoMayDouble,
} from '../../src/app/play/state.ts'
import { type Deps, Table } from '../../src/app/play/table.ts'
import { DEFAULTS, type GameRecord } from '../../src/app/progress.ts'
import {
  type Action,
  apply,
  type Card,
  cardsCode,
  type GameState,
  legalCards,
  nextSeat,
  OFFICIAL_RULES,
  rng,
  type Seat,
  toAct,
  type View,
  viewOf,
} from '../../src/engine/index.ts'
import { actor } from './learner.ts'

type Method = 'bid' | 'skat' | 'declare' | 'push' | 'kontra' | 'play' | 'act'
interface Question {
  method: Method
  view: View
  /** The table is waiting. `mood` picks one of the answers that make sense; 0 is that of the rule-of-thumb player. */
  answer: (mood: number) => void
  refuse: () => void
}

/** Milliseconds, all of them multiples of the smallest step. */
const STEP = 10
const PATIENCE = 400
const PACE = { word: 20, card: 30, trick: 50, sweep: 10 }

export class Room {
  table!: Table
  settings: ReturnType<Deps['settings']> = {
    ...DEFAULTS.settings,
    strength: 'club',
    auction: 'bid',
    house: OFFICIAL_RULES,
    suitsOnly: false,
  }
  questions: Question[] = []
  recorded: GameRecord[] = []
  /** What a reload would find. */
  store: string | null = null
  /** Rows that have to be on the sheet, and deals that have to be in the history once the coach has finished. */
  rows = 0
  counted = 0
  /** What went wrong while nobody was looking. */
  complaints: string[] = []

  private readonly random: () => number
  private readonly onRejection = (e: unknown): void => {
    this.complaints.push(`Nobody caught: ${e instanceof Error ? e.stack : String(e)}`)
  }
  private page = 0
  private before!: TableState
  /** What the regulars have done in the positions of these cards. */
  private readonly minds = new Map<string, string>()
  /** How high somebody has been told to go with a hand. */
  private readonly limits = new Map<string, number>()

  constructor(seed: number, settings: Partial<Room['settings']> = {}, prefs: Partial<Prefs> = {}) {
    vi.useFakeTimers({ now: 1_000_000, toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    process.on('unhandledRejection', this.onRejection)
    this.random = rng(seed)
    this.settings = { ...this.settings, ...settings }
    this.open(null)
    this.table.setPrefs(prefs)
  }

  leaveForGood(): void {
    process.off('unhandledRejection', this.onRejection)
    vi.useRealTimers()
  }

  /** Opens the page. The page before it is dead: its clock has stopped, and nobody hears what it still says. */
  open(saved: Saved | null): void {
    const page = ++this.page
    const here = (): boolean => page === this.page
    vi.clearAllTimers()
    this.questions = []
    this.table = new Table(
      {
        ai: this.players(here),
        settings: () => this.settings,
        random: this.random,
        pace: () => PACE,
        patience: PATIENCE,
        save: (s) => {
          if (here()) this.store = JSON.stringify(s)
        },
        recordGame: (g) => {
          if (here()) this.recorded.push(g)
        },
        recordDrill: () => {},
      },
      saved,
    )
    this.before = this.table.state
    this.minds.clear()
    const { table } = this
    watch(
      () => table.state,
      () => {
        if (here()) this.watch()
      },
      { flush: 'sync' },
    )
  }

  /** Closes the page and opens it again. Cards, sheet and wishes are as they were. */
  reload(): void {
    const { game } = this.table.state
    const written = JSON.stringify(this.table.snapshot())
    this.open(this.store === null ? null : (JSON.parse(this.store) as Saved))
    expect(this.table.state.game).toEqual(game)
    if (this.store !== null) expect(JSON.stringify(this.table.snapshot())).toBe(written)
    this.table.wake()
  }

  private players(here: () => boolean): Ai {
    const ask =
      (method: Method) =>
      (view: View): Promise<never> =>
        new Promise((resolve, reject) => {
          if (!here()) return
          this.complainIf(() => this.watchQuestion(view))
          const mine = this.questions
          const close = (): void => {
            mine.splice(mine.indexOf(question), 1)
          }
          const question: Question = {
            method,
            view,
            answer: (mood) => {
              close()
              const answer = ANSWERS[method](view, mood)
              if (method === 'bid') this.noteLimit(view, answer as BidAdvice)
              resolve(answer as never)
            },
            refuse: () => {
              close()
              reject(new Error('The worker has died.'))
            },
          }
          mine.push(question)
        })
    return {
      bid: ask('bid'),
      skat: ask('skat'),
      declare: ask('declare'),
      push: ask('push'),
      kontra: ask('kontra'),
      play: ask('play'),
      act: ask('act'),
      openValues: async () => [],
      dispose() {},
    }
  }

  // -- time ---------------------------------------------------------------------------------------------------

  /** Lets everybody finish what can be done at once. */
  breathe = (): Promise<void> => new Promise((resolve) => setImmediate(resolve))

  /** Time passes in small steps, because what happens in one of them may be the reason for something in the next. */
  async wait(ms: number): Promise<void> {
    for (let t = 0; t < ms; t += STEP) {
      vi.advanceTimersByTime(STEP)
      await this.breathe()
    }
  }

  /** Every question is answered and all the time passes that anybody needs. Afterwards it is up to the learner. */
  async settle(): Promise<void> {
    for (let i = 0; i < 3000; i++) {
      // oxlint-disable-next-line unicorn/no-useless-spread -- a copy, because an answered question leaves the list
      for (const q of [...this.questions]) q.answer(0)
      await this.breathe()
      if (this.questions.length > 0) continue
      if (vi.getTimerCount() === 0) return
      vi.advanceTimersToNextTimer()
      await this.breathe()
    }
    throw new Error(`The table does not come to rest: ${JSON.stringify(this.situation())}`)
  }

  situation(): unknown {
    const { deal, game, shuffling, thinking, quiz, done } = this.table.state
    const log = deal?.log.map(actionCode).join(' ')
    return {
      log,
      phase: game?.phase,
      shuffling,
      thinking,
      quiz: !!quiz,
      done: !!done,
      open: this.questions.length,
    }
  }

  // -- what always holds --------------------------------------------------------------------------------------

  /** Called at every change of state. */
  private watch(): void {
    const [old, now] = [this.before, this.table.state]
    this.before = now
    this.complainIf(() => {
      alwaysTrue(now)
      this.watchSheet(old, now)
      this.watchRegulars(old, now)
    })
  }

  /** Nothing is thrown here: the table would take it for its own mistake, or swallow it. */
  private complainIf(check: () => void): void {
    try {
      check()
    } catch (e) {
      this.complaints.push(e instanceof Error ? e.message : String(e))
    }
  }

  /** While the dealer is not looking for cards that fit, all questions are about the cards on the table. */
  private watchQuestion(v: View): void {
    const { deal, shuffling } = this.table.state
    if (shuffling) return
    const hands = deal ? positionsOf(deal).map((g) => g.hands[v.seat]) : []
    const known = hands.some((h) => cardsCode(h) === cardsCode(v.hand))
    expect(known, `seat ${v.seat} is asked about cards that nobody holds`).toBe(true)
  }

  private noteLimit(v: View, advice: BidAdvice): void {
    if (v.seat === 0) return
    const hand = handOf(v.seat, v.hand)
    this.limits.set(hand, Math.max(limitFor(v.seat, advice), this.limits.get(hand) ?? 0))
  }

  private watchSheet(old: TableState, now: TableState): void {
    const [a, b] = [old.deal, now.deal]
    if (b?.scored && !a?.scored) {
      expect(b.practice, 'practice does not count').toBeNull()
      expect(now.game?.phase, 'a deal counts when it is over').toBe('done')
      expect(now.dealer, 'the deal goes on to the next player').toBe(nextSeat(now.game!.dealer))
      this.rows++
      this.counted++
    }
    if (now.sheet.length === 0) this.rows = 0
    expect(now.sheet.length, 'rows on the sheet').toBe(this.rows)
  }

  private watchRegulars(old: TableState, now: TableState): void {
    const [a, b] = [old.deal, now.deal]
    // New cards, or those of somebody else. For the same cards once more nobody thinks again.
    if (b && a?.base !== b.base && b.practice !== 'again') this.minds.clear()
    if (!a || !b || !old.game || a.base !== b.base || b.log.length !== a.log.length + 1) return
    const action = b.log.at(-1)!
    const seat = actor(old.game, action)
    if (!seat) return
    // However often a card is taken back: the same position, the same answer.
    const where = a.log.map(actionCode).join(' ')
    const does = actionCode(action)
    const did = this.minds.get(where)
    if (did !== undefined)
      expect(does, `a regular has changed their mind after "${where}"`).toBe(did)
    this.minds.set(where, does)
    if (action.type !== 'bid' && action.type !== 'hold') return
    const value = action.type === 'bid' ? action.value : old.game.bidding.value
    const v = viewOf(old.game, seat)
    const limit = Math.max(limitFor(seat, simpleBid(v)), this.limits.get(handOf(seat, v.hand)) ?? 0)
    expect(value, `seat ${seat} bids on cards that somebody else has, or had`).toBeLessThanOrEqual(
      limit,
    )
  }

  /** Called after every command. */
  inspect(): void {
    const { state } = this.table
    if (this.complaints.length > 0) throw new Error(this.complaints.join('\n'))
    const { deal, game } = state
    if (deal && game) {
      expect(replayLog(deal.base, deal.log), 'the game is what the log says').toEqual(game)
      for (const m of deal.moves) {
        expect(deal.log[m.at], 'a move is a part of the log').toEqual(m.action)
        expect(actor(positionBefore(deal, m), m.action), 'the learner’s moves are their own').toBe(
          0,
        )
      }
      const places = deal.moves.map((m) => m.at)
      expect(places).toEqual([...new Set(places)].toSorted((a, b) => a - b))
      expect(new Set(deal.moves.map((m) => m.id)).size).toBe(deal.moves.length)
    }
    if (this.store !== null)
      expect(JSON.parse(this.store), 'nothing would be lost now').toEqual(
        JSON.parse(JSON.stringify(this.table.snapshot())),
      )
    expect(this.recorded.length, 'deals in the history').toBeLessThanOrEqual(this.counted)
  }

  /** Called when the table has come to rest: somebody has to have a reason to wait. */
  inspectRest(asleep: boolean): void {
    this.inspect()
    const { state } = this.table
    const { deal, game: g, quiz } = state
    if (asleep) return
    expect(state.shuffling, 'somebody is still shuffling').toBe(false)
    if (!deal || !g || quiz) return
    expect(state.thinking, 'somebody is still thinking').toBeNull()
    expect(state.done, 'a trick has been left on the table').toBeNull()
    if (g.phase === 'done') {
      expect([this.table.over, deal.closed], 'the deal is over and has been closed').toEqual([
        true,
        true,
      ])
      expect(deal.recorded, 'a deal that counts is in the history').toBe(deal.scored)
    } else {
      expect(
        this.table.myTurn || owesAnswer(state),
        `nobody moves: ${JSON.stringify(this.situation())}`,
      ).toBe(true)
      if (owesAnswer(state)) expect(state.doubling, 'the coach has an opinion on Re').not.toBeNull()
      else expect(state.advice, 'the coach has an opinion').not.toBeNull()
      if (mayKontra(g)) expect(state.doubling, 'the coach has an opinion on Kontra').not.toBeNull()
    }
    for (const m of deal.moves)
      if (m.action.type !== 'concede')
        expect(m.advice, `no opinion on ${actionCode(m.action)}`).not.toBeNull()
    expect(this.recorded.length, 'deals in the history').toBe(this.counted)
  }
}

/** From the first position of a deal to the one on the table. */
function positionsOf(d: Deal): GameState[] {
  const all = [d.base]
  for (const a of d.log) all.push(apply(all.at(-1)!, a))
  return all
}

const handOf = (seat: Seat, hand: readonly Card[]): string => `${seat}: ${cardsCode(hand)}`

function alwaysTrue(s: TableState): void {
  const { deal, game: g } = s
  expect(deal === null, 'cards without a deal, or a deal without cards').toBe(g === null)
  s.bubbles.forEach((b, seat) => {
    if (b) expect(b.seat).toBe(seat)
  })
  if (!deal || !g) {
    expect(
      [s.done, s.thinking, s.advice, s.doubling, s.quiz],
      'something is left of the last deal',
    ).toEqual(Array.from({ length: 5 }, () => null))
    return
  }
  expect(s.shuffling).toBe(false)
  if (s.done) {
    const last = g.tricks.at(-1)
    expect({ ...s.done, leaving: false }, 'another trick than the last one').toEqual({
      ...last,
      leaving: false,
    })
    expect(g.trick).toEqual([])
  }
  if (s.thinking !== null) {
    const waited = toAct(g) === s.thinking || whoMayDouble(s).includes(s.thinking as 1)
    expect(waited, 'somebody is thinking who has nothing to decide').toBe(true)
  }
  if (s.advice) {
    expect(toAct(g), 'advice for somebody else').toBe(0)
    expect(skipping(s), 'advice in an auction that nobody sees').toBe(false)
    expect(s.advice.kind).toBe(g.phase === 'bidding' ? 'bid' : g.phase)
    if (s.advice.kind === 'play') {
      const legal = legalCards(g.hands[0], g.trick, g.contract!.game)
      expect(
        new Set(s.advice.data.options.map((o) => o.card)),
        'advice for another position',
      ).toEqual(new Set(legal))
    }
  }
  if (s.doubling) expect(mayKontra(g) || owesAnswer(s), 'too late to double').toBe(true)
  if (s.quiz)
    expect([g.phase, g.trick.length, s.done], 'a question in the middle of a trick').toEqual([
      'play',
      0,
      null,
    ])
  if (deal.closed) expect(g.phase).toBe('done')
  if (deal.recorded) expect(deal.scored).toBe(true)
  expect(deal.heard.length, 'too much talk').toBeLessThanOrEqual(2)
}

/** Answers that make sense, but not always the same one: whoever is asked twice may come to another result. */
const ANSWERS: Record<Method, (v: View, mood: number) => unknown> = {
  bid(v, mood) {
    const advice = simpleBid(v)
    return mood % 3 === 0 ? advice : { ...advice, limit: [0, 18, 24, 48][(mood >> 2) % 4] }
  },
  skat: (_v, mood) => ({ pickup: mood % 4 < 3, hand: null, pickupExpected: 10 + (mood % 20) }),
  declare: (v, mood) => ({ options: turnedBy(simpleDeclare(v), mood) }),
  push: (v, mood) => (v.hand.length < 12 ? { look: mood % 3 < 2, options: [] } : simplePush(v)),
  kontra: (v, mood) => ({ ...simpleKontra(v), ...(mood === 0 ? {} : { say: mood % 2 === 0 }) }),
  // Now and then the coach was in a hurry and has looked at a few layouts only.
  play: (v, mood) => ({
    options: turnedBy(simplePlay(v).options, mood),
    samples: [90, 90, 5, 0][mood % 4],
  }),
  act(v, mood): Action {
    switch (v.phase) {
      case 'bidding': {
        return bidAction(v, simpleBid(v).limit)
      }
      case 'push': {
        return v.hand.length < 12 && mood % 3 === 2 ? { type: 'shove' } : pushAction(simplePush(v))
      }
      case 'skat': {
        return { type: 'pickup' }
      }
      case 'declare': {
        const [best] = turnedBy(simpleDeclare(v), mood)
        return { type: 'declare', contract: best!.contract, discard: best!.discard! }
      }
      default: {
        // One in ten is a card that this player does not even hold. The table has to cope with that.
        return {
          type: 'play',
          card: mood % 10 === 9 ? 99 : turnedBy(simplePlay(v).options, mood)[0]!.card,
        }
      }
    }
  },
}
const turnedBy = <T>(all: readonly T[], n: number): T[] =>
  all.map((_, i) => all[(i + n) % all.length]!)
