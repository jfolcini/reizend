/** What has just happened, in one plain sentence. Screen readers say it aloud. */
import { type Action, cardName, type GameState, type Seat } from '../../engine/index.ts'
import { nameOf, namesOf, verb } from './people.ts'
import { gameEn } from './words.ts'

export function eventOf(seat: Seat, a: Action, g: GameState): string {
  switch (a.type) {
    case 'bid': {
      return `${verb(seat, 'say', 'says')} ${a.value}.`
    }
    case 'hold': {
      return `${verb(seat, 'say', 'says')} yes to ${g.bidding.value}.`
    }
    case 'pass': {
      return `${verb(seat, 'pass', 'passes')}.${g.ramsch ? ' Everybody has passed: Ramsch.' : ''}`
    }
    case 'pickup': {
      return `${verb(seat, 'pick', 'picks')} up the skat.`
    }
    case 'declare': {
      return `${verb(seat, 'play', 'plays')} ${gameEn(a.contract)}.`
    }
    case 'concede': {
      return `${verb(seat, 'give', 'gives')} up.`
    }
    case 'kontra': {
      return `${verb(seat, 'say', 'says')} Kontra. The game counts double.`
    }
    case 're': {
      return `${verb(seat, 'answer', 'answers')} with Re. The game counts four times.`
    }
    case 'push': {
      return `${verb(seat, 'hand', 'hands')} two cards on.`
    }
    case 'shove': {
      return `${verb(seat, 'hand', 'hands')} the skat on unseen. The deal counts double.`
    }
    case 'play': {
      const t = g.trick.length === 0 ? g.tricks.at(-1) : undefined
      const card = `${verb(seat, 'play', 'plays')} the ${cardName(a.card)}.`
      return t ? `${card} ${verb(t.winner, 'take', 'takes')} the trick, ${t.points} points.` : card
    }
  }
}

/** The end of a deal. */
export function endOf(g: GameState): string {
  const r = g.ramsch?.result
  if (r) {
    if (r.march !== null)
      return `${verb(r.march, 'have', 'has')} taken every trick and won the Ramsch.`
    if (r.losers.length === 0) return 'All three have 40 points. Nobody pays.'
    const who = namesOf(r.losers)
    const points = r.points[r.losers[0]!]
    return `${who} ${r.losers.length > 1 || r.losers[0] === 0 ? 'have' : 'has'} the most points, ${points}, and ${
      r.losers.length > 1 || r.losers[0] === 0 ? 'pay' : 'pays'
    }.`
  }
  return g.result
    ? `${nameOf(g.declarer!)} played alone and ${g.result.won ? 'won' : 'lost'}. ${g.result.reason}`
    : 'Everybody passed.'
}
