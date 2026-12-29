/**
 * Every rule of the coach a second time, as a question that a card can answer: does this card do what the sentence says? For a
 * rule that forbids something: does it keep away from it? Written from the sentences, not from the code behind them.
 */
import { danger, isGuard, lineOf, looseTen, underBoss } from '../../src/coach/judge.ts'
import { holes, lowerOut as lowerInNull, upperOut } from '../../src/coach/null.ts'
import {
  higherOut,
  isStopper,
  isWayOut,
  keepsLead,
  kin,
  lowerOut,
  mineOf,
  type RamschPos,
  sameCard,
} from '../../src/coach/ramschRead.ts'
import { after, foeTakes, isBoss, isTrumpCard, type Pos, sideSuits } from '../../src/coach/read.ts'
import {
  type Card,
  isDud,
  isFull,
  isJack,
  isVoid,
  leadOf,
  nullRank,
  pointsOf,
  R10,
  RA,
  RAMSCH,
  RK,
  rankOf,
  type Seat,
  type Suit,
  suitOf,
  TRUMP,
} from '../../src/engine/index.ts'

type Does<P> = Readonly<Record<string, (p: P, c: Card) => boolean>>

const side = (p: Pos, c: Card): boolean => !isTrumpCard(p, c)
const wins = (p: Pos, c: Card): boolean => after(p, c).mine
const suitLength = (p: Pos, c: Card): number => lineOf(p, c).mine.length
const untouched = (p: Pos): number[] =>
  sideSuits(p)
    .filter((s) => s.mine.length > 0 && !s.rounds)
    .map((s) => s.mine.length)
const without = (p: Pos, seat: Seat | null, c: Card): boolean =>
  seat !== null && isVoid(p.k, seat, suitOf(c))
const fewest = (p: Pos): number => Math.min(...p.legal.map(pointsOf))
const ledBy = (p: Pos, seat: Seat | null, c: Card): boolean =>
  p.v.tricks.some((t) => t.leader === seat && leadOf(t.cards[0]!, p.game) === leadOf(c, p.game))
const lowestOf = (p: Pos, c: Card): boolean => lineOf(p, c).mine.at(-1) === c
const sameSide = (p: Pos, c: Card): Card[] =>
  p.legal.filter((x) => side(p, x) && suitOf(x) === suitOf(c))
const others = (p: Pos): Seat[] => ([0, 1, 2] as Seat[]).filter((s) => s !== p.me)

