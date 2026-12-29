import * as fc from 'fast-check'
import { describe, expect } from 'vitest'

import { rowScores, sheetRow } from '../../src/app/play/state.ts'
import { parseActions } from '../../src/content/walkthrough.ts'
import {
  type Action,
  announcements,
  apply,
  type Card,
  DECK,
  deal,
  declarerCards,
  forehand,
  type GameState,
  isJack,
  kontraFactor,
  legalActions,
  NULL,
  newGame,
  nextSeat,
  pointsBySide,
  RAMSCH,
  rng,
  type Seat,
  seatTally,
  settle,
  shuffled,
  sumPoints,
  toAct,
  winningIndex,
} from '../../src/engine/index.ts'
import {
  complaint,
  frozen,
  houseRules,
  played,
  SEATS,
  seats,
  seeds,
  TRUMP_GAMES,
  written,
} from './arbitraries.ts'
import { pencil } from './pencil.ts'
import { forAll } from './property.ts'
import { everything, may } from './rulebook.ts'

const ascending = (cs: readonly Card[]): Card[] => [...cs].toSorted((a, b) => a - b)
/** Every card on the table, wherever it lies. */
const allCards = (g: GameState): Card[] => [
  ...g.hands.flat(),
  ...g.skat,
  ...g.trick,
  ...g.tricks.flatMap((t) => t.cards),
]

describe('dealing', () => {
  forAll(
    'gives ten cards to everybody and two to the skat, the same for the same number',
    [seeds(), seats()],
    (seed, dealer) => {
      const d = deal(seed, dealer)
      expect(d.hands.map((h) => h.length)).toEqual([10, 10, 10])
      expect(ascending([...d.hands.flat(), ...d.skat])).toEqual(DECK)
      expect(deal(seed, dealer)).toEqual(d)
    },
  )

  forAll('gives every seat the same cards from the dealer on, whoever deals', [seeds()], (seed) => {
    const from = (dealer: Seat): Card[][] =>
      [forehand(dealer), nextSeat(forehand(dealer)), dealer].map((s) => deal(seed, dealer).hands[s])
    expect(from(1)).toEqual(from(0))
    expect(from(2)).toEqual(from(0))
  })

  forAll(
    'starts from a number between 0 and 1, and loses no card while shuffling',
    [seeds()],
    (seed) => {
      const random = rng(seed)
      for (let i = 0; i < 50; i++) {
        const x = random()
        expect(x >= 0 && x < 1).toBe(true)
      }
      expect(ascending(shuffled(DECK, random))).toEqual(DECK)
    },
  )
})

describe('at every moment of a deal', () => {
  forAll('all 32 cards are on the table, each of them once', [played()], ({ states }) => {
    for (const g of states) expect(ascending(allCards(g))).toEqual(DECK)
  })

  forAll('everybody holds as many cards as they should', [played()], ({ states }) => {
    for (const g of states) {
      const { phase, trick, tricks, leader } = g
      for (const s of SEATS) {
        const inTrick = (s - leader + 3) % 3 < trick.length ? 1 : 0
        const looking =
          g.skat.length === 0 && s === toAct(g) && (phase === 'declare' || phase === 'push')
        expect(g.hands[s]).toHaveLength(looking ? 12 : 10 - tricks.length - inTrick)
      }
    }
  })

  forAll('exactly one player is to act, and nobody once it is over', [played()], ({ states }) => {
    for (const g of states) expect(toAct(g) === null).toBe(g.phase === 'done')
  })

  forAll('the phases follow each other, and none comes back', [played()], ({ states }) => {
    const order = ['bidding', 'push', 'skat', 'declare', 'play', 'done']
    const steps = states.map((g) => order.indexOf(g.phase))
    expect(steps).toEqual([...steps].toSorted((a, b) => a - b))
  })
})

describe('an action', () => {
  forAll(
    'is accepted if the rules allow it, and otherwise refused with a reason',
    [played()],
    ({ game }) => {
      frozen(game)
      for (const a of everything(game)) {
        const why = complaint(() => apply(game, a))
        if ((why === null) !== may(game, a))
          throw new Error(
            `${JSON.stringify(a)} in ${game.phase}: ${why ?? 'accepted, but the rules forbid it'}`,
          )
        if (why !== null) expect(why).toMatch(/^.{8,}\.$/)
      }
    },
  )

  forAll(
    'is offered if it is allowed: every card, every pair to hand on, Kontra and Re',
    [played()],
    ({ game }) => {
      const allowed = (type: Action['type']): Action[] =>
        everything(game).filter((a) => a.type === type && may(game, a))
      const offered = legalActions(game)
      for (const a of [...offered, ...announcements(game)]) expect(may(game, a)).toBe(true)
      const of = (type: Action['type']): Action[] => offered.filter((a) => a.type === type)
      expect(new Set(of('play').map((a) => JSON.stringify(a)))).toEqual(
        new Set(allowed('play').map((a) => JSON.stringify(a))),
      )
      expect(of('push')).toHaveLength(allowed('push').length)
      expect(of('pickup')).toEqual(allowed('pickup'))
      expect(of('shove')).toEqual(allowed('shove'))
      expect(announcements(game)).toEqual([...allowed('kontra'), ...allowed('re')])
    },
  )

  forAll('leaves the position before it as it was', [played()], ({ states, log }) => {
    let g = frozen(newGame(1, states[0]!.dealer, states[0]!.dealt, states[0]!.rules))
    for (const a of log) g = frozen(apply(g, frozen(a)))
    expect(g).toEqual(states.at(-1))
  })

  forAll(
    'has the same effect after the deal has been stored and read again',
    [played()],
    ({ states, log }) => {
      const revive = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T
      let g = revive(states[0]!)
      for (const a of revive(log)) g = revive(apply(g, a))
      expect(g).toEqual(states.at(-1))
    },
  )
})

