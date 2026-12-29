/**
 * The game without a picture. Deals, lets the two computer players act at a readable pace, remembers the
 * learner's decisions and takes them back, and collects the coach's opinion in the background.
 *
 * A deal is a starting position plus a log of actions, so any earlier moment can be rebuilt. Everything that
 * makes running work obsolete (a card, a take-back, a new deal) raises `turn`; whoever comes back from an
 * `await` and finds another number there simply stops.
 */
import { heardBy } from '../../ai/defense.ts'
import type { Ai, Strength } from '../../ai/types.ts'
import {
  type Action,
  apply,
  type Contract,
  type GameState,
  GRAND,
  type HouseRules,
  NULL,
  newGame,
  nextSeat,
  type Seat,
  toAct,
  tournamentScores,
  viewOf,
} from '../../engine/index.ts'
import type { GameRecord, Settings } from '../progress.ts'
import { deal as dealCards, kontraQuestion, rulesFor } from './dealing.ts'
import { endOf, eventOf } from './events.ts'
import { Judge } from './judge.ts'
import { memoryQuestion, quizTricks } from './memory.ts'
import type { Regular } from './people.ts'
import { Patience, Regulars } from './regulars.ts'
import { tally } from './review.ts'
import type { Saved } from './saved.ts'
import {
  type Advice,
  actionCode,
  type Bubble,
  callsOf,
  type Deal,
  type Move,
  mayKontra,
  owesAnswer,
  type Pace,
  type Prefs,
  positionBefore,
  replayLog,
  restarted,
  rowScores,
  sheetRow,
  skipping,
  type TableState,
  turned,
  whoMayDouble,
  wordOf,
} from './state.ts'
import { type Occasion, occasions, speak, verdicts } from './talk.ts'
import { gameDe, gameEn } from './words.ts'

export interface Deps {
  ai: Ai
  /** With the choices that may still be open made for the learner. */
  settings: () => Settings & {
    strength: Strength
    auction: 'skip' | 'bid'
    house: HouseRules
    /** Grand and Null have not come up in the lessons yet. */
    suitsOnly: boolean
  }
  random: () => number
  pace: (s: Settings['speed']) => Pace
  /** How long to wait for a computer player before the rule-of-thumb player steps in. */
  patience: number
  save: (s: Saved) => void
  recordGame: (g: GameRecord) => void
  recordDrill: (id: string, right: boolean, streak: number) => void
}

const RECENT = 16
/** So often the cards are dealt anew because the skat has made another game of them. */
const MOST_REDEALS = 6
type Bubbles = [Bubble | null, Bubble | null, Bubble | null]
const SILENT: TableState['bubbles'] = [null, null, null]
/** Nothing on the table, nothing said, nobody thinking. */
const CLEAR = {
  done: null,
  thinking: null,
  shuffling: false,
  advice: null,
  doubling: null,
  quiz: null,
  bubbles: SILENT,
} satisfies Partial<TableState>

/** Kontra, Re and giving up may be said out of turn, but only for oneself. Everything else waits for its turn. */
function isMine(g: GameState, a: Action, myTurn: boolean): boolean {
  if (a.type === 'kontra') return a.seat === 0
  return a.type === 're' || a.type === 'concede' ? g.declarer === 0 : myTurn
}

export class Table {
  state: TableState
  /** Raised by everything that happens at the table. */
  turn = 0
  private readonly deps: Deps
  private readonly regulars: Regulars
  private readonly judge: Judge
  private readonly listeners = new Set<() => void>()
  private count = 0
  private skip: (() => void) | null = null
  /** A saying was just heard: give it a moment before the next card. */
  private linger = 0
  private asleep = false
  private redeals = 0

  constructor(deps: Deps, saved?: Saved | null) {
    this.deps = deps
    const patience = new Patience(deps.patience)
    this.regulars = new Regulars(deps.ai, () => deps.settings().strength, patience)
    this.judge = new Judge(this, deps.ai, patience)
    this.state = this.opened(saved ?? null)
  }