export const DOES: Does<Pos> = {
  // Counting.
  'this-trick-decides': (p, c) => after(p, c).sure && after(p, c).pot >= p.need,
  'must-stop-them': (p, c) => !after(p, c).lost,
  'not-one-point-more': (p, c) => !after(p, c).lost || p.theirs + after(p, c).pot < p.theirTarget,
  'out-of-schneider': (p, c) => after(p, c).sure && p.have + after(p, c).pot >= 31,
  'keep-them-schneider': (p, c) => !after(p, c).lost || p.theirs + after(p, c).pot < 31,
  // Either side.
  'cash-winners': (p, c) => side(p, c) && isBoss(p, c) && after(p, c).sure,
  'force-out-the-ace': (p, c) =>
    side(p, c) && rankOf(c) === RK && p.hand.includes(c + 1) && p.k.unseen.includes(c + 2),
  'under-the-ace': (p, c) => !underBoss(p, c),
  'cheap-on-lost': (p, c) => pointsOf(c) === fewest(p),
  'keep-the-useful-card': (p, c) => side(p, c) && !isGuard(p, c) && !isBoss(p, c),
  'enough-to-win': (p, c) => after(p, c).sure && wins(p, c) && !isJack(c) && !isBoss(p, c),
  'lowest-of-equals': (p, c) =>
    side(p, c) &&
    isBoss(p, c) &&
    (p.turn === 0 || wins(p, c)) &&
    !sameSide(p, c).some((x) => x < c && isBoss(p, x)),
  'bring-the-full-home': (p, c) => after(p, c).sure && wins(p, c) && isFull(c),
  'bring-the-points-home': (p, c) =>
    after(p, c).sure && wins(p, c) && [3, 4].includes(pointsOf(c)) && !isBoss(p, c),
  'guard-the-ten': (p, c) => !isGuard(p, c),
  'clear-short-suit': (p, c) => side(p, c) && suitLength(p, c) === 1,
  // A defender leads.
  'grand-aces': (_, c) => rankOf(c) === RA,
  'grand-strong-suit': (p, c) => {
    const power = (cs: readonly Card[]): number =>
      cs.length + cs.reduce((n, x) => n + (pointsOf(x) >= 10 ? 2 : pointsOf(x) >= 4 ? 1 : 0), 0)
    return (
      side(p, c) && power(lineOf(p, c).mine) >= Math.max(...sideSuits(p).map((s) => power(s.mine)))
    )
  },
  'short-to-friend': (p, c) =>
    side(p, c) && !lineOf(p, c).rounds && suitLength(p, c) === Math.min(...untouched(p)),
  'long-to-foe': (p, c) =>
    side(p, c) && !lineOf(p, c).rounds && suitLength(p, c) === Math.max(...untouched(p)),
  'partner-can-trump': (p, c) => side(p, c) && without(p, p.partner, c) && !without(p, p.decl, c),
  'force-the-jacks': (p, c) => side(p, c) && without(p, p.decl, c),
  'low-from-length': (p, c) => side(p, c) && isDud(c) && suitLength(p, c) >= 3,
  'partners-suit': (p, c) => side(p, c) && ledBy(p, p.partner, c),
  'pull-declarers-trumps': (p, c) => !side(p, c) && isBoss(p, c),
  'boss-trump': (p, c) => !side(p, c) && isBoss(p, c),
  'sharp-ten': (p, c) => looseTen(p, c),
  'force-ruffs': (p, c) => side(p, c) && without(p, p.decl, c),
  'ace-early': (p, c) => side(p, c) && isBoss(p, c) && pointsOf(c) >= 3 && !without(p, p.decl, c),
  'ace-from-length': (p, c) => !(side(p, c) && rankOf(c) === RA && suitLength(p, c) >= 5),
  'make-them-pay': (p, c) => side(p, c) && [3, 4].includes(pointsOf(c)),
  'quiet-lead': (p, c) => side(p, c) && lineOf(p, c).mine.every(isDud),
  'dead-suit': (p, c) => !side(p, c) || !without(p, p.decl, c),
  abc: (p, c) => {
    const d = p.discards.find((x) => x.seat === p.decl && x.on !== TRUMP)
    return !side(p, c) || !d || suitOf(c) === d.on || suitOf(c) === suitOf(d.card)
  },
  'no-trump-lead': (p, c) => side(p, c),
  'ten-small': (p, c) => !looseTen(p, c) && !isGuard(p, c),
  'no-queen-in-the-middle': (_, c) => pointsOf(c) !== 3,
  'idle-nine': (_, c) => !isDud(c),
  // A defender answers.
  smear: (p, c) => after(p, c).sure && isFull(c) && (p.mustFollow || side(p, c)),
  'endangered-full-first': (p, c) =>
    isFull(c) &&
    danger(p, c) >=
      Math.max(...p.legal.filter((x) => isFull(x) && after(p, x).sure).map((x) => danger(p, x))),
  'keep-a-sure-full': (p, c) => !(isFull(c) && isBoss(p, c)),
  'smear-small': (p, c) =>
    after(p, c).sure && !isFull(c) && pointsOf(c) >= 3 && (p.mustFollow || side(p, c)),
  'likely-smear': (p, c) => !wins(p, c) && pointsOf(c) >= 3,
  'not-yet-safe': (_, c) => !isFull(c),
  'partner-will-take-it': (p, c) => !wins(p, c) && pointsOf(c) >= 3,
  'cheap-on-likely-lost': (p, c) => !wins(p, c) && pointsOf(c) === fewest(p),
  'take-it': wins,
  'trump-in-the-middle': wins,
  'second-hand-high': wins,
  'lift-over': wins,
  'leave-partners-trick': (p, c) => side(p, c) || !wins(p, c),
  'spare-your-jacks': (_, c) => !isJack(c),
  'counter-suit': (p, c) => {
    const want = [1, 0, 3, 2][suitOf(c)] as Suit
    return side(p, c) && p.suits[want].mine.some((x) => rankOf(x) === RA)
  },
  'keep-jack': (_, c) => !isJack(c),
  // The declarer leads.
  'draw-trumps': (p, c) => !side(p, c),
  'draw-from-the-top': (p, c) => !side(p, c) && isBoss(p, c),
  'draw-from-below': (p, c) => !side(p, c) && !isJack(c) && pointsOf(c) <= 4,
  'force-the-jack': (p, c) => isJack(c) && p.trumps[0] === c,
  'stop-drawing': side,
  villages: (p, c) => side(p, c) && isFull(c) && isBoss(p, c),
  'side-ace-in-time': (p, c) => side(p, c) && isFull(c) && isBoss(p, c),
  'run-the-long-suit': (p, c) =>
    side(p, c) &&
    isBoss(p, c) &&
    suitLength(p, c) === Math.max(...sideSuits(p).map((s) => s.mine.length)),
  'develop-a-suit': (p, c) =>
    side(p, c) && isDud(c) && [RK, R10].includes(rankOf(lineOf(p, c).mine[0]!)),
  'drive-out-the-last': (p, c) =>
    side(p, c) &&
    suitLength(p, c) >= 3 &&
    !isBoss(p, c) &&
    lineOf(p, c).out.filter((x) => x > c).length === 1,
  'give-up-a-loser': (p, c) => side(p, c) && !isBoss(p, c) && pointsOf(c) <= 4,
  'keep-the-old-man': (_, c) => c !== 31,
  'no-full-into-a-jack': (p, c) => side(p, c) || !isFull(c),
  // The declarer answers.
  'throw-a-loser': (p, c) => side(p, c) && !isBoss(p, c) && pointsOf(c) <= 4,
  'trump-the-fat-one': wins,
  'trump-high-enough': (p, c) => wins(p, c) && !isFull(c) && !isJack(c) && foeTakes(p, c) <= 0.12,
  finesse: (_, c) => rankOf(c) === RK,
  'take-in-the-suit': wins,
  'high-enough-in-the-middle': (p, c) => wins(p, c) && foeTakes(p, c) <= 0.2,
  'take-the-trick': wins,
  // Null.
  'null-lone-eight': (p, c) => suitLength(p, c) === 1 && nullRank(c) === 1,
  'null-lead-low': (p, c) => lowerInNull(p, c).length === 0 && upperOut(p, c).length > 0,
  'null-clear-the-hole': (p, c) => suitLength(p, c) <= 2 && holes(p, lineOf(p, c)).length > 0,
  'null-duck-high': (p, c) =>
    nullRank(c) < nullRank(p.top!) &&
    !p.legal.some((x) => nullRank(x) < nullRank(p.top!) && nullRank(x) > nullRank(c)),
  'null-throw-danger': (p, c) => {
    const weak = sideSuits(p).filter((s) => holes(p, s).length > 0)
    return weak.length > 0
      ? weak.some((s) => s.mine[0] === c)
      : nullRank(c) === Math.max(...p.legal.map((x) => nullRank(x)))
  },
  'null-smallest-over': (p, c) => !p.legal.some((x) => nullRank(x) < nullRank(c)),
  'null-caught': (p, c) => !wins(p, c),
  'null-keep-it-low': (p, c) =>
    nullRank(c) < nullRank(p.top!) || !p.legal.some((x) => nullRank(x) < nullRank(c)),
  'null-dump-high': (_, c) => nullRank(c) > 3,
  'null-open-hole': (p, c) => {
    const shown = (p.v.open ?? []).filter((x) => suitOf(x) === suitOf(c)).map(nullRank)
    return shown.length > 0 && Math.min(...shown) > nullRank(c)
  },
  'null-partner-is-out': (p, c) => without(p, p.partner, c) && !without(p, p.decl, c),
  'null-singleton': (p, c) => suitLength(p, c) === 1 && nullRank(c) > 0,
  'null-attack-low': (p, c) =>
    lowestOf(p, c) && suitLength(p, c) <= 2 && nullRank(c) > 0 && nullRank(c) <= 3,
  'null-return': (p, c) => ledBy(p, p.partner, c) && lowestOf(p, c),
  'null-discard': (p, c) =>
    lineOf(p, c).mine[0] === c &&
    others(p).some((s) => s !== p.decl && ledBy(p, s, c)) &&
    nullRank(c) >= 2,
  'null-discard-idle': (p, c) => without(p, p.decl, c),
  'null-discard-high': (_, c) => nullRank(c) >= 5,
}

