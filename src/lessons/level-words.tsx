/** The words that a level adds: English, German with its article, and how it sounds. */

import type { LevelId } from '../content/levels.ts';
import { WORD_GROUPS, type Word } from '../content/words.ts';
import { Both } from '../ui/both.tsx';
import { SpeakButton } from '../ui/speak.tsx';

export const wordsOf = (
  level: LevelId,
  words: readonly Word[] = WORD_GROUPS.flatMap((g) => g.words),
): Word[] => words.filter((w) => w.level === level);

/** So many words are easier to find in groups that open one by one. */
const MANY = 20;

const WordTable = ({ words }: { words: readonly Word[] }) => (
  <table class="facts words" data-plain="">
    <tbody>
      {words.map((w) => (
        <tr key={w.en}>
          <td lang="de">{w.de}</td>
          <td>
            {w.en}
            <small>{w.sound}</small>
          </td>
          <td>
            <SpeakButton text={w.de} label={`Hear ${w.de}`} />
          </td>
        </tr>
      ))}
    </tbody>
  </table>
);

export function LevelWords({ id }: { id: LevelId }) {
  const words = wordsOf(id);
  if (words.length <= MANY) return <WordTable words={words} />;
  return (
    <>
      {WORD_GROUPS.map(({ en, de, words: group }) => {
        const mine = wordsOf(id, group);
        return (
          mine.length > 0 && (
            <details key={en} class="fold">
              <summary>
                <Both en={en} de={de} side />
              </summary>
              <WordTable words={mine} />
            </details>
          )
        );
      })}
    </>
  );
}
