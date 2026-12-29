/**
 * Who says which German word. Every text of a scope asks for the words it contains; the first one to ask gets them, keeps them
 * when it is drawn again, and gives them back when it goes away or says something else.
 *
 * In a lesson the scopes share their words: one that the reader knows from an earlier level is said once on the whole page, a
 * new one once in a section. The books of the lesson hold which scope says it.
 */
import { findWords, wordsIn } from '../content/find-words.ts'
import type { Word } from '../content/words.ts'

/** What has been said in one scope, or on one page of a scope that has several. */
export interface Claims {
  /**
   * Word → whoever shows its German. The first one has it; labels and authors do not ask, they line up behind it and have the
   * word when it goes away. Any object will do for a text, as long as it is always the same one.
   */
  readonly texts: Map<Word, readonly object[]>
  /** Missing outside of lessons, where every scope speaks for itself. */
  readonly books?: Books | undefined
}

export interface Books {
  /** Does the reader know this word from an earlier level? */
  readonly knows: (word: Word) => boolean
  /** Word → the scope that says it, for the words that are known. */
  readonly page: Map<Word, Claims>
  /** The same for the new ones. Only sections have it. */
  readonly section?: Map<Word, Claims>
}

/** A stretch of text, and the German to put behind it. */
export interface Piece {
  text: string
  german?: string
}

const NOTHING: ReadonlySet<Word> = new Set()

/** Words whose German the author has written between single stars: "Germans call it *Stich*". */
export function writtenInStars(text: string): ReadonlySet<Word> {
  const german = text.replaceAll('**', '').match(/\*[^*]+\*/g)
  return german ? wordsIn(german.join(' ')) : NOTHING
}

/** Where it is written down who says this word, beyond the scope itself. */
const bookOf = ({ books }: Claims, word: Word): Map<Word, Claims> | undefined =>
  books?.knows(word) ? books.page : books?.section

/** No other text has this word: none in the scope, and none in the lesson or the section around it. */
const isFree = (claims: Claims, owner: object, word: Word): boolean =>
  (claims.texts.get(word)?.[0] ?? owner) === owner &&
  (bookOf(claims, word)?.get(word) ?? claims) === claims

/** Gives back what `owner` shows, except the words in `keep`. Other texts of the scope may have it then. */
export function giveBack(
  { texts }: Claims,
  owner: object,
  keep: ReadonlySet<Word> = NOTHING,
): void {
  for (const [word, line] of texts) {
    if (keep.has(word) || !line.includes(owner)) continue
    const others = line.filter((who) => who !== owner)
    if (others.length > 0) texts.set(word, others)
    else texts.delete(word)
  }
}

/** From now on `owner` shows the German of these words, and of no others. */
export function claim(claims: Claims, owner: object, words: ReadonlySet<Word>): void {
  giveBack(claims, owner, words)
  for (const word of words) {
    const line = claims.texts.get(word) ?? []
    if (!line.includes(owner)) claims.texts.set(word, [...line, owner])
    const book = bookOf(claims, word)
    if (book && !book.has(word)) book.set(word, claims)
  }
}

/** Nobody in the scope says these words any more, so other scopes may have them. */
export function tidy(claims: Claims): void {
  for (const book of [claims.books?.page, claims.books?.section])
    for (const [word, who] of book ?? [])
      if (who === claims && !claims.texts.has(word)) book?.delete(word)
}

/** The scope goes away, and other scopes may have its words. */
export function leave(claims: Claims): void {
  for (const book of [claims.books?.page, claims.books?.section])
    for (const [word, who] of book ?? []) if (who === claims) book?.delete(word)
}

/** A copy for what is folded away: it knows what has been said so far, and nobody outside hears what is said in it. */
export const aside = ({ texts, books }: Claims): Claims => ({
  texts: new Map(texts),
  books: books && { ...books, page: new Map(books.page), section: new Map(books.section) },
})

/**
 * Cuts a text where the German of a word belongs, and claims those words for `owner`. The text may be a part of something
 * longer (`within`, from `at` on), because what stands around a word settles its sense and whether there is a good place.
 */
export function claimWords(
  claims: Claims,
  owner: object,
  text: string,
  within = text,
  at = 0,
): Piece[] {
  // What the author says in the same breath needs no second word, here or later.
  const mine = new Set(writtenInStars(within))
  const pieces: Piece[] = []
  let done = 0
  for (const { word, german, place = -1 } of findWords(within)) {
    const here = place - at
    if (
      here <= 0 ||
      here > text.length ||
      word.plain ||
      mine.has(word) ||
      !isFree(claims, owner, word)
    )
      continue
    pieces.push({ text: text.slice(done, here), german })
    done = here
    mine.add(word)
    // "macht den Stich" has shown what a trick is, too.
    for (const shown of wordsIn(german)) mine.add(shown)
  }
  claim(claims, owner, mine)
  return done < text.length ? [...pieces, { text: text.slice(done) }] : pieces
}