  /** The table as it was left, or an empty one. */
  private opened(saved: Saved | null): TableState {
    const deal = saved?.deal ?? null
    const game = deal && replayLog(deal.base, deal.log)
    this.count += Math.max(0, ...(deal?.moves ?? []).map((m) => m.id))
    return {
      ...CLEAR,
      deal,
      game,
      bubbles: game ? callsOf(game, () => ++this.count) : SILENT,
      sheet: saved?.sheet ?? [],
      prefs: saved?.prefs ?? { wish: 'any', test: false, voice: false },
      dealer: saved?.dealer ?? (Math.floor(this.deps.random() * 3) as Seat),
      recent: saved?.recent ?? [],
      streaks: saved?.streaks ?? {},
      event: '',
    }
  }

  /** Somebody has played on in another window: what lies here is out of date. */
  reopen(saved: Saved): void {
    this.turn++
    this.skip?.()
    this.forget()
    this.state = this.opened(saved)
    for (const f of this.listeners) f()
    // Plays on, and asks for the opinions that had not arrived in the other window.
    if (!this.asleep) this.wake()
  }

  /**
   * Somebody is playing in another window while this one is in sight. Its sheet is the one to go on with, or the next card here
   * would write the old one over it. The cards on this table stay. Nothing is saved: the other window has done that.
   */
  takeOver({ sheet, dealer, recent, streaks }: Saved): void {
    this.state = { ...this.state, sheet, dealer, recent, streaks }
    // oxlint-disable-next-line unicorn/no-useless-spread -- a copy, because a listener may leave while it is called
    for (const f of [...this.listeners]) f()
  }

  // -- outside view -----------------------------------------------------------------------------------------

  subscribe(f: () => void): () => void {
    this.listeners.add(f)
    return () => this.listeners.delete(f)
  }

  /** What has to survive a reload. */
  snapshot(): Saved {
    const { deal, sheet, prefs, dealer, recent, streaks } = this.state
    return { v: 1, deal, sheet, prefs, dealer, recent, streaks }
  }

  /** The deal is finished and the last trick has been taken away. */
  get over(): boolean {
    return this.state.game?.phase === 'done' && !this.state.done
  }

  /** Not while a regular may still double: that has to be said before the next card. */
  get myTurn(): boolean {
    const { game, quiz } = this.state
    if (!game || quiz || skipping(this.state) || toAct(game) !== 0) return false
    return whoMayDouble(this.state).length === 0
  }

  get canTakeBack(): boolean {
    return (this.state.deal?.moves.length ?? 0) > 0
  }

  // -- dealing ----------------------------------------------------------------------------------------------

  /** A new deal. Without a number the cards are shuffled until the wish fits. */
  async next(opts: { seed?: number; dealer?: Seat } = {}): Promise<void> {
    this.flush()
    const my = ++this.turn
    this.skip?.()
    this.forget()
    const dealer = opts.dealer ?? this.state.dealer
    const { wish } = this.state.prefs
    const { house, pub, suitsOnly } = this.deps.settings()
    const rules = rulesFor(wish, house, pub)
    if (opts.seed !== undefined)
      return this.begin(newGame(opts.seed, dealer, undefined, rules), null, true)
    this.set({ ...CLEAR, shuffling: true, deal: null, game: null, event: 'Shuffling.' })
    const base = await dealCards(wish, dealer, rules, {
      random: this.deps.random,
      mine: (g) => this.judge.outlook(g),
      theirs: (g, seat) => this.regulars.outlook(g, seat),
      suitsOnly,
      forget: () => this.forget(),
      live: () => my === this.turn,
    })
    if (base && my === this.turn) this.begin(base, null, false)
  }

  /** The same cards once more. The others play as before as long as you do. */
  again(): void {
    const d = this.state.deal
    if (!d) return
    this.flush()
    const puzzle = d.practice === 'puzzle'
    this.begin(puzzle ? d.base : restarted(d.base), puzzle ? 'puzzle' : 'again')
  }

  /** The same deal from another chair: you get the cards seat `k` had. */
  playAs(k: 1 | 2): void {
    const d = this.state.deal
    if (!d) return
    this.flush()
    this.forget()
    this.begin(turned(d.base, k), 'seat')
  }

  /** Start in the middle of a given game. With `start` false the table waits for `wake`. */
  playFrom(g: GameState, start = true): void {
    this.forget()
    if (!start) this.asleep = true
    this.begin(g, 'puzzle')
  }

  /** Put the cards away and go back to the choices before a deal. */
  leave(): void {
    this.flush()
    this.turn++
    this.skip?.()
    this.forget()
    this.set({ ...CLEAR, deal: null, game: null, event: '' })
  }

