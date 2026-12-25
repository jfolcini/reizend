/** Finds the words of words.ts in English sentences, and their German in German ones. */
import { WORDS, type Word } from './words.ts';

export interface Found {
  word: Word;
  /** The German form that fits here. */
  german: string;
  /** Where the English stands in the text; an "’s" belongs to it. */
  start: number;
  end: number;
}

interface Form {
  word: Word;
  german: string;
  first: string;
  /** Letters without what stands in brackets. */
  length: number;
  /** Has something in brackets. */
  picky: boolean;
  /** Matches at one place only (sticky). Made when it is needed first: most pages need few of them. */
  pattern: () => RegExp;
}

/** `(!before) words (!after)`; both brackets may be missing. */
const SHAPE = /^(?:\((!)?([^)]+)\) )?([^(]+?)(?: \((!)?([^)]+)\))?$/;
/** Between two words: a space, and the stars of the tiny markup. */
const GAP = '[ *]+';
/** What "…" stands for: a few words of the same clause, or none. */
const FEW_WORDS = `(?:${GAP}[^.,;:!?()]{1,30}?)?${GAP}`;
const NO_LETTER_BEFORE = '(?<![\\p{L}\\p{N}])';
const NO_LETTER_AFTER = '(?![\\p{L}\\p{N}])';

const once = <T>(make: () => T): (() => T) => {
  let made: T | undefined;
  return () => {
    made ??= make();
    return made;
  };
};

function read(key: string, german: string, word: Word): Form {
  const [, notBefore, before, words, notAfter, after] = SHAPE.exec(key)!;
  const pattern = once(() => {
    const ahead = before ? `(?<${notBefore ?? '='}${NO_LETTER_BEFORE}(?:${before})${GAP})` : '';
    const behind = after ? `(?${notAfter ?? '='}(?:${GAP})?(?:${after})${NO_LETTER_AFTER})` : '';
    const inside = words!
      .split(' … ')
      .map((part) => part.replaceAll(' ', GAP))
      .join(FEW_WORDS);
    return new RegExp(`${ahead}${inside}(?:[’']s?)?(?![\\p{L}\\p{N}]|-\\p{L})${behind}`, 'iuy');
  });
  const plain = words!.replace(' … ', ' ');
  return {
    word,
    german,
    first: plain.split(' ')[0]!.toLowerCase(),
    length: plain.length,
    picky: words !== key,
    pattern,
  };
}

/** All forms by their first word: long ones first, and of two that are equally long the one that asks for more. */
const FORMS = new Map<string, Form[]>();
for (const word of WORDS)
  for (const [key, german] of Object.entries(word.forms)) {
    const form = read(key, german, word);
    FORMS.set(form.first, [...(FORMS.get(form.first) ?? []), form]);
  }
for (const forms of FORMS.values())
  forms.sort((a, b) => b.length - a.length || Number(b.picky) - Number(a.picky));

/** German in the tiny markup is no English: "*Hand*" must not be found. Everything else keeps its place. */
const withoutGerman = (text: string): string =>
  text.replace(/\*\*|\*[^*]+\*/g, (part) => (part === '**' ? part : '¤'.repeat(part.length)));

/** The words of the dictionary in an English text, from left to right. They never overlap. */
export function findWords(text: string): Found[] {
  const found: Found[] = [];
  const english = withoutGerman(text);
  let end = 0;
  for (const { 0: letters, index: start } of english.matchAll(/(?<![\p{L}\p{N}-])\p{L}+/gu)) {
    if (start < end) continue;
    for (const { word, german, pattern } of FORMS.get(letters.toLowerCase()) ?? []) {
      const re = pattern();
      re.lastIndex = start;
      if (!re.test(english)) continue;
      end = re.lastIndex;
      found.push({ word, german, start, end });
      break;
    }
  }
  return found;
}

const bare = (german: string): string =>
  ` ${german
    .replaceAll('\u00ad', '') // a soft hyphen
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()} `;
const ARTICLE = /^(der|die|das) /;
/** Verbs that come apart: "spielt aus" is also said in "spielt ein Ass aus". */
const APART = /^ (\S+) (ab|an|auf|aus|weiter) $/;
const isSaid = (form: string): ((text: string) => boolean) => {
  const [, verb, rest] = APART.exec(form) ?? [];
  if (!verb) return (text) => text.includes(form);
  const both = new RegExp(` ${verb} (?:\\S+ ){0,5}?${rest} `);
  return (text) => both.test(text);
};
/** Every German form with the words it stands for. */
const GERMAN: readonly { said: (text: string) => boolean; word: Word }[] = WORDS.flatMap((word) =>
  [word.de.replace(ARTICLE, ''), ...Object.values(word.forms), ...(word.also ?? [])].map((form) => ({
    said: isSaid(bare(form)),
    word,
  })),
);

/** The words whose German is said in a German text. */
export function wordsIn(german: string): Set<Word> {
  const text = bare(german);
  return new Set(GERMAN.filter(({ said }) => said(text)).map(({ word }) => word));
}
