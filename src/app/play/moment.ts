/** What the table looks like at one moment: what is being asked, what the coach has to say, who has just said something. */
import type { MoveReview } from '../../coach/index.ts'
import { saying } from '../../content/sayings.ts'
import type { GameState } from '../../engine/index.ts'
import type { Settings } from '../progress.ts'
import { auctionText } from './Auction.tsx'
import { kontraText, openingText, pushText } from './opening.ts'
import { nameOf } from './people.ts'
import { isBad, lateWord } from './review.ts'
import { type Advice, type Bubble, type Move, owesAnswer, type TableState } from './state.ts'

/** `look`: before a Schieberamsch, pick up the skat or hand it on unseen. `push`: choose the two cards to hand on. */
export type Task = 'bid' | 'skat' | 'declare' | 'look' | 'push' | 're' | 'play'

/** The decision the learner has to make now. `hand`: he has decided to leave the skat where it is. */
export function taskOf(s: TableState, myTurn: boolean, hand: boolean): Task | null {
  const g = s.game
  if (!g || s.quiz) return null
  if (owesAnswer(s)) return 're'
  if (!myTurn) return null
  switch (g.phase) {
    case 'bidding': {
      return 'bid'
    }
    case 'skat': {
      return hand ? 'declare' : 'skat'
    }
    case 'declare': {
      return 'declare'
    }
    case 'push': {
      return g.skat.length > 0 ? 'look' : 'push'
    }
    case 'play': {
      return 'play'
    }
    default: {
      return null
    }
  }
}

/** Two cards of the hand are being chosen, or a game: that needs the whole middle of the table. */
export const isChoosing = (t: Task | null): boolean => t === 'declare' || t === 'push'

/** What the coach is asked for. While a Kontra waits for an answer, the question is Re; the first card comes afterwards. */
export function adviceOn(task: Task | null, s: TableState): Advice | null {
  if (task !== 're') return s.advice
  return s.doubling && { kind: 'kontra', data: s.doubling }
}

/** Decisions whose review is still worth reading in the middle of the game. */
const STILL_FRESH = new Set(['play', 'declare', 'push', 'shove', 'kontra', 're'])

/** The learner's last decision, if the coach has something to say about it now. */
export function spokenOf(
  s: TableState,
  coach: Settings['coach'],
): (Move & { review: MoveReview }) | null {
  const g = s.game
  const last = s.deal?.moves.at(-1)
  if (!s.deal || !g || !last) return null
  // A Re is an answer to the learner, and news: it counts more than praise for his Kontra.
  if (last.action.type === 'kontra' && g.kontra?.re) return null
  const review = lateWord(s.deal, g, last) ?? last.review
  if (!review) return null
  // A word about a bid has to be readable, so criticism stays until the first card or the end of the first trick.
  const criticism = review.verdict !== 'best' && review.verdict !== 'good'
  const fresh =
    g.phase === 'bidding' ||
    STILL_FRESH.has(last.action.type) ||
    (criticism && g.tricks.length === 0)
  const wanted = coach === 'always' || (coach === 'mistakes' && isBad(review))
  return fresh && wanted ? { ...last, review } : null
}

/**
 * The words in the air. A saying needs the whole width, so the other regular's word steps aside. The learner's own word is
 * only worth showing while the auction runs.
 */
export function bubblesOf(s: TableState): Bubble[] {
  const wide = s.bubbles.find((b) => b?.say && b.seat !== 0)
  return s.bubbles.filter(
    (b): b is Bubble =>
      b !== null &&
      (!wide || b === wide || b.seat === 0) &&
      (b.seat !== 0 || s.game?.phase === 'bidding'),
  )
}

/** What Renate and Jupp have said since, in the order in which they said it. A saying can join a call that is known already. */
export function newWords(
  before: TableState['bubbles'],
  now: TableState['bubbles'],
): { text: string; isCall: boolean } {
  let isCall = false
  const words = now
    .filter((b): b is Bubble => b !== null && b.seat !== 0 && b.n > (before[b.seat]?.n ?? 0))
    .toSorted((a, b) => a.n - b.n)
    .flatMap((b) => {
      const old = before[b.seat]
      const call = b.call && b.call !== old?.call ? b.call.de : ''
      if (call) isCall = true
      return [call, b.say && b.say !== old?.say ? saying(b.say).de : '']
    })
  return { text: words.filter(Boolean).join('. '), isCall }
}

/** What happens next, in one or two sentences. */
export function promptOf(g: GameState, task: Task | null): string {
  if (task === 're' && g.kontra) return kontraText(g.kontra.by)
  const who = g.declarer === null ? '' : nameOf(g.declarer)
  switch (g.phase) {
    case 'bidding': {
      return auctionText(g)
    }
    case 'push': {
      return task === 'push' ? '' : pushText(g)
    }
    case 'skat': {
      return g.declarer === 0
        ? `The game is yours at ${g.bid}. Take the two cards, or play from the hand?`
        : `${who} gets the game at ${g.bid}.`
    }
    case 'declare': {
      return g.declarer === 0 ? '' : `${who} is putting two cards away.`
    }
    default: {
      return g.tricks.length === 0 ? openingText(g) : ''
    }
  }
}