  private forget(): void {
    this.regulars.forget()
    this.judge.forget()
  }

  private begin(base: GameState, practice: Deal['practice'], given = practice !== null): void {
    const { random, settings } = this.deps
    // A puzzle about the auction is about nothing else, so nobody bids for the learner there.
    const skip = base.phase === 'bidding' && practice !== 'puzzle' && settings().auction === 'skip'
    const deal: Deal = {
      base,
      log: [],
      moves: [],
      practice,
      scored: false,
      recorded: false,
      closed: false,
      talkLeft: random() < 0.4 ? 2 : 1,
      heard: [],
      quizAfter: quizTricks(random),
      lastQuiz: '',
      skip,
      given,
      settled: null,
      silent: null,
      chance: null,
    }
    this.turn++
    this.linger = 0
    this.set({
      ...CLEAR,
      deal,
      game: base,
      bubbles: callsOf(base, () => ++this.count),
      event: skip
        ? 'Shuffling.'
        : base.ramsch
          ? 'New cards. Everybody has passed: Ramsch.'
          : 'New cards.',
    })
    void this.run()
  }

  // -- the learner ------------------------------------------------------------------------------------------

  /** The learner's word, declaration or card. Returns the reason if it is not possible. */
  act(a: Action): string | null {
    const { game: g, deal: d, quiz, done } = this.state
    if (!g || !d || quiz || skipping(this.state)) return 'Not now.'
    if (!isMine(g, a, this.myTurn)) return 'It is not your turn yet.'
    try {
      apply(g, a)
    } catch (e) {
      return (e as Error).message
    }
    if (done && this.quizDue()) {
      // The table has a question first; the trick is cleared away at once and the question appears.
      this.skip?.()
      return null
    }
    this.turn++
    this.skip?.()
    const move: Move = { id: ++this.count, at: d.log.length, action: a, advice: null, review: null }
    const key = this.key()
    this.commit(a, 0, move)
    if (a.type !== 'concede') void this.judge.judge(move, g, key)
    void this.run()
    return null
  }

  /** The learner leaves a Kontra unanswered. */
  playOn(): void {
    const { deal } = this.state
    if (!deal || !owesAnswer(this.state)) return
    this.set({ deal: { ...deal, silent: deal.log.length }, doubling: null })
    void this.run()
  }

  /** Back to the learner's previous decision, whatever has happened since. */
  takeBack(): void {
    const m = this.state.deal?.moves.at(-1)
    if (m) this.rewind(m.id)
  }

  /** Back to one particular decision. After the deal has been scored this is practice. */
  rewind(id: number): void {
    const m = this.state.deal?.moves.find((x) => x.id === id)
    if (!m) return
    this.flush()
    this.turn++
    this.skip?.()
    const d = this.state.deal!
    const log = d.log.slice(0, m.at)
    const game = replayLog(d.base, log)
    this.linger = 0
    this.set({
      ...CLEAR,
      deal: {
        ...d,
        log,
        moves: d.moves.filter((x) => x.at < m.at),
        practice: d.scored ? 'rewind' : d.practice,
        closed: false,
        settled: null,
        silent: d.silent !== null && d.silent <= log.length ? d.silent : null,
        chance: d.chance && d.chance.at < log.length ? d.chance : null,
      },
      game,
      bubbles: callsOf(game, () => ++this.count),
      event: 'Taken back.',
    })
    void this.run()
  }

  /** Ends the current pause. */
  hurry(): void {
    this.linger = 0
    this.skip?.()
  }

  /** Removes what has been read. A word of the auction stays as long as the auction runs. */
  hush(n: number): void {
    const auction = this.state.game?.phase !== 'play'
    const bubbles = this.state.bubbles.map((b) =>
      b?.n !== n ? b : b.call && auction ? (b.say ? { ...b, say: null } : b) : null,
    ) as Bubbles
    if (bubbles.some((b, i) => b !== this.state.bubbles[i])) this.set({ bubbles })
  }

  /** Somebody at the table comments on the silence. */
  nudge(): void {
    if (this.myTurn && this.state.game?.phase === 'play' && !this.state.bubbles.some((b) => b?.say))
      this.talk([{ cue: 'slow', by: [2, 1], chance: 1 }], true)
  }

