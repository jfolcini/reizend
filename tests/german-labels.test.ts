/** Labels are written in both languages where they stand. Wherever the same English comes up again, it has the same German. */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { COUNTED, LABELS } from '../src/content/labels.ts';

const SRC = path.resolve(import.meta.dirname, '../src');

interface Label {
  en: string;
  de: string;
  /** File it stands in. */
  at: string;
}

const TEXT = `(?:"(?<X>[^"]*)"|'(?<Y>[^']*)')`;
const text = (name: string): string => TEXT.replace('<X>', `<${name}1>`).replace('<Y>', `<${name}2>`);
/** The ways to write a label: <Both>, and the objects that end up in one. */
const WRITTEN = [
  `\\ben=${text('en')}\\s+de=${text('de')}`,
  `\\ben: ${text('en')},\\s*de: ${text('de')}`,
  `\\btitle: ${text('en')},\\s*(?:titleDe|de): ${text('de')}`,
].map((form) => new RegExp(form, 'g'));
/** An entry in the contents of a lesson. */
const ENTRY = new RegExp(`\\['\\w+', ${text('en')}, ${text('de')}\\]`, 'g');

function labelsIn(code: string, at: string): Label[] {
  const contents = /toc=\{\[(.*?)\n\s+\]\}/s.exec(code)?.[1] ?? '';
  const found = [...WRITTEN.flatMap((form) => [...code.matchAll(form)]), ...contents.matchAll(ENTRY)];
  return found.map(({ groups: g = {} }) => ({
    en: g['en1'] ?? g['en2'] ?? '',
    de: g['de1'] ?? g['de2'] ?? '',
    at,
  }));
}

const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f));
const ALL: readonly Label[] = [
  ...files.flatMap((f) => labelsIn(readFileSync(path.join(SRC, f), 'utf8'), f)),
  ...Object.entries({ ...LABELS, ...COUNTED }).map(([en, de]) => ({
    en,
    de,
    at: path.join('content', 'labels.ts'),
  })),
];

/** One English word, two things. */
const TWO_THINGS: Readonly<Record<string, string>> = {
  bid: 'what one says (Achtzehn), does (Reizen) and has done (gereizt), and the number itself (Reizwert)',
  'go on': 'a button (Weiter), and playing the same suit once more (Weiterspielen)',
  hand: 'ten cards (Blatt), and the game without the skat (Hand)',
  lead: 'a card (Ausspiel), and what you do with it (spielst aus)',
  none: 'no card (keine), and no jack (keinen)',
  'open cards': 'cards that everybody sees (offene Karten), and the announcement (ouvert)',
  'put them away': 'two cards into the skat (drücken), and a deal one is tired of (weglegen)',
  read: 'what there is to do (Lesen), and what has been done (gelesen)',
  right: 'a player (Rechts), and a verdict (Richtig)',
  trumps: 'cards (Trümpfe), and what one of them does (sticht)',
  'try again': 'a button (Neuer Versuch), and the mark on a puzzle (noch einmal)',
  'you lead': 'a sentence (du spielst aus), and one word where there is no room for it (ausspielen)',
};

/** Capitals, articles, soft hyphens and the punctuation at the end make no difference. */
const plain = (label: string): string =>
  label
    .toLowerCase()
    .replaceAll('\u00ad', '')
    .replace(/^(der|die|das|ein|eine|einen|du hast) /, '')
    .replace(/[.:!?]+$/, '');

describe('labels in both languages', () => {
  it('are found in every corner of the sources', () => {
    expect(ALL.length).toBeGreaterThan(600);
    const places = new Set(ALL.map(({ at }) => at.split(path.sep)[0]));
    expect(places).toEqual(new Set(['app', 'content', 'lessons', 'ui']));
  });

  it('are never empty, and never without German', () => {
    for (const { en, de, at } of ALL) expect(en && de, `“${en}” / “${de}” in ${at}`).toBeTruthy();
  });

  it('call the same thing the same everywhere', () => {
    const byEnglish = new Map<string, Label[]>();
    for (const label of ALL)
      byEnglish.set(plain(label.en), [...(byEnglish.get(plain(label.en)) ?? []), label]);
    const different = [...byEnglish].filter(
      ([en, labels]) => !(en in TWO_THINGS) && new Set(labels.map(({ de }) => plain(de))).size > 1,
    );
    expect(different.map(([en, l]) => `${en}: ${l.map(({ de, at }) => `${de} (${at})`).join(', ')}`)).toEqual(
      [],
    );
  });
});