const below = (p: RamschPos, c: Card): boolean =>
  p.top !== null && !(leadOf(c, RAMSCH) === leadOf(p.top, RAMSCH) ? c > p.top : isJack(c))
const length = (p: RamschPos, c: Card): number => mineOf(p, leadOf(c, RAMSCH)).length
export const DOES_IN_RAMSCH: Does<RamschPos> = {
  'ramsch-keep-the-jack': (_, c) => !isJack(c),
  'ramsch-middle-card': (p, c) =>
    !isJack(c) && length(p, c) <= 2 && higherOut(p, c).length > 0 && lowerOut(p, c).length > 0,
  'ramsch-bare-ace': (p, c) => rankOf(c) === RA && length(p, c) === 1,
  'ramsch-way-out': (p, c) => higherOut(p, c).length > 0 && keepsLead(p, c) <= 0.35,
  'ramsch-cash-while-cheap': (p, c) =>
    !isJack(c) && higherOut(p, c).length === 0 && kin(p, c).length >= 2,
  'ramsch-small-card-too-early': (p, c) => !(isDud(c) && isWayOut(p, c)),
  'ramsch-dead-suit': (p, c) => isJack(c) || kin(p, c).length > 0,
  'ramsch-high-lead': (p, c) => isJack(c) || higherOut(p, c).length > 0,
  'ramsch-highest-under': (p, c) =>
    below(p, c) && !p.legal.some((x) => x > c && below(p, x) && !sameCard(p, x, c)),
  'ramsch-stay-under': below,
  'ramsch-cheap-trick': (p, c) => !below(p, c),
  'ramsch-take-it-high': (p, c) => higherOut(p, c).length === 0,
  'ramsch-take-it-cheap': (p, c) => pointsOf(c) === Math.min(...p.legal.map(pointsOf)),
  'ramsch-low-in-the-middle': (p, c) => c === Math.min(...p.legal),
  'ramsch-throw-full': (p, c) =>
    isFull(c) && !p.legal.some((x) => isFull(x) && length(p, x) < length(p, c)),
  'ramsch-throw-the-last': (p, c) => [3, 4].includes(pointsOf(c)) && length(p, c) === 1,
  'ramsch-throw-picture': (_, c) => [3, 4].includes(pointsOf(c)),
  'ramsch-no-jack-in': (_, c) => !isJack(c),
  'ramsch-jack-on-a-cheap-trick': (_, c) => isJack(c),
  'ramsch-go-for-the-march': (p, c) => (p.turn === 0 ? higherOut(p, c).length === 0 : !below(p, c)),
  'ramsch-stop-the-march': (p, c) => !below(p, c),
  'ramsch-keep-a-stopper': (p, c) => !isStopper(p, c),
}