  answer(i: number): void {
    const { quiz, streaks, deal } = this.state
    if (quiz?.picked !== null || !deal) return
    const right = i === quiz.q.answer
    const streak = right ? (streaks[quiz.q.id] ?? 0) + 1 : 0
    this.set({ quiz: { ...quiz, picked: i }, streaks: { ...streaks, [quiz.q.id]: streak } })
    this.deps.recordDrill(quiz.q.id, right, streak)
  }

  closeQuiz(): void {
    if (!this.state.quiz) return
    this.set({ quiz: null })
    void this.run()
  }

  setPrefs(p: Partial<Prefs>): void {
    this.set({ prefs: { ...this.state.prefs, ...p } })
  }

  clearSheet(): void {
    this.set({ sheet: [] })
  }

  // -- the loop ---------------------------------------------------------------------------------------------

  /** Stop while nobody is looking (another tab of the app is open). */
  sleep(): void {
    this.asleep = true
    this.turn++
    this.skip?.()
    this.set({ thinking: null, shuffling: false })
  }

  /** Go on, also after a reload. */
  wake(): void {
    this.asleep = false
    const { deal, game } = this.state
    if (!deal || !game) return
    // Opinions that had not arrived before the page went away.
    for (const m of deal.moves)
      if (!m.advice && m.action.type !== 'concede')
        void this.judge.judge(m, positionBefore(deal, m), this.key(m.at))
    if (this.over) void this.judge.reconsider()
    void this.run()
  }

  private async run(): Promise<void> {
    if (this.asleep) return
    const my = ++this.turn
    const live = (): boolean => my === this.turn
    if (!(await this.clearTrick(live))) return
    while (live() && (await this.step(live)));
  }

  /** One word or card of somebody else. False if it is up to the learner now, or if the deal is over. */
  private async step(live: () => boolean): Promise<boolean> {
    const { game: g, deal, quiz } = this.state
    if (!g || !deal || quiz) return false
    if (g.phase === 'done') {
      // Nobody wanted these cards, and the learner has not seen them: deal again.
      if (!g.result && !g.ramsch && deal.skip && !deal.given) void this.next()
      else this.finish()
      return false
    }
    const seat = toAct(g)!
    if (skipping(this.state)) {
      const a = await (seat === 0
        ? this.judge.decide(g, this.key())
        : this.regulars.reply(g, seat, this.key()))
      if (!live()) return false
      if (a.type === 'declare') {
        if (this.redeals < MOST_REDEALS && this.isUnwanted(seat, a.contract)) {
          this.redeals++
          void this.next()
          return false
        }
        this.redeals = 0
      }
      this.commit(a, seat)
      return true
    }
    const pace = this.deps.pace(this.deps.settings().speed)
    const doubler = await this.whoDoubles(g)
    if (!live()) return false
    if (doubler !== null) {
      this.commit(
        doubler === g.declarer ? { type: 're' } : { type: 'kontra', seat: doubler },
        doubler,
      )
      await this.pause(pace.card)
      return true
    }
    if (owesAnswer(this.state) || mayKontra(g)) this.watchDoubling(g)
    if (owesAnswer(this.state)) return false
    if (seat === 0) {
      this.watch(g)
      return false
    }
    this.set({ thinking: seat })
    const [a] = await Promise.all([
      this.regulars.reply(g, seat, this.key()),
      this.pause(g.phase === 'bidding' ? pace.word : pace.card),
    ])
    if (!live()) return false
    this.commit(a, seat)
    return this.clearTrick(live)
  }

  /**
   * Has the skat made another game of the cards than the learner wished for? Nobody has seen them yet, so they can be
   * dealt again.
   */
  private isUnwanted(seat: Seat, { game, ouvert }: Contract): boolean {
    const { deal, prefs } = this.state
    if (!deal || deal.given) return false
    switch (prefs.wish) {
      case 'grand': {
        return seat !== 0 || game !== GRAND
      }
      case 'null': {
        return seat !== 0 || game !== NULL
      }
      case 'defend': {
        return this.deps.settings().suitsOnly && game >= GRAND
      }
      case 'kontra': {
        // Against open cards nobody may double.
        if (seat === 0 || ouvert) return true
        const g = this.state.game!
        return !kontraQuestion(g.hands[0], game, heardBy(g, 0, seat))
      }
      default: {
        return false
      }
    }
  }

