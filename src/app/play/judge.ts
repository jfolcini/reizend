/**
 * The coach in the background. Forms an opinion on every position in which the learner decides, one per position and
 * deal, and a verdict on what the learner did. A learner in a hurry gets a verdict later: a count that was cut short is
 * not enough to criticize anybody, so those cards are looked at again when there is time.
 */
import { SimpleAi } from '../../ai/index.ts'
import type { Ai, BidAdvice, PlayAdvice } from '../../ai/types.ts'
import {
  type MoveReview,
  reviewDeclare,
  reviewKontra,
  reviewPlay,
  reviewPush,
  settle,
} from '../../coach/index.ts'
import { type Action, apply, type GameState, viewOf } from '../../engine/index.ts'
import { NAMES } from './people.ts'
import type { Patience } from './regulars.ts'
import { reviewBid, reviewSkat } from './review.ts'
import { type Advice, adviceAction, type Move, type TableState } from './state.ts'

/** What the coach needs to see of the table. */
export interface Desk {
  readonly state: TableState
  /** Raised by everything that happens at the table. */
  readonly turn: number
  readonly over: boolean
  set: (patch: Partial<TableState>) => void
}

/** Fewer layouts than this, and only because somebody was in a hurry, are not enough to judge a card. */
const ENOUGH = 60
const thin = (a: PlayAdvice): boolean => a.samples > 0 && a.samples < ENOUGH && a.options.length > 1

export class Judge {
  private readonly desk: Desk
  private readonly ai: Ai
  private readonly patience: Patience
  private readonly simple = new SimpleAi()
  private opinions = new Map<string, Promise<Advice>>()
  /** Positions the coach had finished thinking about. */
  private considered = new Set<string>()
  /** Decisions made while the coach was still counting. */
  private rushed: { id: number; game: GameState }[] = []
  /** Decisions that will get their verdict without being asked about once more. */
  private pending = new Set<number>()
  private reviewing: Promise<void> | null = null

  constructor(desk: Desk, ai: Ai, patience: Patience) {
    this.desk = desk
    this.ai = ai
    this.patience = patience
  }

  /** New cards. New ones, not emptied ones: an answer that is still on its way must not land in the next deal. */
  forget(): void {
    this.opinions = new Map()
    this.considered = new Set()
    this.rushed = []
    this.pending = new Set()
  }

  /** What the learner's cards are worth, before the auction. */
  async outlook(g: GameState): Promise<BidAdvice> {
    const advice = await this.consider(g)
    return advice.kind === 'bid' ? advice.data : { limit: 0, games: [] }
  }

  /** What the coach thinks about a position in which the learner decides. */
  opinion(g: GameState, key: string): Promise<Advice> {
    return this.remember(key, () => this.consider(g))
  }

  /** What the coach thinks about Kontra, or about Re, in a position in which the learner may say it. */
  onDoubling(g: GameState, key: string): Promise<Advice> {
    return this.remember(doublingKey(key), () => this.considerDoubling(g))
  }

  private remember(key: string, think: () => Promise<Advice>): Promise<Advice> {
    const { considered } = this
    let p = this.opinions.get(key)
    if (!p) {
      p = think()
      this.opinions.set(key, p)
      void p.then(() => considered.add(key))
    }
    return p
  }

  private async ask(question: (ai: Ai) => Promise<Advice>): Promise<Advice> {
    try {
      return await this.patience.wait(question(this.ai), 2)
    } catch {
      return question(this.simple)
    }
  }

  private consider(g: GameState): Promise<Advice> {
    const v = viewOf(g, 0)
    return this.ask(async (ai) => {
      switch (g.phase) {
        case 'bidding': {
          return { kind: 'bid', data: await ai.bid(v, 'master') }
        }
        case 'skat': {
          return { kind: 'skat', data: await ai.skat(v, 'master') }
        }
        case 'declare': {
          return { kind: 'declare', data: await ai.declare(v, 'master') }
        }
        case 'push': {
          return { kind: 'push', data: await ai.push(v, 'master') }
        }
        default: {
          return { kind: 'play', data: settle(v, await ai.play(v, 'master')) }
        }
      }
    })
  }

