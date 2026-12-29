/**
 * Exact card odds. Everything here is counting, not simulation: all deals that fit what you can see are
 * taken as equally likely. Bidding and play shift the real odds a little; the functions do not know that.
 */

/** Number of ways to pick k things out of n. */
export function choose(n: number, k: number): number {
  if (k < 0 || k > n) return 0
  let r = 1
  for (let i = 1; i <= Math.min(k, n - k); i++) r = (r * (n - i + 1)) / i
  return Math.round(r)
}

/**
 * Chance that a hand of `hand` cards, dealt from `unseen` cards of which `n` are the ones you ask about, holds
 * exactly `k` of them.
 */
const holdsExactly = (k: number, n: number, hand: number, unseen: number): number =>
  (choose(n, k) * choose(unseen - n, hand - k)) / choose(unseen, hand)

/** The same for "at least k". */
export function holdsAtLeast(k: number, n: number, hand: number, unseen: number): number {
  let p = 0
  for (let i = k; i <= Math.min(n, hand); i++) p += holdsExactly(i, n, hand, unseen)
  return p
}

export interface Split {
  /** Cards with the opponent who holds more, and with the other one. */
  more: number
  fewer: number
  /** Cards of the group lying in the skat. Always 0 if you know the skat. */
  skat: number
  chance: number
}

/** "3-1", or "2-1, one in the skat". */
export const splitLabel = (s: Split): string =>
  `${s.more}-${s.fewer}${s.skat ? `, ${s.skat === 1 ? 'one' : 'two'} in the skat` : ''}`

/**
 * How `missing` cards are spread over two opponents, most likely split first.
 *
 * `hands` are the numbers of cards the two still hold. With `skat` = 0 (the declarer, who knows the skat) every
 * missing card is in one of the two hands. With `skat` = 2 (a defender looking at the other two) up to two of them
 * may lie in the skat.
 */
export function splits(
  missing: number,
  hands: readonly [number, number] = [10, 10],
  skat = 0,
): Split[] {
  const [a, b] = hands
  const unseen = a + b + skat
  const total = choose(unseen, a) * choose(unseen - a, b)
  const found = new Map<string, Split>()
  for (let x = 0; x <= Math.min(missing, a); x++) {
    for (let y = 0; y <= Math.min(missing - x, b); y++) {
      const z = missing - x - y
      if (z > skat) continue
      const rest = unseen - missing
      const ways =
        choose(missing, x) *
        choose(missing - x, y) *
        choose(rest, a - x) *
        choose(rest - (a - x), b - y)
      if (ways === 0) continue
      const key = `${Math.max(x, y)}-${Math.min(x, y)}-${z}`
      const old = found.get(key)
      if (old) old.chance += ways / total
      else
        found.set(key, {
          more: Math.max(x, y),
          fewer: Math.min(x, y),
          skat: z,
          chance: ways / total,
        })
    }
  }
  return [...found.values()].toSorted((p, q) => q.chance - p.chance)
}

/** Chance of one particular split, e.g. splitChance(4, 3) = 3-1 of four missing trumps, skat known. */
export function splitChance(
  missing: number,
  more: number,
  hands: readonly [number, number] = [10, 10],
): number {
  return splits(missing, hands).find((s) => s.more === more)?.chance ?? 0
}

/**
 * Before you pick up the skat: chance that it holds at least `atLeast` (1 or 2) of `useful` cards. You see ten
 * cards, so the skat is two out of 22.
 */
export const skatHolds = (useful: number, atLeast: 1 | 2 = 1, unseen = 22): number =>
  holdsAtLeast(atLeast, useful, 2, unseen)

export interface RoundsQuestion {
  /** Cards both opponents hold right now. Ten before the first trick. */
  hands?: readonly [number, number]
  /** Cards of the suit already gone: put into the skat by you, or played. */
  gone?: number
  /** 0 if you know the skat, 2 if two unknown cards lie there. */
  skat?: number
}

/**
 * "Does my suit go round?" You hold `mine` cards of a side suit (seven cards, jacks not counted) and it is led
 * `rounds` times. Chance that both opponents can follow every time, i.e. each of them holds at least `rounds` cards
 * of the suit, so that nobody can trump. Exact as long as nobody has thrown cards of the suit away.
 */
export function goesRound(mine: number, rounds: number, q: RoundsQuestion = {}): number {
  const { hands = [10, 10], gone = 0, skat = 0 } = q
  const missing = 7 - mine - gone
  if (missing < 2 * rounds) return 0
  return splits(missing, hands, skat).reduce((p, s) => p + (s.fewer >= rounds ? s.chance : 0), 0)
}

/**
 * A defender leads a suit of which he holds `mine` cards: chance that the declarer has none of it and can trump.
 * Counts all deals of the 22 unseen cards as equally likely; since declarers hold many trumps and empty suits on
 * purpose, the true figure is higher.
 */
export const declarerIsVoid = (mine: number, declarerCards = 10, unseen = 22): number =>
  holdsExactly(0, 7 - mine, declarerCards, unseen)

/** Chance that you are dealt exactly `k` of `n` special cards (4 jacks, 4 aces, 11 trumps) in your ten. */
export const dealtExactly = (k: number, n: number): number => holdsExactly(k, n, 10, 32)
export const dealtAtLeast = (k: number, n: number): number => holdsAtLeast(k, n, 10, 32)

/** 0.4954 -> "49.5%" */
export const percent = (p: number, digits = 1): string => `${(100 * p).toFixed(digits)}%`