  /** The regular who speaks up: Kontra as soon as the game has been named, or Re as soon as Kontra has been said. */
  private async whoDoubles(g: GameState): Promise<Regular | null> {
    const { turn } = this
    const asked = whoMayDouble(this.state)
    for (const seat of asked) {
      this.set({ thinking: seat })
      const says = await this.regulars.doubles(g, seat, this.key())
      if (turn !== this.turn) return null
      if (says) return seat
    }
    const deal = this.state.deal!
    if (asked.length > 0) this.set({ thinking: null, deal: { ...deal, settled: deal.log.length } })
    return null
  }

  /** Asks the coach about the decision the learner has to make now. */
  private watch(g: GameState): void {
    const key = this.key()
    const base = this.state.deal?.base
    void this.judge.opinion(g, key).then((advice) => {
      if (this.state.deal?.base !== base || this.key() !== key || !this.myTurn) return
      this.set({ advice })
      void this.judge.reconsider()
    })
  }

  /** Asks the coach whether the learner should double. The answer is kept for the review after the deal. */
  private watchDoubling(g: GameState): void {
    const key = this.key()
    const base = this.state.deal?.base
    void this.judge.onDoubling(g, key).then((advice: Advice) => {
      const { deal } = this.state
      if (advice.kind !== 'kontra' || deal?.base !== base || this.key() !== key) return
      this.set({
        doubling: advice.data,
        deal: { ...deal!, chance: { at: deal!.log.length, data: advice.data } },
      })
    })
  }

  /** Lets a finished trick lie for a moment and moves it to the winner. False if somebody else has taken over. */
  private async clearTrick(live: () => boolean): Promise<boolean> {
    const { done } = this.state
    if (!done) return live()
    const pace = this.deps.pace(this.deps.settings().speed)
    await this.pause(pace.trick)
    if (!live()) return false
    this.set({ done: { ...done, leaving: true } })
    await this.pause(pace.sweep)
    if (!live()) return false
    // The announcement has been read by now.
    const bubbles = this.state.bubbles.map((b) =>
      b?.call ? (b.say ? { ...b, call: null } : null) : b,
    ) as Bubbles
    this.set({ done: null, bubbles })
    if (!this.quizDue()) return true
    const { game, deal } = this.state
    const q = memoryQuestion(viewOf(game!, 0), this.deps.random, deal!.lastQuiz)
    const n = game!.tricks.length
    this.set({
      deal: {
        ...deal!,
        quizAfter: deal!.quizAfter.filter((x) => x > n),
        lastQuiz: q?.id ?? deal!.lastQuiz,
      },
      quiz: q ? { q, picked: null } : null,
    })
    return !q
  }

  private quizDue(): boolean {
    const { prefs, deal, game } = this.state
    if (!prefs.test || !this.deps.settings().tracker || !deal || game?.phase !== 'play')
      return false
    const n = game.tricks.length
    return deal.quizAfter.some((x) => x <= n) && game.trick.length === 0
  }

  private pause(ms: number): Promise<void> {
    const wait = ms > 0 ? ms + this.linger : 0
    this.linger = 0
    if (wait === 0) return Promise.resolve()
    return new Promise((resolve) => {
      const end = (): void => {
        clearTimeout(timer)
        if (this.skip === end) this.skip = null
        resolve()
      }
      const timer = setTimeout(end, wait)
      this.skip = end
    })
  }

  /** Identifies a position within the deal. */
  private key(at = this.state.deal?.log.length ?? 0): string {
    return (this.state.deal?.log.slice(0, at) ?? []).map(actionCode).join(' ')
  }

  // -- applying an action -----------------------------------------------------------------------------------

  private commit(a: Action, seat: Seat, move?: Move): void {
    const before = this.state.game!
    const d = this.state.deal!
    const game = apply(before, a)
    const last = game.tricks.length > before.tricks.length ? game.tricks.at(-1)! : null
    this.set({
      deal: { ...d, log: [...d.log, a], moves: move ? [...d.moves, move] : d.moves },
      game,
      done: last && {
        leader: last.leader,
        cards: last.cards,
        winner: last.winner,
        points: last.points,
        leaving: false,
      },
      thinking: null,
      advice: null,
      doubling: null,
      bubbles: this.heardAfter(seat, a, game),
      event: eventOf(seat, a, game),
    })
    if (a.type !== 'concede' && !skipping({ deal: d, game: before }))
      this.talk(occasions(before, seat, a, game))
  }

