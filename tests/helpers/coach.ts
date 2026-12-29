/** What the tests of the coach have in common: comparing sentences with positions, and what a sentence must not look like. */
import { type Card, parseCard, SUIT_NAME, type Suit } from '../../src/engine/index.ts'

/** A sentence that states something checkable, and the check. */
export type Claim<T> = readonly [
  pattern: RegExp,
  holds: (m: RegExpMatchArray, x: T, text: string) => boolean,
]

/** Compares texts with every claim they match and remembers which kinds of sentences were not true. */
export class Claims {
  /** How often each kind of sentence was met. */
  readonly said = new Map<string, number>()
  private readonly wrong = new Map<string, string[]>()

  check<T>(texts: readonly string[], claims: readonly Claim<T>[], x: T, where: string): void {
    for (const text of texts)
      for (const [pattern, holds] of claims) {
        const m = text.match(pattern)
        if (!m) continue
        this.said.set(pattern.source, (this.said.get(pattern.source) ?? 0) + 1)
        if (!holds(m, x, text))
          this.wrong.set(pattern.source, [
            ...(this.wrong.get(pattern.source) ?? []),
            `${where}: "${text}"`,
          ])
      }
  }

  /** Two examples for each kind of sentence that was not true. */
  problems(): string[] {
    return [...this.wrong].map(
      ([k, all]) => `${all.length} of ${this.said.get(k)}: ${all.slice(0, 2).join(' | ')}`,
    )
  }

  /** How often each kind of sentence was met, rarest first. */
  report(): string {
    return [...this.said]
      .toSorted((a, b) => a[1] - b[1])
      .map(([k, n]) => `${String(n).padStart(6)}  ${k}`)
      .join('\n')
  }
}

/** "heart" or "hearts" */
export const suitNamed = (name: string): Suit =>
  SUIT_NAME.findIndex((n) => n === name || n === `${name}s`) as unknown as Suit
export const cardsIn = (text: string): Card[] =>
  [...text.matchAll(/[♦♥♠♣](?:10|[789QKAJ])/gu)].map(([c]) =>
    parseCard(`${'DHSC'['♦♥♠♣'.indexOf(c[0]!)]}${c.slice(1)}`),
  )
const WORDS = 'no one two three four five six seven eight nine ten eleven twelve'.split(' ')
/** "three" or "12" */
export const amount = (w: string): number =>
  /^\d+$/.test(w) ? Number(w) : w.toLowerCase() === 'none' ? 0 : WORDS.indexOf(w.toLowerCase())
export const sentences = (texts: readonly string[]): string[] =>
  texts.flatMap((t) => t.split(/(?<=[.?:]) /))

/** What is wrong with the look of a sentence, or null. */
export function untidy(text: string, most = 330): string | null {
  if (!text) return 'nothing'
  if (/undefined|NaN|null\b|\[object|Infinity/.test(text)) return 'a hole'
  if (/ {2}|\s[.,:;?]|\.\.|,,/.test(text)) return 'odd spacing or punctuation'
  if (/!|—|–/.test(text)) return 'an exclamation mark or a dash'
  if ((text.match(/\*/g) ?? []).length % 2) return 'open emphasis'
  if (/\b(he|him|his|she|her|hers)\b/i.test(text)) return 'a guess about somebody’s sex'
  if (/\b(one|1) (trumps|points|cards|jacks|tricks|hearts|spades|clubs|diamonds)\b/i.test(text))
    return 'a wrong plural'
  if (/\ball two\b/i.test(text)) return '"all two" instead of "both"'
  if (/^[a-z]/.test(text)) return 'a lower-case start'
  if (/\d\s+%/.test(text)) return 'a space before the percent sign'
  return text.length > most ? `${text.length} characters` : null
}
