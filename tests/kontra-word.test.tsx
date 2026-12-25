/** The short section about Kontra and Re in level 5 says the same as level 8, with the same measured numbers. */
import { renderToString } from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import { KontraWord, WORD_LINE, WORD_QUESTION, won } from '../src/lessons/kontra-word.tsx';
import Ramsch from '../src/lessons/ramsch.tsx';
import { EVEN, holding } from '../src/ui/widgets/KontraOdds.tsx';
import { rightAnswer } from '../src/ui/widgets/SayIt.tsx';

const text = renderToString(<KontraWord />)
  .replace(/<span class="gl" lang="de">[^<]*<\/span>/g, '')
  .replace(/<[^>]+>/g, ' ')
  .replace(/\s+/g, ' ');

describe('Kontra in level 5', () => {
  it('quotes the measured numbers', () => {
    expect(text).not.toMatch(/NaN|undefined/);
    expect(text).toContain(`the declarer wins ${won('2')} of 100`);
    expect(text).toContain(`With four it is ${won('4')} , with five or more ${won('5 or more')} `);
    expect(text).toContain(`even at ${Math.round(EVEN)}`);
    // One number for two and three trumps, because they are the same within the error.
    expect(Math.abs(won('2') - won('3'))).toBeLessThanOrEqual(1);
  });
  it('gives the same advice as level 8: five trumps, or four and an empty suit', () => {
    const answer = (chance: number) => rightAnswer({ word: 'Kontra', won: chance });
    expect(answer(won('5 or more'))).toBe('say');
    expect(answer(won('4'))).toBe('close');
    expect(answer(holding('4 trumps and an empty side suit'))).toBe('say');
    expect(answer(won('3'))).toBe('quiet');
    // The same line on both beer mats. German words may stand between the English ones.
    const mats = [
      WORD_LINE,
      renderToString(<Ramsch />).replace(/<span class="gl" lang="de">[^<]*<\/span>/g, ''),
    ];
    for (const mat of mats)
      expect(mat.replace(/<[^>]+>|\*/g, '')).toMatch(/with five trumps, or with four and an empty suit/);
  });
  it('asks a question whose answer quotes the table', () => {
    expect(WORD_QUESTION.options[WORD_QUESTION.answer]).toBe('No');
    expect(WORD_QUESTION.why).toContain(`the declarer wins ${won('2')} of 100`);
  });
});
