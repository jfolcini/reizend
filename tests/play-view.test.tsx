import { renderToString } from 'preact-render-to-string'
import { describe, expect, it } from 'vitest'

import { SimpleAi } from '../src/ai/index.ts'
import { auctionText } from '../src/app/play/Auction.tsx'
import { legalNow, MyHand, OpenHand } from '../src/app/play/Board.tsx'
import { handRows, heldInPlay, splitAt } from '../src/app/play/cards-in-hand.ts'
import { CoachBody, factsFor, rowsFor, suggestion, TakeOver } from '../src/app/play/Coach.tsx'
import { MoveDetail } from '../src/app/play/MoveDetail.tsx'
import { LastTrickBody, PlayerBody, ScoreSheet } from '../src/app/play/Panels.tsx'
import { reviewBid } from '../src/app/play/review.ts'
import { declarerGoal, goalOf, type Wish } from '../src/app/play/state.ts'
import { Table } from '../src/app/play/table.ts'
import { TableView } from '../src/app/play/TableView.tsx'
import { chantEn, gameDe, gameEn, pct } from '../src/app/play/words.ts'
import { DEFAULTS } from '../src/app/progress.ts'
import {
  apply,
  type Card,
  contract,
  type GameState,
  GRAND,
  gameValue,
  type HouseRules,
  leadOf,
  legalCards,
  NULL,
  newGame,
  OFFICIAL_RULES,
  PUB_RULES,
  parseCards,
  rng,
  type Seat,
  settle,
  signed,
  sortHand,
  toAct,
  viewOf,
} from '../src/engine/index.ts'

const simple = new SimpleAi()
const tick = (): Promise<void> => new Promise((r) => setImmediate(r))

function newTable(
  seed: number,
  wish: Wish = 'any',
  house: HouseRules = OFFICIAL_RULES,
  auction: 'bid' | 'skip' = 'bid',
): Table {
  const t = new Table({
    ai: simple,
    settings: () => ({
      ...DEFAULTS.settings,
      strength: 'club',
      auction,
      coach: 'always',
      house,
      suitsOnly: false,
    }),
    random: rng(seed),
    pace: () => ({ word: 0, card: 0, trick: 0, sweep: 0 }),
    patience: 500,
    save: () => {},
    recordGame: () => {},
    recordDrill: () => {},
  })
  t.setPrefs({ wish })
  return t
}

/** Text a reader would see, without markup. */
const text = (html: string): string =>
  html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ')
