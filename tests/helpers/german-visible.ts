/** Looks at a page like a reader who wants to know the German for everything, and lists what is missing. */
import { findWords, wordsIn } from '../../src/content/find-words.ts';
import type { Word } from '../../src/content/words.ts';
import { type Element, hasClass, parseHtml } from './html-tree.ts';

/** These stand in the middle of a sentence; everything else begins a new one. */
const INLINE = new Set(['b', 'i', 'strong', 'em', 'span', 'small', 'a', 's']);
const SUITS: Readonly<Record<string, string>> = { clubs: '♣', spades: '♠', hearts: '♥', diamonds: '♦' };

const isGerman = (e: Element): boolean => e.attrs['lang'] === 'de';
const isScope = (e: Element): boolean => e.attrs['data-scope'] !== undefined;
/** Without German on purpose, or not for reading. */
const isSilent = (e: Element): boolean =>
  e.attrs['data-plain'] !== undefined || e.attrs['aria-hidden'] === 'true';

const nameOf = (e: Element): string =>
  `${e.tag}${e.attrs['id'] ? `#${e.attrs['id']}` : ''}${e.attrs['class'] ? `.${e.attrs['class'].split(' ').join('.')}` : ''}`;
const textOf = (e: Element | string): string =>
  typeof e === 'string' ? e : e.children.map(textOf).join(e.tag === 'svg' ? '' : ' ');

/** A stretch of English that is read as one, and the element it stands in. */
interface Run {
  text: string;
  where: Element;
}

interface Region {
  /** A scope, or the whole page for what stands outside of all scopes. */
  element: Element;
  english: Run[];
  german: string[];
}

/** All scopes of a page with their texts. */
function regions(root: Element): Region[] {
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
      if (isGerman(x)) {
        region.german.push(textOf(x));
        // A word that the author puts between English ones interrupts the sentence, a gloss does not.
        if (!hasClass(x, 'gl')) run += ' ¤ ';
        return;
      }
      if (isSilent(x)) return;
      if (x.tag === 'svg') run += SUITS[x.attrs['aria-label'] ?? ''] ?? '';
      else if (isScope(x)) read(x, begin(x));
      else if (INLINE.has(x.tag)) x.children.forEach(add);
      else {
        flush();
        read(x, region);
      }
    };
    for (const x of e.children) {
      add(x);
      if (apart && typeof x !== 'string' && !hasClass(x, 'gl')) flush();
    }
    flush();
  };
  read(root, begin(root));
  return all;
}

/** English words of the dictionary whose German is nowhere in the scope they stand in. */
function lonelyWords(root: Element): string[] {
  return regions(root).flatMap(({ element, english, german }) => {
    const said = wordsIn(german.join(' · '));
    return english.flatMap(({ text, where }) =>
      findWords(text)
        .filter(({ word }) => !word.plain && !said.has(word))
        .map(({ word, start, end }) => {
          const around = `${text.slice(Math.max(0, start - 40), start)}[${text.slice(start, end)}]${text.slice(end, end + 40)}`;
          return `${word.en} (${word.de}) in “${around.trim()}”, ${nameOf(where)} of ${nameOf(element)}`;
        }),
    );
  });
}

/** What can be tapped: a button or a link that looks like one. Cards and the answers of a question are something else. */
const isButton = (e: Element): boolean =>
  (e.tag === 'button' && !hasClass(e, 'opt') && !hasClass(e, 'card')) || hasClass(e, 'btn');
/** Short texts that are read on their own, wherever the eye falls. */
const isLabel = (e: Element): boolean =>
  isButton(e) ||
  e.tag === 'summary' ||
  e.tag === 'legend' ||
  ['chip', 'count', 'tt-name'].some((c) => hasClass(e, c)) ||
  (hasClass(e, 'cap') && englishOf(e).split(/\s+/).length <= 5);

function* elements(e: Element): Generator<Element> {
  yield e;
  for (const x of e.children) if (typeof x !== 'string') yield* elements(x);
}
/** What eyes can read of an element, language by language. */
const englishOf = (e: Element | string): string => {
  if (typeof e === 'string') return e;
  if (e.tag === 'svg' || hasClass(e, 'vh')) return '';
  return isGerman(e) ? ' ¤ ' : e.children.map(englishOf).join('').trim();
};
const germanOf = (e: Element | string): string => {
  if (typeof e === 'string') return '';
  return isGerman(e) ? textOf(e) : e.children.map(germanOf).join(' · ');
};

/** Words that both languages share, or that are German already, and the one in "3 of 7". */
const SHARED = new Set(
  'grand null hand schneider schwarz kontra re ramsch schieberamsch quiz partner normal tempo of'.split(' '),
);
/** Single letters are cards. */
const isShared = (text: string): boolean =>
  (text.toLowerCase().match(/\p{L}{2,}/gu) ?? []).every((w) => SHARED.has(w));

/** Labels have to say it themselves: nobody looks for the German of a button somewhere above it. */
function englishLabels(root: Element): string[] {
  return [...elements(root)].filter(isLabel).flatMap((e) => {
    const [english, german] = [englishOf(e), germanOf(e)];
    const said = wordsIn(german);
    const missing = findWords(english).filter(({ word }) => !word.plain && !said.has(word));
    if (missing.length > 0)
      return [`label “${english}” lacks ${missing.map(({ word }) => word.de).join(', ')}, ${nameOf(e)}`];
    return isButton(e) && !/\p{L}/u.test(german) && !isShared(english)
      ? [`button “${english}” is English only, ${nameOf(e)}`]
      : [];
  });
}

/** The words of the dictionary that a page uses in its English. */
export const wordsOn = (html: string): Set<Word> =>
  new Set(
    regions(parseHtml(html)).flatMap(({ english }) =>
      english.flatMap(({ text }) => findWords(text).map(({ word }) => word)),
    ),
  );

/** Everything a reader would miss on a page, one line each. An empty list is what we want. */
export function gaps(html: string): string[] {
  const root = parseHtml(html);
  return [...new Set([...lonelyWords(root), ...englishLabels(root)])];
}