  private heardAfter(seat: Seat, a: Action, game: GameState): TableState['bubbles'] {
    const say = (call: Bubble['call'], others = this.state.bubbles): TableState['bubbles'] => {
      const out = [...others] as Bubbles
      out[seat] = { n: ++this.count, seat, call, say: null }
      return out
    }
    switch (a.type) {
      case 'bid':
      case 'hold':
      case 'pass': {
        return say(wordOf(seat, a.type, a.type === 'bid' ? a.value : game.bidding.value))
      }
      case 'pickup': {
        return SILENT
      }
      case 'declare': {
        return say({ de: gameDe(a.contract), en: gameEn(a.contract) }, SILENT)
      }
      case 'kontra': {
        return say({ de: 'Kontra', en: 'counts double' })
      }
      case 're': {
        return say({ de: 'Re', en: 'counts four times' })
      }
      case 'shove': {
        return say({ de: 'Geschoben', en: 'unseen, counts double' }, SILENT)
      }
      default: {
        return this.state.bubbles
      }
    }
  }

  /** One or two sayings per deal, no more. `extra` may use the second one even if the deal had only one. */
  private talk(all: readonly Occasion[], extra = false): void {
    const d = this.state.deal
    if (!d || (extra ? d.heard.length > 1 : d.talkLeft <= 0)) return
    const { chatter, coarse } = this.deps.settings()
    const line = speak(all, {
      chatter,
      coarse,
      recent: this.state.recent,
      random: this.deps.random,
    })
    if (!line) return
    const bubbles = [...this.state.bubbles] as Bubbles
    const old = bubbles[line.seat]
    bubbles[line.seat] = {
      n: ++this.count,
      seat: line.seat,
      call: old?.call ?? null,
      say: line.saying.id,
    }
    this.linger = 1100
    this.set({
      bubbles,
      recent: [...this.state.recent, line.saying.id].slice(-RECENT),
      deal: {
        ...d,
        talkLeft: d.talkLeft - 1,
        heard: [...d.heard, { seat: line.seat, id: line.saying.id }],
      },
    })
  }

  // -- the end ----------------------------------------------------------------------------------------------

  private finish(): void {
    const { game: g, deal: d, sheet } = this.state
    if (!g || !d) return
    if (!d.closed) {
      const counts = !d.scored && !d.practice
      this.set({
        deal: { ...d, closed: true, scored: d.scored || counts },
        ...(counts ? { sheet: [...sheet, sheetRow(g)], dealer: nextSeat(g.dealer) } : {}),
        event: endOf(g),
      })
      this.talk(verdicts(g), true)
    }
    void this.settle()
  }

  /** Lets the coach finish, so that all verdicts go into the history as well, and then writes the deal down. */
  private async settle(): Promise<void> {
    const base = this.state.deal?.base
    await this.judge.settle()
    const d = this.state.deal
    if (d?.base === base && d?.closed) this.flush()
  }

  /** Writes a finished deal into the history, once. */
  private flush(): void {
    const { deal: d, game: g } = this.state
    if (!d || !g || !d.scored || d.recorded) return
    const r = g.result
    const row = sheetRow(g)
    const plays = d.moves.filter((m) => m.action.type === 'play').map((m) => m.review)
    this.set({ deal: { ...d, recorded: true } })
    this.deps.recordGame({
      seed: g.seed,
      dealer: g.dealer,
      at: Date.now(),
      declarer: r ? g.declarer : null,
      won: r?.won ?? false,
      scores: (r ? tournamentScores(g.declarer!, 3, r) : [0, 0, 0]) as [number, number, number],
      ...(row.ramsch || (r?.factor ?? 1) > 1 ? { pub: rowScores(row) } : {}),
      verdicts: tally(plays),
    })
  }

  set(patch: Partial<TableState>): void {
    const old = this.state
    this.state = { ...old, ...patch }
    const s = this.state
    if (
      s.deal !== old.deal ||
      s.sheet !== old.sheet ||
      s.prefs !== old.prefs ||
      s.dealer !== old.dealer ||
      s.streaks !== old.streaks
    )
      this.deps.save(this.snapshot())
    // oxlint-disable-next-line unicorn/no-useless-spread -- a copy, because a listener may leave while it is called
    for (const f of [...this.listeners]) f()
  }
}