function sane(html: string, where: string): void {
  const t = text(html)
  expect(t, where).not.toMatch(/undefined|NaN|\[object|null\b(?! )/)
  // Markup that was not turned into cards or emphasis.
  expect(t, where).not.toMatch(/\*\*/)
}

describe('drawing the table', () => {
  it.each<{ name: string; house: HouseRules; deals: number; wishes: [Wish, Wish] }>([
    { name: 'by the book', house: OFFICIAL_RULES, deals: 30, wishes: ['any', 'alone'] },
    {
      name: 'with the rules of the pub',
      house: PUB_RULES,
      deals: 14,
      wishes: ['defend', 'ramsch'],
    },
    {
      name: 'where everybody doubles and pushes',
      house: { kontra: 'anyone', ramsch: 'push' },
      deals: 14,
      wishes: ['ramsch', 'defend'],
    },
  ])(
    'draws every position of $deals deals $name, with panels, without a broken word',
    async ({ house, deals, wishes }) => {
      let drawn = 0
      for (let i = 0; i < deals; i++) {
        const t = newTable(900 + i, wishes[i % 2], house)
        sane(renderToString(<TableView table={t} />), 'before the deal')
        await t.next()
        let last = ''
        for (let guard = 0; guard < 4000 && !t.over; guard++) {
          const g = t.state.game!
          const key = `${t.state.deal!.log.length}${t.state.done ? 'd' : ''}${t.state.advice ? 'a' : ''}`
          if (key !== last) {
            last = key
            drawn++
            const where = `deal ${i}, ${key}`
            sane(renderToString(<TableView table={t} />), where)
            const { advice } = t.state
            if (advice) {
              sane(
                renderToString(
                  <CoachBody g={g} position={key} advice={advice} open onOpen={() => {}} />,
                ),
                `${where}, coach`,
              )
              const s = suggestion(g, advice)
              expect(s, where).toBeTruthy()
              expect(() => apply(g, s!.action), where).not.toThrow()
              expect(rowsFor(g, advice).rows.every((r) => r.win >= 0 && r.win <= 1)).toBe(true)
              sane(factsFor(g, advice), `${where}, facts`)
              expect(factsFor(g, advice)).not.toMatch(/Left player|Right player/)
            }
            for (const seat of [1, 2] as const)
              sane(renderToString(<PlayerBody g={g} seat={seat} voids />), where)
            if (g.tricks.length > 0) sane(renderToString(<LastTrickBody g={g} />), where)
          }
          if (t.myTurn && t.state.advice) t.act(await simple.act(viewOf(g, 0)))
          await tick()
        }
        expect(t.over, `deal ${i} ends`).toBe(true)
        await tick()
        sane(renderToString(<TableView table={t} onLeave={() => {}} />), `result ${i}`)
        const d = t.state.deal!
        for (const m of d.moves) {
          sane(renderToString(<MoveDetail d={d} m={m} ai={simple} />), `review ${i}/${m.id}`)
          // An older version may have kept a saying that has gone since.
          const old = { ...m, review: m.review && { ...m.review, saying: 'gone' } }
          sane(renderToString(<MoveDetail d={d} m={old} ai={simple} />), `old review ${i}/${m.id}`)
        }
        sane(renderToString(<ScoreSheet rows={t.state.sheet} onClear={() => {}} />), `sheet ${i}`)
      }
      expect(drawn).toBeGreaterThan(10 * deals)
    },
  )

  it('puts Kontra before the card in the panel of the coach, with a button that says it', async () => {
    const t = newTable(900, 'kontra', PUB_RULES, 'skip')
    await t.next()
    while (!(t.state.advice && t.state.doubling)) await tick()
    const g = t.state.game!
    const { advice } = t.state
    for (const say of [true, false]) {
      const doubling = { say, declarerWins: say ? 0.3 : 0.6, even: 2 / 3, samples: 0 }
      const panel = text(
        renderToString(
          <CoachBody
            g={g}
            position="1"
            advice={advice}
            doubling={doubling}
            open
            onOpen={() => {}}
          />,
        ),
      )
      expect(panel.indexOf('First: Kontra or not?')).toBeGreaterThan(0)
      expect(panel.indexOf('Then the card')).toBeGreaterThan(panel.indexOf('First: Kontra or not?'))
      const button = text(
        renderToString(<TakeOver g={g} advice={advice} doubling={doubling} onAct={() => {}} />),
      )
      expect(button).toMatch(say ? /Say Kontra/ : /^\s*Play /)
    }
    const plain = renderToString(
      <CoachBody g={g} position="1" advice={advice} doubling={null} open onOpen={() => {}} />,
    )
    expect(plain).not.toContain('Kontra or not')
  })

  it('shows the open cards of a computer that plays open, and only then', () => {
    const base = newGame(3, 2)
    const discard = base.hands[1].slice(0, 2) as [Card, Card]
    const g = {
      ...base,
      phase: 'play' as const,
      declarer: 1 as Seat,
      bid: 18,
      pickedUp: true,
      skat: discard,
      contract: contract(NULL, { ouvert: true }),
    }
    expect(renderToString(<OpenHand g={g} />)).toContain('open cards')
    expect(renderToString(<OpenHand g={{ ...g, contract: contract(NULL) }} />)).toBe('')
    expect(renderToString(<OpenHand g={{ ...g, declarer: 0 }} />)).toBe('')
  })
})

describe('the hand in two rows', () => {
  it('never tears a suit apart unless it has to, and never loses a card', () => {
    let torn = 0
    for (let seed = 0; seed < 400; seed++) {
      const g = newGame(seed, (seed % 3) as Seat)
      const rows = handRows(g)
      expect(new Set(rows.flat())).toEqual(new Set(g.hands[0]))
      expect(Math.max(...rows.map((r) => r.length))).toBeLessThanOrEqual(8)
      if (rows.length === 2 && leadOf(rows[0]!.at(-1)!, GRAND) === leadOf(rows[1]![0]!, GRAND))
        torn++
    }
    expect(torn).toBe(0)
  })
  it('keeps every card in its row until six are left', () => {
    const all = sortHand(parseCards('CJ HJ DA DK D9 D7 SA S8 C10 H8'), 0)
    expect(splitAt(all, 0)).toBe(6)
    expect(splitAt(all.slice(0, 6), 0)).toBe(0)
    // Ten trumps cannot be split at a suit.
    expect(splitAt(sortHand(parseCards('CJ SJ HJ DJ DA D10 DK DQ D9 D8'), 0), 0)).toBe(5)
  })
  it('remembers the ten cards at the start of play', async () => {
    let g = newGame(1, 1)
    while (g.phase !== 'done') {
      if (g.phase === 'play') expect(heldInPlay(g)).toHaveLength(10)
      g = apply(g, await simple.act(viewOf(g, toAct(g)!)))
    }
  })
  it('knows which cards may be played', async () => {
    let g = newGame(13, 2)
    while (g.phase !== 'done') {
      const legal = legalNow(g)
      if (g.phase === 'play' && toAct(g) === 0) {
        expect(legal).toEqual(legalCards(g.hands[0], g.trick, g.contract!.game))
        const html = renderToString(
          <MyHand g={g} legal={legal} onPick={() => {}} label="Your cards" />,
        )
        expect(html.match(/aria-disabled="true"/g)?.length ?? 0).toBe(
          g.hands[0].length - legal!.length,
        )
      } else expect(legal).toBeNull()
      g = apply(g, await simple.act(viewOf(g, toAct(g)!)))
    }
  })
})

describe('words', () => {
  it('names games in both languages', () => {
    expect(gameDe(contract(3, { hand: true }))).toBe('Kreuz Hand')
    expect(gameDe(contract(GRAND, { ouvert: true }))).toBe('Grand ouvert')
    expect(gameDe(contract(2, { schneiderAnnounced: true }))).toBe('Pik Hand, Schneider angesagt')
    expect(gameDe(contract(NULL, { ouvert: true }))).toBe('Null ouvert')
    expect(gameEn(contract(NULL, { ouvert: true, hand: true }))).toBe('Null, hand, open')
    expect(gameEn(contract(0))).toBe('diamonds')
    expect(
      chantEn(
        gameValue(parseCards('CJ SJ'), contract(3, { hand: true })),
        contract(3, { hand: true }),
      ),
    ).toBe('with 2, game 3, hand 4, times 12 for clubs: 48')
    expect(signed(-48)).toBe('−48')
    expect(pct(0.999)).toBe('99%')
  })
  it('tells the learner what the auction wants from them', () => {
    // Dealer on the left: you are middlehand and speak first.
    let g = newGame(1, 1)
    expect(auctionText(g)).toBe('You sit in *Mittelhand* and speak, Jupp listens. 18, or pass?')
    g = apply(g, { type: 'bid', value: 18 })
    expect(auctionText(g)).toBe('You ask Jupp.')
    g = apply(g, { type: 'hold' })
    expect(auctionText(g)).toBe('Jupp says yes to 18. On to 20, or stop?')
    g = apply(g, { type: 'pass' })
    expect(auctionText(g)).toBe('You are out. Renate asks Jupp.')
    // Dealer on the right: you are forehand and listen.
    g = apply(newGame(1, 2), { type: 'bid', value: 18 })
    expect(auctionText(g)).toBe(
      'You sit in *Vorhand* and listen. Renate asks for 18: yes, or pass?',
    )
    // You dealt: you come last.
    g = newGame(1, 0)
    expect(auctionText(g)).toBe('Jupp asks Renate. You sit in *Hinterhand* and get the winner.')
    g = apply(apply(g, { type: 'pass' }), { type: 'pass' })
    expect(auctionText(g)).toBe('Nobody has bid. Renate may still play for 18.')
  })
})

describe('opinions on bids', () => {
  const v = viewOf(newGame(5, 1), 0)
  const advice = (limit: number, win = 0.8) => ({
    limit,
    games: [{ game: 3 as const, win, value: 24, limit }],
  })
  it('agrees with everything up to the limit and with stopping there', () => {
    expect(reviewBid(v, { type: 'bid', value: 18 }, advice(24)).verdict).toBe('best')
    expect(reviewBid(v, { type: 'pass' }, advice(0)).verdict).toBe('best')
  })
  it('objects to a game thrown away and to a bid without cover', () => {
    expect(reviewBid(v, { type: 'pass' }, advice(24)).verdict).toBe('mistake')
    expect(reviewBid(v, { type: 'pass' }, advice(24, 0.68)).verdict).toBe('slip')
    expect(reviewBid(v, { type: 'bid', value: 20 }, advice(18)).verdict).toBe('slip')
    expect(reviewBid(v, { type: 'bid', value: 27 }, advice(18)).verdict).toBe('mistake')
    expect(reviewBid(v, { type: 'bid', value: 18 }, advice(0, 0.3)).verdict).toBe('mistake')
  })
})

describe('what has to be reached', () => {
  const cards = 'CJ HJ DA DK D9 D7 SA S8 C10 H8 HA CQ'
  const at = (bid: number, extra = {}): GameState => {
    const twelve = parseCards(cards)
    const base = newGame(4, 2)
    return {
      ...base,
      phase: 'play',
      declarer: 0,
      bid,
      pickedUp: true,
      hands: [twelve.slice(0, 10), base.hands[1], base.hands[2]],
      skat: twelve.slice(10),
      contract: contract(0, extra),
    }
  }
  it('is 61, 90 or out of reach for the declarer', () => {
    // With 1, game 2, times 9: 18.
    expect(declarerGoal(at(18))).toBe(61)
    expect(declarerGoal(at(27))).toBe(90)
    expect(declarerGoal(at(33))).toBeNull()
    expect(declarerGoal(at(18, { schneiderAnnounced: true }))).toBe(90)
    expect(declarerGoal(at(18, { schwarzAnnounced: true }))).toBeNull()
    expect(goalOf(at(27))).toBe(90)
  })
  it('is 60 for the defenders, who cannot see an overbid', () => {
    expect(goalOf({ ...at(33), declarer: 1 })).toBe(60)
    expect(goalOf({ ...at(18, { schneiderAnnounced: true }), declarer: 1 })).toBe(31)
  })
  it('is chanted at its real worth even when overbid', () => {
    const c = contract(0)
    const r = settle(parseCards(cards), c, 27, {
      declarerPoints: 80,
      declarerTricks: 7,
      defenderTricks: 3,
    })
    expect(r).toMatchObject({ overbid: true, score: -54 })
    expect(chantEn(r.value, c)).toBe('with 1, game 2, times 9 for diamonds: 18')
  })
})
