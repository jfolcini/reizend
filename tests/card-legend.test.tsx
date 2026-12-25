/** Cards for ears and for beginners: the spoken name in both languages, and the legend below puzzles and games. */
import type { ComponentChild } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import { cardName, cardNameDe, DECK, parseCard } from '../src/engine/index.ts';
import { CardLegend } from '../src/ui/CardLegend.tsx';
import { GermanLetters, PlayingCard } from '../src/ui/cards.tsx';
import { GermanWords } from '../src/ui/gloss.tsx';
import { Tag } from '../src/ui/widgets/TrickSheet.tsx';

const withoutGerman = (node: ComponentChild) => (
  <GermanWords.Provider value={false}>{node}</GermanWords.Provider>
);
const spoken = (html: string): string | undefined => /aria-label="([^"]+)"/.exec(html)?.[1];

describe('a card', () => {
  it('is read out in both languages, as a picture, a button or a tag', () => {
    for (const c of DECK) {
      const name = `${cardName(c)}, ${cardNameDe(c)}`;
      expect(spoken(renderToString(<PlayingCard c={c} />))).toBe(name);
      expect(spoken(renderToString(<PlayingCard c={c} onClick={() => {}} />))).toBe(name);
      expect(spoken(renderToString(<Tag c={c} />))).toBe(name);
    }
  });

  it('is read out in English only when the German words are hidden', () => {
    expect(spoken(renderToString(withoutGerman(<PlayingCard c={parseCard('H10')} />)))).toBe('ten of hearts');
  });

  it('has the letters of a German deck on its tag, too', () => {
    const tag = (german: boolean): string =>
      renderToString(
        <GermanLetters.Provider value={german}>
          <Tag c={parseCard('SQ')} />
        </GermanLetters.Provider>,
      );
    expect(tag(false)).toContain('>Q<');
    expect(tag(true)).toContain('>D<');
  });
});

describe('the legend', () => {
  const text = (node: ComponentChild): string =>
    renderToString(<div>{node}</div>)
      .replace(/<svg[^>]*aria-label="(\w+)".*?<\/svg>/gs, '$1')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  it('names the letters that are printed on the cards, and the suits', () => {
    const suits = 'clubs Kreuz spades Pik hearts Herz diamonds Karo';
    expect(text(<CardLegend />)).toBe(`J Bube A Ass 10 Zehn K König Q Dame ${suits}`);
    const german = (
      <GermanLetters.Provider value={true}>
        <CardLegend />
      </GermanLetters.Provider>
    );
    expect(text(german)).toBe(`B Bube A Ass 10 Zehn K König D Dame ${suits}`);
  });

  it('goes with the German words', () => {
    expect(text(withoutGerman(<CardLegend />))).toBe('');
  });
});
