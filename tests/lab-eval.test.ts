import { describe, expect, it } from 'vitest'

import fixture from '../data/lab/eval-fixture.json' with { type: 'json' }
import {
  estimateWin,
  estimateWinAfterDiscard,
  estimateWinMask,
  winLogit,
} from '../src/ai/handEval.ts'
import { type Game, GRAND, NULL, parseCards, sumPoints, toMask } from '../src/engine/index.ts'

type Row = [string, string, number, number, number, number, number]
const rows = fixture.rows as Row[]
const H = parseCards

describe('hand evaluation', () => {
  it('gives the same numbers as the C version the lab uses', () => {
    expect(rows.length).toBeGreaterThan(300)
    for (const [ten, skat, g, fore, points, known, want] of rows) {
      const open = g === 6
      const game = (open ? NULL : g) as Game
      const got = winLogit(
        toMask(H(ten)),
        known ? toMask(H(skat)) : 0,
        game,
        fore === 1,
        points,
        open,
      )
      expect(Math.abs(got - want), `${ten} | ${skat} game ${g}`).toBeLessThan(0.002)
      const p = estimateWin(H(ten), game, {
        forehand: fore === 1,
        skatPoints: points,
        ...(known ? { skat: H(skat) } : {}),
        open,
      })
      expect(p).toBeCloseTo(1 / (1 + Math.exp(-got)), 10)
    }
  })

  const win = (ten: string, skat: string, game: Game, forehand = false): number =>
    estimateWinAfterDiscard(H(ten), H(skat), game, forehand)

  it('ranks hands the way a player would', () => {
    const strong = win('CJ SJ HJ CA C10 CK C9 HA H10 S7', 'D7 D8', 3)
    const fair = win('CJ HJ CA CK C9 C7 HA H9 S7 S8', 'D10 D8', 3)
    const poor = win('DJ C10 CK C9 C7 HK H9 S7 S8 DQ', 'D10 D8', 3)
    expect(strong).toBeGreaterThan(0.95)
    expect(strong).toBeGreaterThan(fair)
    expect(fair).toBeGreaterThan(poor)
    expect(poor).toBeLessThan(0.35)
  })

  it('likes points in the skat, trumps, and the lead in a Grand', () => {
    const ten = H('CJ HJ CA CK C9 C7 HA H9 S7 S8')
    const at = (skatPoints: number): number => estimateWin(ten, 3, { forehand: false, skatPoints })
    expect(at(20)).toBeGreaterThan(at(0))
    const grand = 'CJ SJ HA H10 HK SA S10 D9 D8 C7'
    expect(win(grand, 'C8 C9', GRAND, true)).toBeGreaterThan(win(grand, 'C8 C9', GRAND, false))
  })

  it('knows a safe Null from a broken one', () => {
    const safe = win('C7 C8 C9 S7 S9 H7 H8 H9 D7 D8', 'CA SA', NULL)
    const broken = win('CA CK S8 S9 H7 HA H9 D7 DA DK', 'CQ SA', NULL)
    expect(safe).toBeGreaterThan(0.9)
    expect(broken).toBeLessThan(0.1)
  })

  it('is fast enough for a bid decision', () => {
    const masks = rows.map((r) => [toMask(H(r[0])), toMask(H(r[1])), sumPoints(H(r[1]))] as const)
    let sum = 0
    const t0 = performance.now()
    let n = 0
    while (n < 300_000) {
      for (const [ten, skat, pts] of masks) {
        sum += estimateWinMask(ten, skat, (n % 6) as Game, (n & 1) === 0, pts)
        n++
      }
    }
    expect(sum).toBeGreaterThan(0)
    // About 30 ms on an idle desktop core; the bound only catches an accidental allocation in the loop.
    expect(performance.now() - t0).toBeLessThan(3000)
  })
})
