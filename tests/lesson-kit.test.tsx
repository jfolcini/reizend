/** The parts that every lesson is made of: the choices at its foot, the quiz, the words of the level, the label over a section. */
import { renderToString as html } from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/content/levels.ts';
import { WORD_GROUPS, WORDS } from '../src/content/words.ts';
import {
  afterwards,
  Lesson,
  LettersSwitch,
  Mat,
  Section,
  SetGermanWords,
  SetLetters,
  WordsSwitch,
} from '../src/lessons/kit.tsx';
import { LevelWords, wordsOf } from '../src/lessons/level-words.tsx';
import { GermanLetters } from '../src/ui/cards.tsx';
import { GermanWords } from '../src/ui/gloss.tsx';

/** The text of the button that is pressed. */
const pressed = (page: string): string[] =>
  [...page.matchAll(/aria-pressed="true">(.*?)<\/button>/g)].map((m) => m[1]!.replace(/<[^>]+>/g, ''));

describe('a switch at the foot of a lesson', () => {
  it('shows what is chosen now', () => {
    const letters = (german: boolean): string =>
      html(
        <SetLetters.Provider value={() => {}}>
          <GermanLetters.Provider value={german}>
            <LettersSwitch />
          </GermanLetters.Provider>
        </SetLetters.Provider>,
      );
    expect(pressed(letters(false))).toEqual(['J Q K A']);
    expect(pressed(letters(true))).toEqual(['B D K A']);

    const words = (shown: boolean): string =>
      html(
        <SetGermanWords.Provider value={() => {}}>
          <GermanWords.Provider value={shown}>
            <WordsSwitch />
          </GermanWords.Provider>
        </SetGermanWords.Provider>,
      );
    expect(pressed(words(true))).toEqual(['Shown Sichtbar']);
    expect(pressed(words(false))).toEqual(['Hidden Ausgeblendet']);
  });

  it('is not there where nobody would keep the choice', () => {
    expect(html(<LettersSwitch />)).toBe('');
    expect(html(<WordsSwitch />)).toBe('');
  });

  it('has its name beside it at the top, in both languages, and only for screen readers at the foot', () => {
    const at = (onTop: boolean): string =>
      html(
        <SetGermanWords.Provider value={() => {}}>
          <WordsSwitch onTop={onTop} />
        </SetGermanWords.Provider>,
      );
    expect(at(true)).toMatch(/<legend.*German words in the text.*Deutsche Wörter im Text.*<\/legend>/);
    expect(at(true)).not.toContain('aria-label');
    expect(at(false)).toContain('aria-label="German words in the text"');
    expect(at(false)).not.toContain('<legend');
  });
});

describe('what the quiz says at the end of a round', () => {
  it('depends on how it went', () => {
    expect(afterwards(8, 8, false, false)).toBe('Nothing to add. Go and play.');
    expect(afterwards(6, 8, false, false)).toContain('Good enough to sit down');
    expect(afterwards(5, 8, false, false)).toContain('Read the beer mat once more');
  });

  it('sends the reader of an exercise in the middle of a page on, not to the table', () => {
    for (const right of [0, 1, 2, 3, 4]) expect(afterwards(right, 4, false, true)).toMatch(/[Rr]ead/);
    expect(afterwards(4, 4, false, true)).toBe('All right. Read on.');
  });

  it('does not praise twice for the questions that were missed before', () => {
    expect(afterwards(2, 2, true, false)).toBe('Now you have all of them.');
    expect(afterwards(2, 2, true, true)).toBe('Now you have all of them.');
  });
});

describe('the words of a level', () => {
  it('are all words of the dictionary, each in one level', () => {
    const lists = LEVELS.map((l) => wordsOf(l.id));
    expect(lists.flat()).toHaveLength(WORDS.length);
    expect(new Set(lists.flat())).toEqual(new Set(WORDS));
  });

  it('stand in a table with their article and how they sound', () => {
    const [word] = wordsOf('kreuz');
    const page = html(<LevelWords id="kreuz" />);
    expect(page).toContain(`<td lang="de">${word!.de}</td>`);
    expect(page).toContain(`<small>${word!.sound}</small>`);
    expect(page.match(/<tr>/g)).toHaveLength(wordsOf('kreuz').length);
    expect(page).not.toContain('<details');
  });

  it('are folded into groups when there are many, and none gets lost', () => {
    const page = html(<LevelWords id="karo" />);
    expect(page.match(/<tr>/g)).toHaveLength(wordsOf('karo').length);
    const groups = WORD_GROUPS.filter(({ words }) => wordsOf('karo', words).length > 0);
    expect(page.match(/<details/g)).toHaveLength(groups.length);
    for (const { de } of groups) expect(page).toContain(de);
  });
});

describe('the frame of a lesson', () => {
  const page = html(
    <Lesson
      id="herz"
      lead="Two words."
      hero={null}
      toc={[
        ['one', 'First part', 'Erster Teil'],
        ['mat', 'Beer mat', 'Bierdeckel'],
      ]}
    >
      <Section id="one" title="A trick is three cards">
        <p>A trick.</p>
      </Section>
      <Section id="hidden" title="Not in the contents">
        <p>Another trick.</p>
      </Section>
      <Mat title="Zum Mitnehmen" lines={['One line']} />
    </Lesson>,
  );

  it('puts both words of the contents over the title of a section', () => {
    expect(page).toMatch(/class="topic">.*?First part.*?Erster Teil.*?<h2>A trick is three cards<\/h2>/s);
    expect(page).toMatch(/id="hidden"[^>]*>(?:(?!class="topic").)*<h2>Not in the contents/s);
  });

  it('adds the words of the level to the contents, right before the beer mat', () => {
    const anchors = [...page.matchAll(/<a href="#(\w+)"><span class="duo"/g)].map((m) => m[1]);
    expect(anchors).toEqual(['one', 'words', 'mat']);
    expect(page).toMatch(/id="words".*?How you say it at the table.*?id="mat"/s);
  });
});