describe('the tricks', () => {
  forAll(
    'are led by the winner of the last one, and the first by forehand',
    [played()],
    ({ game }) => {
      game.tricks.forEach((t, i) => {
        expect(t.leader).toBe(i === 0 ? forehand(game.dealer) : game.tricks[i - 1]!.winner)
        expect(t.winner).toBe((t.leader + winningIndex(t.cards, game.contract!.game)) % 3)
        expect(t.points).toBe(sumPoints(t.cards))
      })
    },
  )

  forAll(
    'are shared by the two sides without a rest',
    [played({ auction: 'alone' })],
    ({ game }) => {
      const side = pointsBySide(game)
      expect(side.declarer + side.defenders).toBe(sumPoints(game.tricks.flatMap((t) => t.cards)))
      const { points, tricks } = seatTally(game.tricks)
      expect(points[0] + points[1] + points[2]).toBe(side.declarer + side.defenders)
      expect(tricks[0] + tricks[1] + tricks[2]).toBe(game.tricks.length)
    },
  )
})

describe('the language of the annotated games', () => {
  forAll('can tell every deal', [played({ stop: 'end' })], ({ log }) => {
    expect(parseActions(written(log))).toEqual(log)
  })
})

describe('the score', () => {
  forAll(
    'is the one that somebody with pencil and paper would have worked out',
    [fc.boolean().chain((sense) => played({ stop: 'end', sense, jumps: !sense }))],
    ({ game, log }) => {
      expect(rowScores(sheetRow(game))).toEqual(pencil(game.dealt, game.dealer, log))
    },
    { runs: 500 },
  )
})

describe('a game with a declarer', () => {
  const alone = () => played({ auction: 'alone', stop: 'end' })

  forAll(
    'belongs to whoever won the auction, with the twelve cards that were dealt to them',
    [alone()],
    ({ states }) => {
      for (const g of states) {
        if (g.declarer === null) continue
        expect(g.declarer).toBe(g.bidding.winner)
        expect(g.bid).toBe(g.bidding.value)
        expect(ascending(declarerCards(g))).toEqual(
          ascending([...g.dealt.hands[g.declarer], ...g.dealt.skat]),
        )
        if (g.contract?.hand) expect(g.skat).toEqual(g.dealt.skat)
      }
    },
  )

  forAll(
    'ends after ten tricks, or in Null with the first trick of the declarer',
    [alone()],
    ({ game, log }) => {
      expect(game.phase).toBe('done')
      expect(game.ramsch).toBeNull()
      const own = game.tricks.filter((t) => t.winner === game.declarer)
      if (log.at(-1)!.type === 'concede') return
      if (game.contract!.game === NULL && own.length > 0) expect(own).toEqual(game.tricks.slice(-1))
      else expect(game.tricks).toHaveLength(10)
    },
  )

  forAll(
    'is settled by its tricks, the skat and the number of doublings',
    [alone()],
    ({ game, log }) => {
      fc.pre(log.at(-1)!.type !== 'concede')
      const own = game.tricks.filter((t) => t.winner === game.declarer)
      const tally = {
        declarerPoints: sumPoints(own.flatMap((t) => t.cards)) + sumPoints(game.skat),
        declarerTricks: own.length,
        defenderTricks: game.tricks.length - own.length,
      }
      expect(game.result).toEqual(
        settle(declarerCards(game), game.contract!, game.bid, tally, kontraFactor(game.kontra)),
      )
    },
  )

  forAll(
    'that is given up costs twice its plain value, without Schneider',
    [alone()],
    ({ states }) => {
      for (const g of states) {
        if (!may(g, { type: 'concede' })) continue
        const r = apply(g, { type: 'concede' }).result!
        expect(r).toMatchObject({
          won: false,
          schneider: false,
          schwarz: false,
          reason: 'The declarer gave up.',
        })
        const plain = settle(declarerCards(g), g.contract!, g.bid, {
          declarerPoints: 60,
          declarerTricks: 5,
          defenderTricks: 5,
        })
        expect(r.score).toBe(-2 * plain.value.value * kontraFactor(g.kontra))
      }
    },
  )
})

