import * as fc from 'fast-check'
import { describe, expect } from 'vitest'

import { advisePlay } from '../../src/ai/play.ts'
import { simplePush } from '../../src/ai/ramsch.ts'
import { adviseRamsch } from '../../src/ai/ramschPlay.ts'
import { simpleBid, simpleKontra, simplePlay } from '../../src/ai/simple.ts'
import { describePosition } from '../../src/app/describe.ts'
import { handRows } from '../../src/app/play/cards-in-hand.ts'
import { eventOf } from '../../src/app/play/events.ts'
import { memoryQuestion } from '../../src/app/play/memory.ts'
import { openingText, pushText } from '../../src/app/play/opening.ts'
import { goalOf, mayKontra } from '../../src/app/play/state.ts'
import { occasions } from '../../src/app/play/talk.ts'
import { explainBid, explainPlay, explainPush, situation } from '../../src/coach/index.ts'
import {
  announcements,
  type Card,
  DECK,
  forehand,
  type GameState,
  isFull,
  isVoid,
  knowledge,
  type Lead,
  leadOf,
  mySideHas,
  nextSeat,
  RAMSCH,
  rng,
  type Seat,
  sumPoints,
  toAct,
  type View,
  viewOf,
  winningIndex,
} from '../../src/engine/index.ts'
import {
  frozen,
  type Lookalikes,
  lookalikes,
  type Played,
  played,
  SEATS,
  seats,
} from './arbitraries.ts'
import { forAll } from './property.ts'

const LEADS: readonly Lead[] = [0, 1, 2, 3, 4]
const ascending = (cs: readonly Card[]): Card[] => [...cs].toSorted((a, b) => a - b)
/** While cards are played, or afterwards. Before that nobody has shown anything. */
const inPlay = (g: GameState): boolean => g.phase === 'play' || g.phase === 'done'

describe('what a player sees', () => {
  forAll(
    'is the same, from the first word to the last card, in two deals that they cannot tell apart',
    [lookalikes(played())],
    ({ seat, real, other }) => {
      real.states.forEach((g, i) => {
        expect(viewOf(other.states[i]!, seat)).toEqual(viewOf(g, seat))
      })
    },
  )

  forAll(
    'is the own hand and the table, and somebody else’s cards only if they lie open',
    [played(), seats()],
    ({ game }, seat) => {
      const v = viewOf(game, seat)
      expect(v.hand).toEqual(game.hands[seat])
      const open = inPlay(game) && !!game.contract?.ouvert && seat !== game.declarer
      expect(v.open).toEqual(open ? game.hands[game.declarer!] : null)
    },
  )

  forAll(
    'includes the skat for the declarer who has put it away',
    [played({ auction: 'alone' }), seats()],
    ({ game }, seat) => {
      const mine = seat === game.declarer && game.pickedUp && inPlay(game)
      expect(viewOf(game, seat).skat).toEqual(mine ? game.skat : null)
    },
  )

  forAll(
    'includes the skat of a Ramsch for whoever was the last to exchange cards with it',
    [played({ auction: 'passed', rules: fc.constant({ kontra: 'off', ramsch: 'push' }) }), seats()],
    ({ game }, seat) => {
      const order = [forehand(game.dealer), nextSeat(forehand(game.dealer)), game.dealer]
      const last = order.findLast((s) => game.ramsch?.passed[s])
      expect(viewOf(game, seat).skat).toEqual(
        seat === last && game.skat.length === 2 ? game.skat : null,
      )
    },
  )
})

