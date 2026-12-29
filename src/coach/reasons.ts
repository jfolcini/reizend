/** From rules to reasons: asks a list of maxims about a position and turns the answers into sentences. */
import type { Card } from '../engine/index.ts'
import type { Hit, Maxim } from './maxim.ts'
import type { MoveReview, Reason } from './types.ts'

export interface Found<P> {
  maxim: Maxim<P>
  hit: Hit & { pro: Card[]; con: Card[] }
  /** Weight after asking how much the rule narrows the choice. */
  weight: number
  /** The cards the rule names itself, before adding those that do the same job. */
  named: readonly Card[]
}

/** Every maxim that has something to say about this position, strongest first. */
export function gather<P>(
  p: P,
  maxims: readonly Maxim<P>[],
  legal: readonly Card[],
  sameJob: (a: Card, b: Card) => boolean,
): Found<P>[] {
  const found: Found<P>[] = []
  const among = (cards: readonly Card[], c: Card): boolean => cards.some((x) => sameJob(x, c))
  for (const maxim of maxims) {
    const hit = maxim.look(p)
    if (!hit) continue
    // Cards that do the same job are favored or disfavored together.
    const pro = legal.filter((c) => among(hit.pro, c))
    const con = legal.filter((c) => !pro.includes(c) && among(hit.con ?? [], c))
    if (pro.length === 0 && con.length === 0) continue
    const share = pro.length > 0 ? (pro.length - 1) / Math.max(1, legal.length - 1) : 0
    found.push({
      maxim,
      hit: { ...hit, pro, con },
      weight: hit.weight * (1 - 0.3 * share),
      named: hit.pro,
    })
  }
  return found.toSorted((a, b) => b.weight - a.weight)
}

export const sayingOf = <P>(f: Found<P>): string | undefined =>
  'saying' in f.hit ? f.hit.saying : f.maxim.saying

export function toReason<P>(f: Found<P>, text: string): Reason {
  const saying = sayingOf(f)
  return {
    id: f.maxim.id,
    text,
    weight: Math.round(f.weight * 100) / 100,
    ...(saying ? { saying } : {}),
  }
}

/** The saying of the main reason. One that belongs to a second thought may tell the opposite of the advice. */
export function firstSaying(reasons: readonly Reason[]): { saying?: string } {
  const saying = reasons[0]?.saying
  return saying ? { saying } : {}
}

/** A review as one text, and the same in pieces. */
export const compose = (
  opening: string,
  why: string,
  price = '',
): Pick<MoveReview, 'text' | 'parts'> => ({
  text: [opening, why, price].filter(Boolean).join(' '),
  parts: { opening, why, price },
})
