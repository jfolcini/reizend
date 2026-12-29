/** What was right or wrong with the card that was played, in a game with a declarer. */
import type { PlayAdvice, PlayOption } from '../ai/types.ts'
import { type Card, isFull, NULL, type View } from '../engine/index.ts'
import { compare, deciding } from './compare.ts'
import { fallback, numbers } from './fallback.ts'
import { favorRules, forecast, level, noise, optionOf, per100 } from './numbers.ts'
import { consult } from './play.ts'
import { stake } from './points.ts'
import { reviewRamsch } from './ramsch.ts'
import { isRamsch } from './ramschRead.ts'
import { isNull, type Pos, read, sameCard } from './read.ts'
import { compose, type Found, firstSaying, sayingOf, toReason } from './reasons.ts'
import type { MoveReview, Names, Reason, Verdict } from './types.ts'
import { cards, lower, t, vary } from './words.ts'

/** From this weight on a warning is good enough to criticize a card. */
const HABIT = 0.5
/** Points given away on average before a warning counts. Below that the card was lost anyway. */
const WASTE = 2.5
/** Rules about giving points to a trick that is not ours. */
const GIVES = new Set(['cheap-on-lost', 'cheap-on-likely-lost', 'not-yet-safe'])

/** Everything a review looks at. */
interface Case {
  p: Pos
  chosen: Card
  mine: PlayOption
  /** The better card to talk about. */
  best: PlayOption
  advice: PlayAdvice
  found: readonly Found<Pos>[]
}
interface Judged {
  verdict: Verdict
  lost: number
  points: number
  wasteful: boolean
}

/** `given` is the advice as the computer player gave it, `advice` has the card in front that the coach recommends. */
function verdictOf(
  p: Pos,
  chosen: Card,
  given: PlayAdvice,
  advice: PlayAdvice,
  found: readonly Found<Pos>[],
): Judged {
  const first = advice.options[0]!
  const top = advice.options.reduce((most, o) => (o.win > most.win ? o : most), first)
  const mine = optionOf(advice, chosen) ?? first
  // Whoever plays the best card of the computer is right as well, even if the coach would rather talk about another one.
  if ([first, given.options[0]!, top].some((o) => sameCard(p, chosen, o.card)))
    return { verdict: 'best', lost: 0, points: 0, wasteful: false }
  const lost = Math.max(0, top.win - mine.win)
  const points = p.game === NULL ? 0 : Math.max(0, first.points - mine.points)
  const x = lost - noise(advice.samples)
  let verdict: Verdict = x <= 0.015 ? 'good' : x <= 0.07 ? 'slip' : x <= 0.2 ? 'mistake' : 'blunder'
  let wasteful = false
  if (verdict === 'good' && stake(p) !== 'nothing') {
    // Points given away for nothing are a slip even if this game can bear it.
    const warned = found.some(
      (f) => f.weight >= HABIT && f.hit.con.includes(chosen) && !f.hit.con.includes(first.card),
    )
    wasteful = points >= 7 || (warned && points >= WASTE)
    if (wasteful) verdict = 'slip'
  }
  if (!advice.samples && verdict === 'blunder') verdict = 'mistake'
  return { verdict, lost, points, wasteful }
}

/** The rule was not followed: the card is none of those it asks for, and does not do what it says in some other way. */
const missedBy = (f: Found<Pos>, chosen: Card): boolean =>
  !f.hit.pro.includes(chosen) && !f.hit.also?.(chosen)

/**
 * The better card to talk about. If no rule speaks for the best one but one speaks for a card that is just as good,
 * the player learns more from that one.
 */
function teachable(p: Pos, chosen: Card, a: PlayAdvice, found: readonly Found<Pos>[]): PlayOption {
  const best = a.options[0]!
  const taught = (o: PlayOption): boolean =>
    found.some(
      (f) =>
        f.weight >= 0.35 &&
        f.hit.pro.includes(o.card) &&
        missedBy(f, chosen) &&
        !!f.hit.why(o.card),
    )
  if (taught(best)) return best
  const equal = (o: PlayOption): boolean =>
    Math.abs(best.win - o.win) < 0.01 &&
    Math.abs(best.points - o.points) < 1.5 &&
    !sameCard(p, o.card, chosen)
  return a.options.find((o) => equal(o) && taught(o)) ?? best
}