describe('Kontra and Re', () => {
  const doubled = () =>
    played({
      auction: 'alone',
      stop: 'end',
      rules: fc.constant({ kontra: 'anyone', ramsch: 'off' }),
    })

  forAll('double the score and change nothing else', [doubled()], ({ states, log, game }) => {
    const quiet = log.filter((a) => a.type !== 'kontra' && a.type !== 're')
    const plain = quiet.reduce(apply, states[0]!)
    const factor = 2 ** (log.length - quiet.length)
    expect(kontraFactor(game.kontra)).toBe(factor)
    expect(game.result).toEqual({ ...plain.result, factor, score: factor * plain.result!.score })
    expect({ ...game, kontra: null, result: null }).toEqual({
      ...plain,
      kontra: null,
      result: null,
    })
  })

  forAll('are never possible in a Ramsch', [played({ auction: 'passed' })], ({ states }) => {
    for (const g of states) expect(announcements(g)).toEqual([])
  })
})

describe('when everybody has passed', () => {
  const passedIn = () => played({ auction: 'passed', stop: 'end' })

  forAll(
    'the cards are thrown in, or a Ramsch is played: as the table has agreed',
    [passedIn()],
    ({ states, game }) => {
      const after = states[3]!
      expect([game.declarer, game.result, game.bid]).toEqual([null, null, 0])
      if (game.rules.ramsch === 'off') {
        expect([after.phase, game.ramsch, game.contract]).toEqual(['done', null, null])
        return
      }
      expect(after.phase).toBe(game.rules.ramsch === 'plain' ? 'play' : 'push')
      expect(game.contract!.game).toBe(RAMSCH)
      expect(game.tricks).toHaveLength(10)
    },
  )

  forAll(
    'the skat goes round once, and what is handed on arrives at the next player',
    [passedIn()],
    ({ states, log }) => {
      const start = states[3]!
      fc.pre(start.phase === 'push')
      const turns = states.filter((g) => g.phase === 'push' && g.skat.length === 2).map(toAct)
      expect(turns).toEqual([
        forehand(start.dealer),
        nextSeat(forehand(start.dealer)),
        start.dealer,
      ])
      log.forEach((a, i) => {
        const [before, after] = [states[i]!, states[i + 1]!]
        if (a.type === 'shove') expect(after.skat).toEqual(before.skat)
        if (a.type !== 'push') return
        expect(after.skat).toEqual(a.cards)
        expect(a.cards.some(isJack)).toBe(false)
        expect(after.ramsch!.passed[toAct(before)!]).toEqual(a.cards)
      })
    },
  )
})

describe('a Ramsch', () => {
  const ramsch = () =>
    played({
      auction: 'passed',
      stop: 'end',
      rules: fc.constantFrom(
        { kontra: 'off', ramsch: 'plain' },
        { kontra: 'bidders', ramsch: 'push' },
      ),
    })

  forAll('shares all 120 points, and the skat lies with the last trick', [ramsch()], ({ game }) => {
    const r = game.ramsch!.result!
    const last = game.tricks.at(-1)!.winner
    for (const s of SEATS) {
      const own = game.tricks.filter((t) => t.winner === s).flatMap((t) => t.cards)
      expect(r.points[s]).toBe(sumPoints(own) + (s === last ? sumPoints(game.skat) : 0))
    }
    expect(r.points[0] + r.points[1] + r.points[2]).toBe(120)
  })

  forAll(
    'is paid by whoever has the most points, with their own points and nobody else’s',
    [ramsch()],
    ({ game }) => {
      const r = game.ramsch!.result!
      fc.pre(r.march === null)
      const most = Math.max(...r.points)
      const top = SEATS.filter((s) => r.points[s] === most)
      expect(r.losers).toEqual(top.length === 3 ? [] : top)
      // Not `toBe`: whoever pays nothing may do so with a minus sign.
      expect(r.scores.map((n) => n + 0)).toEqual(
        SEATS.map((s) => (r.losers.includes(s) ? -most * r.factor : 0)),
      )
    },
  )

  forAll(
    'is doubled by everybody who has shoved, and by one player without a trick',
    [ramsch()],
    ({ game, log }) => {
      const r = game.ramsch!.result!
      const empty = SEATS.filter((s) => !game.tricks.some((t) => t.winner === s))
      expect(r.virgins).toEqual(empty)
      expect(r.march === null).toBe(empty.length < 2)
      expect(r.factor).toBe(
        2 ** (log.filter((a) => a.type === 'shove').length + (empty.length === 1 ? 1 : 0)),
      )
    },
  )
})

describe('the official rules', () => {
  forAll(
    'have neither Kontra nor Ramsch',
    [played({ rules: houseRules().map(() => ({ kontra: 'off', ramsch: 'off' }) as const) })],
    ({ states }) => {
      for (const g of states) {
        expect(announcements(g)).toEqual([])
        expect(g.phase).not.toBe('push')
        if (g.contract)
          expect(TRUMP_GAMES.includes(g.contract.game) || g.contract.game === NULL).toBe(true)
      }
    },
  )
})
