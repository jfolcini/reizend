/** The short section about Kontra and Re in level 5 says the same as level 8, with the same measured numbers. */
import { renderToString } from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import { HEARTS, isTrump, parseCards } from '../src/engine/index.ts';
import { FIVE, KontraWord, WORD_LINE, WORD_QUESTION } from '../src/lessons/kontra-word.tsx';
import { BY_TRUMPS, EVEN } from '../src/ui/widgets/KontraOdds.tsx';
import { rightAnswer } from '../src/ui/widgets/SayIt.tsx';

const text = renderToString(<KontraWord />)
  .replace(/<span class="gl" lang="de">[^<]*<\/span>/g, '')
  .replace(/<[^>]+>/g, ' ')
  .replace(/\s+/g, ' ');
const won = (label: string): number => BY_TRUMPS.find((r) => r.label === label)!.won;

describe('Kontra in level 5', () => {
  it('prints the measured table', () => {
    expect(text).not.toMatch(/NaN|undefined/);
    expect(text).toContain(`two or three ${won('2')} `);
    expect(text).toContain(`four ${won('4')} `);
    expect(text).toContain(`five or more ${won('5 or more')} `);
    // One row for two and three trumps, because they are the same within the error.
    expect(Math.abs(won('2') - won('3'))).toBeLessThanOrEqual(1);
  });
  it('draws the line at four trumps', () => {
    expect(WORD_LINE).toContain('**four trumps** or more');
    expect(won('4')).toBeLessThan(EVEN);
    expect(won('3')).toBeGreaterThan(EVEN);
  });
  it('shows a hand with five trumps that is worth a Kontra', () => {
    expect(parseCards(FIVE.cards).filter((c) => isTrump(c, HEARTS))).toHaveLength(5);
    expect(rightAnswer(FIVE)).toBe('say');
    expect(text).toContain(`The declarer wins ${FIVE.won} of 100`);
  });
  it('asks a question whose answer quotes the table', () => {
    expect(WORD_QUESTION.answer).toBe(1);
    expect(WORD_QUESTION.why).toContain(`the declarer wins ${won('2')} of 100`);
  });
});