const speaksFor = (found: readonly Found<Pos>[], c: Card): Found<Pos>[] =>
  found.filter((f) => f.hit.pro.includes(c) && f.hit.why(c))
const warnsOf = (x: Case): Found<Pos>[] =>
  x.found.filter(
    (f) =>
      f.hit.con.includes(x.chosen) && f.hit.but?.(x.chosen) && !f.hit.con.includes(x.best.card),
  )

// ---------------------------------------------------------------------------------------------------------
// Praise

/** A rule warned against this card, but in this deal it gave nothing away. Then it is no mistake, and the text says why. */
function forgiven(x: Case, warned: Found<Pos>): string {
  if (GIVES.has(warned.maxim.id) && isFull(x.chosen))
    return `${t(x.chosen)} was lost anyway: sooner or later they would have caught it, so it costs nothing now.`
  return speaksFor(x.found, x.best.card).length > 0
    ? `${t(x.best.card)} is the usual card, but here it comes to the same.`
    : `${t(x.best.card)} is worth about the same.`
}

function praise(
  x: Case,
  verdict: 'best' | 'good',
): Partial<MoveReview> & Pick<MoveReview, 'text' | 'reasons'> {
  const { p, chosen, best, advice, found } = x
  const forMine = speaksFor(found, chosen)
  // If the rule names the neighbor of the card that was played, its text is about the neighbor.
  const named = forMine[0]?.named.includes(chosen)
    ? chosen
    : (forMine[0]?.named.find((c) => sameCard(p, c, chosen)) ?? chosen)
  const reasons = forMine.slice(0, 2).map((f) => toReason(f, f.hit.why(named)))
  const twin = named === chosen ? '' : `${t(chosen)} does the same job as ${t(named)}. `
  const habit = warnsOf(x).find((f) => f.weight >= HABIT)
  const others = level(advice)
    ? 'Any card will do here.'
    : `${t(best.card)} is worth about the same.`
  const why =
    verdict === 'best'
      ? (reasons[0]?.text ??
        fallback(
          p,
          { ...advice, options: [x.mine, ...advice.options.filter((o) => o !== x.mine)] },
          found,
        ).text)
      : habit && reasons.length === 0
        ? forgiven(x, habit)
        : (reasons[0]?.text ?? others)
  const word =
    verdict === 'best'
      ? vary(p, 'yes', ['That is the card.', 'Right.', 'Yes.', 'Exactly.'])
      : habit && reasons.length === 0
        ? 'Good enough.'
        : vary(p, 'fine', ['Good enough.', 'Fine.', 'Nothing wrong with that.'])
  // "Better" only if the numbers that everybody sees say so.
  const clear = forecast(best) - forecast(x.mine) > noise(advice.samples)
  return {
    ...compose(word, `${twin}${why}`),
    ...(verdict === 'good' && clear ? { better: best.card } : {}),
    reasons,
    ...firstSaying(reasons),
  }
}

// ---------------------------------------------------------------------------------------------------------
// Criticism

interface Complaint {
  text: string
  /** The rule that was broken, if it was one. */
  lesson?: Found<Pos>
  /** The text gives the numbers already. */
  counted?: boolean
}

/** The reason that speaks against the card that was played, and for the better one. */
function complaint(x: Case): Complaint {
  const { p, chosen, best, advice, found } = x
  const [warned] = warnsOf(x)
  const missed = speaksFor(found, best.card).find((f) => missedBy(f, chosen))
  const key = deciding(p, advice, best.card, chosen)
  // A strong warning says what was wrong with this card. A weak one steps back behind a better reason.
  if (warned && (warned.weight >= HABIT || (!key && warned.weight >= (missed?.weight ?? 0))))
    return { text: warned.hit.but!(chosen, best.card), lesson: warned }
  if (missed && (missed.weight >= HABIT || !key))
    return { text: missed.hit.why(best.card), lesson: missed }
  if (key) return { text: key.text }
  const difference = compare(p, best.card, chosen)
  if (difference) return { text: difference.text }
  const counted = numbers(p, advice, best, x.mine)
  return counted ? { text: counted, counted: true } : { text: '' }
}

