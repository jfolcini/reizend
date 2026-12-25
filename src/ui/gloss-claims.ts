/**
 * Who says which German word. Every text of a scope asks for the words it contains; the first one to ask gets them, keeps them
 * when it is drawn again, and gives them back when it goes away or says something else.
 */
import { findWords, wordsIn } from '../content/find-words.ts';
import type { Word } from '../content/words.ts';

/** Word → the text that shows its German. Any object will do for a text, as long as it is always the same one. */
export type Claims = Map<Word, object>;

/** A stretch of text, and the German to put behind it. */
export interface Piece {
  text: string;
  german?: string;
}

const NOTHING: ReadonlySet<Word> = new Set();

/** Words whose German the author has written between single stars: "Germans call it *Stich*". */
export function writtenInStars(text: string): ReadonlySet<Word> {
  const german = text.replaceAll('**', '').match(/\*[^*]+\*/g);
  return german ? wordsIn(german.join(' ')) : NOTHING;
}

/** Gives back what `owner` holds, except the words in `keep`. */
export function giveBack(claims: Claims, owner: object, keep: ReadonlySet<Word> = NOTHING): void {
  for (const [word, who] of claims) if (who === owner && !keep.has(word)) claims.delete(word);
}

/** From now on `owner` holds these words, as far as nobody else does, and no others. */
export function claim(claims: Claims, owner: object, words: ReadonlySet<Word>): void {
  giveBack(claims, owner, words);
  for (const word of words) if (!claims.has(word)) claims.set(word, owner);
}

/**
 * Cuts a text behind every word that gets its German here, and claims those words for `owner`. The text may be a part of
 * something longer (`within`, from `at` on), because what stands around a word settles its sense.
 */
export function claimWords(claims: Claims, owner: object, text: string, within = text, at = 0): Piece[] {
  const isFree = (word: Word): boolean => (claims.get(word) ?? owner) === owner;
  const mine = new Set<Word>();
  // What the author says in the same breath needs no second word, here or later.
  for (const word of writtenInStars(within)) if (isFree(word)) mine.add(word);
  const pieces: Piece[] = [];
  let done = 0;
  for (const { word, german, end } of findWords(within)) {
    const here = end - at;
    if (here <= 0 || here > text.length || word.plain || mine.has(word) || !isFree(word)) continue;
    pieces.push({ text: text.slice(done, here), german });
    done = here;
    mine.add(word);
    // "macht den Stich" has shown what a trick is, too.
    for (const shown of wordsIn(german)) if (isFree(shown)) mine.add(shown);
  }
  claim(claims, owner, mine);
  return done < text.length ? [...pieces, { text: text.slice(done) }] : pieces;
}
