/** What the regulars may say, and what they must not give away with it. Every deal here once came out of a property. */
import { describe, expect, it } from 'vitest'

import { occasions } from '../src/app/play/talk.ts'
import { parseActions, startOf } from '../src/content/walkthrough.ts'
import { apply, type GameState, type Seat, toAct } from '../src/engine/index.ts'

type Hands = [string, string, string]

/** What the last action of a story gives occasion to say, and who could say it. */
function talk(
  hands: Hands,
  skat: string,
  dealer: Seat,
  story: string,
): [cue: string, by: number[]][] {
  const actions = parseActions(story)
  const last = actions.pop()!
  const g = actions.reduce<GameState>(apply, startOf({ hands, skat, dealer }))
  return occasions(g, toAct(g)!, last, apply(g, last)).map((o) => [o.cue, o.by])
}

describe('when the declarer leads an ace of a side suit', () => {
  // Jupp plays spades. You are out of trumps after the first trick. Is there one left with Renate, or with Jupp?
  const you = 'D7 D8 D9 HJ C7 CK C9 DA H7 C10'
  const story = 'pass; pass; bid 18; pickup; declare S CQ C8; CJ HJ S9; HA'

  it('nobody tells you that your partner still has a trump', () => {
    const with_: Hands = [you, 'H9 HQ HK H10 CA DJ DK H8 S9 D10', 'SK S10 SA SJ S7 C8 DQ CQ SQ S8']
    const without: Hands = [
      you,
      'H9 HQ HK H10 CA DQ DK H8 S9 D10',
      'SK S10 SA SJ S7 C8 DJ CQ SQ S8',
    ]
    expect(talk(with_, 'HA CJ', 1, story)).toEqual([])
    expect(talk(without, 'HA CJ', 1, story)).toEqual([])
  })

  it('your partner may remark on it if you hold a trump yourself', () => {
    const yours: Hands = [
      'D7 D8 S8 HJ C7 CK C9 DA H7 C10',
      'H9 HQ HK H10 CA DQ DK H8 S9 D10',
      'SK S10 SA SJ S7 C8 DJ CQ SQ D9',
    ]
    expect(talk(yours, 'HA CJ', 1, story)).toEqual([['side-ace', [1]]])
  })
})