function priceOf(x: Case, points: number): string {
  const [from, to] = [per100(forecast(x.best)), per100(forecast(x.mine))]
  if (from - to >= 15) return `Your chances drop from ${from} in 100 to ${to || 'nothing'}.`
  if (from - to >= 2) return `${t(x.chosen)} costs about ${from - to} wins in 100.`
  if (points < 2 || isNull(x.p)) return ''
  return `${forecast(x.best) >= 0.9 ? 'The game can bear it' : 'Your chances stay the same'}, but ${t(x.chosen)} gave away about ${Math.round(points)} points.`
}

/** The table shows three lines and cuts the rest, so the price and the rule for the other side wait until there is room. */
const ROOM = 280

function criticize(
  x: Case,
  points: number,
): Partial<MoveReview> & Pick<MoveReview, 'text' | 'reasons'> {
  const { p, chosen, best, advice, found } = x
  const { text, lesson, counted } = complaint(x)
  const rule = speaksFor(found, chosen).find(
    (f) => !f.hit.pro.includes(best.card) && f.weight >= 0.35,
  )
  const usually =
    rule && !(lesson && lesson.weight >= rule.weight && lesson.hit.con.includes(chosen))
      ? `Usually ${t(chosen)} would be right: ${lower(rule.maxim.rule)}`
      : ''
  let left = ROOM - text.length
  const price = [advice.samples && !counted ? priceOf(x, points) : '', usually].filter((extra) => {
    const fits = extra !== '' && extra.length < left
    if (fits) left -= extra.length
    return fits
  })
  const support = speaksFor(found, best.card)
    .slice(0, 3)
    .map((f): Reason => toReason(f, f.hit.why(best.card)))
  const { id, text: other, weight } = fallback(p, advice, found, chosen)
  const saying = lesson && sayingOf(lesson)
  return {
    ...compose(`Better was ${t(best.card)}.`, text, price.join(' ')),
    better: best.card,
    reasons: support.length > 0 ? support : [{ id, text: other, weight }],
    // One mistake, one lesson: the one the text is about.
    broke: lesson ? [lesson.maxim.id] : [],
    ...(saying ? { saying } : {}),
  }
}

export function reviewPlay(v: View, chosen: Card, given: PlayAdvice, names?: Names): MoveReview {
  if (isRamsch(v)) return reviewRamsch(v, chosen, given, names)
  const p = read(v, names)
  const nothing = { verdict: 'best', lost: 0, lostPoints: 0, reasons: [] } as const
  if (p.legal.length === 1)
    return { ...nothing, reasons: [], ...compose('', `${t(chosen)} was your only legal card.`) }
  if (p.legal.every((c) => sameCard(p, c, chosen)))
    return {
      ...nothing,
      reasons: [],
      ...compose('', `${cards(p.legal, 'or')}: the same card here, nothing to decide.`),
    }
  const found = consult(p)
  const advice = favorRules(given, found)
  const { verdict, lost, points, wasteful } = verdictOf(p, chosen, given, advice, found)
  const mine = optionOf(advice, chosen) ?? advice.options[0]!
  const x: Case = { p, chosen, mine, best: teachable(p, chosen, advice, found), advice, found }
  // Of two cards that do the same job, talk about the one the rule would name.
  const [speaker] = speaksFor(found, x.best.card)
  const twin = speaker?.named.find((c) => sameCard(p, c, x.best.card))
  if (speaker && twin !== undefined && !speaker.named.includes(x.best.card))
    x.best = optionOf(advice, twin) ?? x.best
  const base = { verdict, lost, lostPoints: points, ...(wasteful ? { wasteful } : {}) }
  return {
    ...base,
    ...(verdict === 'best' || verdict === 'good' ? praise(x, verdict) : criticize(x, points)),
  }
}
