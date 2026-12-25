/** Looks at a page like a reader who wants to know the German for everything, and lists the words that have none. */
import { findWords, wordsIn } from '../../src/content/find-words.ts';
import type { Word } from '../../src/content/words.ts';
import { type Element, hasClass } from './html-tree.ts';

/** These stand in the middle of a sentence; everything else begins a new one. */
const INLINE = new Set(['b', 'i', 'strong', 'em', 'span', 'small', 'a', 's']);
const SUITS: Readonly<Record<string, string>> = { clubs: '♣', spades: '♠', hearts: '♥', diamonds: '♦' };

/** Without German on purpose, or not for reading. */
const silent = (e: Element): boolean =>
  e.attrs['data-plain'] !== undefined || e.attrs['aria-hidden'] === 'true';

/** A stretch of English that is read as one, and the element it stands in. */
interface Run {
  text: string;
  where: Element;
}

interface Region {
  /** The scope, or an element with a name of its own outside of all scopes. */
  element: Element;
  english: Run[];
  german: string[];
}

export interface Missing {
  word: Word;
  /** What stands in the text, with a few words around it. */
  context: string;
  where: Element;
  region: Element;
}

/** All scopes of a page with their texts. What stands outside of them is collected in one region per element of `alone`. */
function regions(root: Element, alone: (e: Element) => boolean): Region[] {
  const all: Region[] = [];
  const begin = (element: Element): Region => {
    const region = { element, english: [], german: [] };
    all.push(region);
    return region;
  };
  const read = (e: Element, region: Region): void => {
    // Links side by side in a list of contents are labels of their own, a link in a sentence is part of it.
    const apart = e.children.every((x) => typeof x !== 'string' || !x.trim());
    let run = '';
    const flush = (): void => {
      if (run.trim()) region.english.push({ text: run.replace(/\s+/g, ' '), where: e });
      run = '';
    };
    const add = (x: Element | string): void => {
      if (typeof x === 'string') {
        run += x;
        return;
      }
      if (x.attrs['lang'] === 'de') {
        region.german.push(textOf(x));
        // A word that the author puts between English ones interrupts the sentence, a gloss does not.
        if (!hasClass(x, 'gl')) run += ' ¤ ';
        return;
      }
      if (silent(x)) return;
      if (x.tag === 'svg') run += SUITS[x.attrs['aria-label'] ?? ''] ?? '';
      else if (x.attrs['data-scope'] !== undefined) read(x, begin(x));
      else if (INLINE.has(x.tag) && !alone(x)) x.children.forEach(add);
      else {
        flush();
        read(x, inScope(region) || !alone(x) ? region : begin(x));
      }
    };
    for (const x of e.children) {
      add(x);
      if (apart && typeof x !== 'string' && !hasClass(x, 'gl')) flush();
    }
    flush();
  };
  const inScope = (r: Region): boolean => r.element.attrs['data-scope'] !== undefined;
  read(root, begin(root));
  return all;
}

export const textOf = (e: Element | string): string =>
  typeof e === 'string' ? e : e.children.map(textOf).join(e.tag === 'svg' ? '' : ' ');

/** The English words of the dictionary that a reader meets without their German. */
export function withoutGerman(root: Element, alone: (e: Element) => boolean = () => false): Missing[] {
  return regions(root, alone).flatMap(({ element, english, german }) => {
    const said = wordsIn(german.join(' · '));
    return english.flatMap(({ text, where }) =>
      findWords(text)
        .filter(({ word }) => !word.plain && !said.has(word))
        .map(({ word, start, end }) => ({
          word,
          where,
          region: element,
          context: `${text.slice(Math.max(0, start - 40), start)}[${text.slice(start, end)}]${text.slice(end, end + 40)}`,
        })),
    );
  });
}

export const nameOf = (e: Element): string =>
  `${e.tag}${e.attrs['id'] ? `#${e.attrs['id']}` : ''}${e.attrs['class'] ? `.${e.attrs['class'].split(' ').join('.')}` : ''}`;