describe('what a player knows', () => {
  forAll(
    'is where all cards are, except for those in other hands and in a skat they have not seen',
    [played(), seats()],
    ({ game }, seat) => {
      const v = viewOf(game, seat)
      const hidden = SEATS.filter((s) => s !== seat && !(v.open && s === game.declarer)).flatMap(
        (s) => game.hands[s],
      )
      expect(knowledge(v).unseen).toEqual(ascending([...hidden, ...(v.skat ? [] : game.skat)]))
    },
  )

  forAll(
    'is never that somebody is out of a suit of which they still have a card',
    [played(), seats()],
    ({ states }, seat) => {
      for (const g of states) {
        if (!g.contract || !inPlay(g)) continue
        const k = knowledge(viewOf(g, seat))
        for (const s of SEATS)
          for (const lead of LEADS)
            if (isVoid(k, s, lead))
              expect(g.hands[s].filter((c) => leadOf(c, k.game) === lead)).toEqual([])
      }
    },
  )

  forAll(
    'includes every suit that somebody did not follow',
    [played(), seats()],
    ({ game }, seat) => {
      const k = knowledge(viewOf(game, seat))
      for (const t of game.tricks)
        t.cards.forEach((c, i) => {
          const [led, given] = [leadOf(t.cards[0]!, k.game), leadOf(c, k.game)]
          if (given !== led) expect(isVoid(k, ((t.leader + i) % 3) as Seat, led)).toBe(true)
        })
    },
  )

  forAll(
    'is every gap in a hand they can see, their own or one that lies open',
    [played({ auction: 'alone' }), seats()],
    ({ game }, seat) => {
      const v = viewOf(game, seat)
      const k = knowledge(v)
      for (const s of SEATS) {
        if (s !== seat && !(v.open && s === game.declarer)) continue
        for (const lead of LEADS)
          expect(isVoid(k, s, lead)).toBe(!game.hands[s].some((c) => leadOf(c, k.game) === lead))
      }
    },
  )

  forAll(
    'is how many cards everybody holds and how many points everybody has',
    [played(), seats()],
    ({ game }, seat) => {
      fc.pre(inPlay(game))
      const k = knowledge(viewOf(game, seat))
      expect(k.cardsLeft).toEqual(game.hands.map((h) => h.length))
      expect(k.points).toEqual(
        SEATS.map((s) =>
          sumPoints(game.tricks.filter((t) => t.winner === s).flatMap((t) => t.cards)),
        ),
      )
      expect(k.declarerPoints).toBe(game.declarer === null ? 0 : k.points[game.declarer])
      expect(k.declarerPoints + k.defenderPoints).toBe(k.points[0] + k.points[1] + k.points[2])
      expect(k.tricksPlayed).toBe(game.tricks.length)
    },
  )

  forAll(
    'is every card that is out, by suit, with the fulls among them',
    [played(), seats()],
    ({ game }, seat) => {
      const k = knowledge(viewOf(game, seat))
      expect(ascending([...k.trumpsOut, ...k.suitOut.flat()])).toEqual(k.unseen)
      for (const lead of LEADS) {
        const out = lead === 4 ? k.trumpsOut : k.suitOut[lead]
        expect(out).toEqual(DECK.filter((c) => k.unseen.includes(c) && leadOf(c, k.game) === lead))
      }
      expect(k.fullsOut).toEqual(k.unseen.filter(isFull))
    },
  )

  forAll(
    'is who takes the trick as it lies, and who still plays after them',
    [played({ stop: 'play' })],
    ({ game }) => {
      const seat = toAct(game)!
      const k = knowledge(viewOf(game, seat))
      const n = game.trick.length
      expect(k.winning).toBe(n === 0 ? null : (game.leader + winningIndex(game.trick, k.game)) % 3)
      expect(k.playersAfter).toEqual([(seat + 1) % 3, (seat + 2) % 3].slice(0, 2 - n))
    },
  )

  forAll(
    'is what their own side has for certain',
    [played({ stop: 'play' }), seats()],
    ({ game }, seat) => {
      const v = viewOf(game, seat)
      const mine = (s: Seat): boolean =>
        s === seat ||
        (game.contract!.game !== RAMSCH && s !== game.declarer && seat !== game.declarer)
      const own = game.tricks.filter((t) => mine(t.winner)).flatMap((t) => t.cards)
      const skat = seat === game.declarer && game.pickedUp ? game.skat : []
      expect(mySideHas(v, knowledge(v))).toBe(sumPoints([...own, ...skat]))
    },
  )
})