  private considerDoubling(g: GameState): Promise<Advice> {
    const v = viewOf(g, 0)
    return this.ask(async (ai) => ({ kind: 'kontra', data: await ai.kontra(v, 'master') }))
  }

  /** Decides for the learner, in an auction that is skipped. */
  async decide(g: GameState, key: string): Promise<Action> {
    const a = adviceAction(g, await this.opinion(g, key))
    try {
      if (a) {
        apply(g, a)
        return a
      }
    } catch {
      /* the rule-of-thumb player always finds something legal */
    }
    return this.simple.act(viewOf(g, 0))
  }

  /** Writes a verdict on this decision into the deal, now or when there is time for a full count. */
  async judge(move: Move, g: GameState, key: string): Promise<void> {
    if (this.pending.has(move.id)) return
    this.pending.add(move.id)
    const base = this.desk.state.deal?.base
    const doubling = isDoubling(move.action)
    const inHurry = !this.considered.has(doubling ? doublingKey(key) : key)
    const advice = await (doubling ? this.onDoubling(g, key) : this.opinion(g, key))
    if (this.desk.state.deal?.base !== base) return
    if (inHurry && advice.kind === 'play' && thin(advice.data)) {
      this.rushed.push({ id: move.id, game: g })
      if (this.desk.over) void this.reconsider()
    } else this.attach(move.id, g, advice)
  }

  private attach(id: number, g: GameState, advice: Advice): void {
    this.pending.delete(id)
    const d = this.desk.state.deal
    const move = d?.moves.find((m) => m.id === id)
    if (!d || !move) return
    let review: MoveReview | null = null
    try {
      review = judgment(g, move.action, advice)
    } catch {
      /* the coach has nothing to say about this one */
    }
    this.desk.set({
      deal: { ...d, moves: d.moves.map((m) => (m.id === id ? { ...m, advice, review } : m)) },
    })
  }

  /** Judges the rushed cards with a full count while nobody is waiting. Stops as soon as somebody plays on. */
  reconsider(): Promise<void> {
    this.reviewing ??= this.judgeAgain().finally(() => {
      this.reviewing = null
    })
    return this.reviewing
  }

  private async judgeAgain(): Promise<void> {
    const { desk } = this
    const base = desk.state.deal?.base
    while (this.rushed.length > 0 && desk.state.deal?.base === base) {
      const { turn } = desk
      const { id, game } = this.rushed[0]!
      const there = desk.state.deal?.moves.some((m) => m.id === id)
      const advice = there ? await this.consider(game) : null
      if (desk.state.deal?.base !== base) return
      // Interrupted once more: leave it for the next quiet moment.
      if (advice?.kind === 'play' && turn !== desk.turn && thin(advice.data)) return
      this.rushed.shift()
      if (advice) this.attach(id, game, advice)
    }
  }

  /** Waits until every decision of this deal has its verdict. */
  async settle(): Promise<void> {
    const base = this.desk.state.deal?.base
    await Promise.allSettled(this.opinions.values())
    while (this.rushed.length > 0 && this.desk.over && this.desk.state.deal?.base === base)
      await this.reconsider()
  }
}

const doublingKey = (key: string): string => `${key} ?kontra`
const isDoubling = (a: Action): boolean => a.type === 'kontra' || a.type === 're'

/** The coach's verdict on one decision. */
function judgment(g: GameState, a: Action, advice: Advice): MoveReview | null {
  const v = viewOf(g, 0)
  switch (advice.kind) {
    case 'bid': {
      return a.type === 'bid' || a.type === 'hold' || a.type === 'pass'
        ? reviewBid(v, a, advice.data)
        : null
    }
    case 'skat': {
      return reviewSkat(v, a, advice.data)
    }
    case 'declare': {
      return a.type === 'declare'
        ? reviewDeclare(v, { contract: a.contract, discard: a.discard ?? null }, advice.data)
        : null
    }
    case 'push': {
      return reviewPush(v, a, advice.data, NAMES)
    }
    case 'kontra': {
      return reviewKontra(v, isDoubling(a), advice.data, NAMES)
    }
    case 'play': {
      return a.type === 'play' ? reviewPlay(v, a.card, advice.data, NAMES) : null
    }
  }
}
