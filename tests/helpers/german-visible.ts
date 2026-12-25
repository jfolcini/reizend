/** Looks at a page like a reader who wants to know the German for everything, and lists what is missing. */
import { findWords, wordsIn } from '../../src/content/find-words.ts';
import type { Word } from '../../src/content/words.ts';
import { type Element, hasClass, parseHtml } from './html-tree.ts';

/** These stand in the middle of a sentence; everything else begins a new one. */
const INLINE = new Set(['b', 'i', 'strong', 'em', 'span', 'small', 'a', 's']);
const SUITS: Readonly<Record<string, string>> = { clubs: '♣', spades: '♠', hearts: '♥', diamonds: '♦' };

const isGerman = (e: Element): boolean => e.attrs['lang'] === 'de';
const isScope = (e: Element): boolean => e.attrs['data-scope'] !== undefined;
const isFold = (e: Element): boolean => e.tag === 'details';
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

/** German on the page. */
interface Said {
  words: ReadonlySet<Word>;
  region: Region;
  /** Put there by the machine: a gloss in a text, or the second line of a label. */
  shown: 'gloss' | 'label' | 'text';
}

interface Region {
  /** A scope, what is folded away in it, or the whole page for what stands outside of all scopes. */
  element: Element;
  around: Region | undefined;
  english: Run[];
}

/** All scopes of a page with their English texts, and the German of the whole page from top to bottom. */
function readPage(root: Element): { regions: Region[]; german: Said[] } {
  const regions: Region[] = [];
  const german: Said[] = [];
  const begin = (element: Element, around?: Region): Region => {
    const region = { element, around, english: [] };
    regions.push(region);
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
        const shown = hasClass(x, 'gl') ? 'gloss' : hasClass(x, 'duo-de') ? 'label' : 'text';
        german.push({ words: wordsIn(textOf(x)), region, shown });
        // A word that the author puts between English ones interrupts the sentence, a gloss does not.
        if (shown !== 'gloss') run += ' ¤ ';
        return;
      }
      if (isSilent(x)) return;
      if (x.tag === 'svg') run += SUITS[x.attrs['aria-label'] ?? ''] ?? '';
      else if (isScope(x) || isFold(x)) read(x, begin(x, region));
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
  return { regions, german };
}

/** How far the German of a word reaches: to the end of the scope it is said in, of the section, or of the whole page. */
export type Reach = (word: Word) => 'scope' | 'section' | 'page';
const IN_ITS_SCOPE: Reach = () => 'scope';

function* upwards(from: Region): Generator<Region> {
  for (let at: Region | undefined = from; at; at = at.around) yield at;
}
/** The region that a word of this one belongs to: a section is a scope that no other one is around. */
function homeOf(region: Region, far: ReturnType<Reach>): Region {
  const above = [...upwards(region)];
  if (far === 'page') return above.at(-1)!;
  if (far === 'section') return above.at(-2) ?? region;
  return above.find(({ element }) => !isFold(element))!;
}
/** What is folded away counts only for those who have opened it. */
const isHeard = (said: Said, by: Region): boolean => {
  const fold = [...upwards(said.region)].find(({ element }) => isFold(element));
  return !fold || [...upwards(by)].includes(fold);
};
const reaches = (said: Said, word: Word, by: Region, reach: Reach): boolean =>
  said.words.has(word) && isHeard(said, by) && homeOf(said.region, reach(word)) === homeOf(by, reach(word));

/** English words of the dictionary whose German is nowhere within reach. */
function lonelyWords(root: Element, reach: Reach): string[] {
  const { regions, german } = readPage(root);
  return regions.flatMap((region) =>
    region.english.flatMap(({ text, where }) =>
      findWords(text)
        .filter(({ word }) => !word.plain && !german.some((said) => reaches(said, word, region, reach)))
        .map(({ word, start, end }) => {
          const around = `${text.slice(Math.max(0, start - 40), start)}[${text.slice(start, end)}]${text.slice(end, end + 40)}`;
          return `${word.en} (${word.de}) in “${around.trim()}”, ${nameOf(where)} of ${nameOf(region.element)}`;
        }),
    ),
  );
}

/** German in the texts that says nothing new: a gloss or a label within reach has said all of it before. */
export function repeats(html: string, reach = IN_ITS_SCOPE): string[] {
  const { german } = readPage(parseHtml(html));
  return german.flatMap(({ words, region, shown }, i) => {
    // Outside of all scopes nobody listens: a list of contents may use every word there is.
    const before = german.slice(0, i).filter((x) => x.shown !== 'text' && x.region.around);
    const isOld = (word: Word): boolean => before.some((said) => reaches(said, word, region, reach));
    return shown === 'gloss' && [...words].every(isOld)
      ? [`${[...words].map((w) => w.en).join(', ')} again in ${nameOf(region.element)}`]
      : [];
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
  ['chip', 'tt-name'].some((c) => hasClass(e, c)) ||
  (['cap', 'count'].some((c) => hasClass(e, c)) && englishOf(e).split(/\s+/).length <= 5);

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
/** What a label says by itself. A gloss is there by chance: another text may have it tomorrow. */
const germanOf = (e: Element | string): string => {
  if (typeof e === 'string') return '';
  if (hasClass(e, 'gl')) return '';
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

/** The words of the dictionary that a page uses in its English. "Kontra" is German wherever it stands. */
export const wordsOn = (html: string): Set<Word> =>
  new Set(
    readPage(parseHtml(html)).regions.flatMap(({ english }) =>
      english.flatMap(({ text }) =>
        findWords(text)
          .filter(({ german, start, end }) => text.slice(start, end) !== german)
          .map(({ word }) => word),
      ),
    ),
  );

/** Everything a reader would miss on a page, one line each. An empty list is what we want. */
export function gaps(html: string, reach = IN_ITS_SCOPE): string[] {
  const root = parseHtml(html);
  return [...new Set([...lonelyWords(root, reach), ...englishLabels(root)])];
}