describe('nobody peeks:', () => {
  /** Half of the deals are played sensibly, half at random; both have positions that the other one never gets to. */
  const alike = (seat = seats(), stop: 'anywhere' | 'play' = 'play') =>
    lookalikes(
      fc.boolean().chain((sense) => played({ stop, sense, jumps: !sense })),
      seat,
    )
  const fromMyChair = () => alike(fc.constant<Seat>(0), 'anywhere')
  /** The game as this player sees it. Whoever tries to write on it is found out as well. */
  const both = ({ seat, real, other }: Lookalikes): [View, View] => [
    viewOf(frozen(real.game), seat),
    viewOf(frozen(other.game), seat),
  ]

  forAll('what the coach says', [alike(seats(), 'anywhere')], (pair) => {
    fc.pre(pair.real.game.phase !== 'done')
    const [v, w] = both(pair)
    expect(situation(w)).toEqual(situation(v))
    if (toAct(pair.real.game) !== pair.seat) return
    if (v.phase === 'play')
      expect(explainPlay(w, simplePlay(w))).toEqual(explainPlay(v, simplePlay(v)))
    if (v.phase === 'push')
      expect(explainPush(w, simplePush(w))).toEqual(explainPush(v, simplePush(v)))
    if (v.phase === 'bidding')
      expect(explainBid(w, simpleBid(w))).toEqual(explainBid(v, simpleBid(v)))
  })

  const FEW = { layouts: 4, budget: 1e9, atLeast: 1, deals: 60 }
  forAll(
    'how the computer players bid, double and play',
    [alike()],
    (pair) => {
      const [v, w] = both(pair)
      expect(simpleBid(w)).toEqual(simpleBid(v))
      expect(simpleKontra(w)).toEqual(simpleKontra(v))
      if (toAct(pair.real.game) !== pair.seat) return
      expect(simplePlay(w)).toEqual(simplePlay(v))
      if (v.declarer !== null)
        expect(advisePlay(w, { ...FEW, exact: 1 })).toEqual(advisePlay(v, { ...FEW, exact: 1 }))
      else expect(adviseRamsch(w, FEW)).toEqual(adviseRamsch(v, FEW))
    },
    { runs: 40 },
  )

  forAll(
    'what the memory test asks, and the answer it takes for right',
    [alike(), fc.nat()],
    (pair, seed) => {
      const [v, w] = both(pair)
      expect(memoryQuestion(w, rng(seed))).toEqual(memoryQuestion(v, rng(seed)))
    },
  )

  forAll(
    'what the page shows: the opening line, the goal, the hand and the description of a position',
    [fromMyChair()],
    ({ real, other }) => {
      const page = (g: GameState): unknown => [
        g.phase === 'push' ? pushText(g) : openingText(g),
        goalOf(g),
        handRows(g),
        describePosition(viewOf(g, 0)),
        [mayKontra(g), ...announcements(g).filter((a) => a.type === 'kontra' && a.seat === 0)],
      ]
      real.states.forEach((g, i) => {
        if (g.phase !== 'done') expect(page(other.states[i]!)).toEqual(page(g))
      })
    },
  )

  forAll('what is read aloud about the actions of others', [fromMyChair()], ({ real, other }) => {
    const aloud = ({ states, log }: Played): unknown =>
      log.map((a, i) =>
        eventOf(a.type === 'kontra' ? a.seat : (toAct(states[i]!) ?? 0), a, states[i + 1]!),
      )
    expect(aloud(other)).toEqual(aloud(real))
  })

  forAll(
    'what the regulars talk about, apart from a declarer who has 61',
    [alike(fc.constant<Seat>(0))],
    ({ real, other }) => {
      const talk = ({ states, log }: Played): unknown =>
        log.map((a, i) => {
          const seat = a.type === 'kontra' ? a.seat : (toAct(states[i]!) ?? 0)
          // This one gives something away on purpose: whoever plays alone knows the skat and says when it is enough.
          return occasions(states[i]!, seat, a, states[i + 1]!).filter((o) => o.cue !== 'sure-win')
        })
      expect(talk(other)).toEqual(talk(real))
    },
    { runs: 150 },
  )
})
