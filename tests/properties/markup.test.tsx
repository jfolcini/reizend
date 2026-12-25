/** The tiny markup of texts in data files (src/ui/rich.tsx). */
import * as fc from 'fast-check';
import type { JSX } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { describe, expect } from 'vitest';
import { type Card, cardText, SUIT_SYMBOL, type Suit } from '../../src/engine/index.ts';
import { CardRef, Ranks, SuitIcon } from '../../src/ui/cards.tsx';
import { Gloss, Scope } from '../../src/ui/gloss.tsx';
import { rich, T } from '../../src/ui/rich.tsx';
import { card } from './arbitraries.ts';
import { forAll } from './property.ts';

type Piece = string | JSX.Element;
interface Props {
  children?: string | Piece[];
  c?: Card;
  suit?: Suit;
  within?: string;
  at?: number;
}

/** Writes down again what `rich` has made of a text. */
function written(pieces: readonly Piece[]): string {
  return pieces
    .map((x) => {
      if (typeof x === 'string') return x;
      const { children = '', c, suit } = x.props as Props;
      const inside = typeof children === 'string' ? children : written(children);
      switch (x.type) {
        case 'strong':
          return `**${inside}**`;
        case 'i':
          return `*${inside}*`;
        case SuitIcon:
          return SUIT_SYMBOL[suit!];
        case CardRef:
          return cardText(c!);
        case Ranks:
        case Gloss:
          return inside;
        default:
          throw new Error(`What is a ${String(x.type)}?`);
      }
    })
    .join('');
}

/** Texts made of what the markup is made of, in any order, and texts made of anything. */
const texts = fc.oneof(
  fc
    .array(
      fc.oneof(
        fc.constantFrom(
          '*',
          '**',
          ' ',
          '♣',
          '♥',
          '♣J',
          '♥10',
          '♠T',
          'A 10 K',
          'A K Q J',
          '10',
          'Stich',
          'the trick',
          '.',
        ),
        fc.string({ maxLength: 3 }),
      ),
      { maxLength: 12 },
    )
    .map((parts) => parts.join('')),
  fc.string(),
);

describe('a text in the tiny markup', () => {
  forAll(
    'loses nothing: from what is shown it can be written down again',
    [texts],
    (text) => {
      // "T" is another way to write the ten.
      const ten = (x: string): string => x.replace(/([♦♥♠♣])T/g, '$110');
      expect(ten(written(rich(text)))).toBe(ten(text));
    },
    { runs: 500, examples: [['*'], ['**'], ['*open'], ['**open'], ['♣* 3 = 36'], ['a ** b * c']] },
  );

  forAll('knows where each of its plain pieces stands in the whole', [texts], (text) => {
    const check = (pieces: readonly Piece[]): void => {
      for (const x of pieces) {
        if (typeof x === 'string') continue;
        const { children, within, at } = x.props as Props;
        if (x.type === Gloss) expect(within?.slice(at, at! + children!.length)).toBe(children);
        if (x.type === 'strong') check(children as Piece[]);
      }
    };
    check(rich(text));
  });

  /** Well-formed markup together with what it should become. */
  const pair = fc.letrec<{ piece: [string, string]; bold: [string, string] }>((tie) => ({
    piece: fc.oneof(
      fc.constantFrom('lead', 'the', 'last', 'ruff').map((w): [string, string] => [w, w]),
      fc.constantFrom('Stich', 'Vorhand').map((w): [string, string] => [`*${w}*`, `<i lang="de">${w}</i>`]),
      card().map((c): [string, string] => [cardText(c), renderToString(<CardRef c={c} />)]),
      fc
        .constantFrom<Suit>(0, 1, 2, 3)
        .map((s): [string, string] => [SUIT_SYMBOL[s]!, renderToString(<SuitIcon suit={s} />)]),
      tie('bold'),
    ),
    bold: fc
      .constantFrom('61', 'three more')
      .map((w): [string, string] => [`**${w}**`, `<strong>${w}</strong>`]),
  })).piece;
  forAll('becomes the page that its author had in mind', [fc.array(pair, { maxLength: 8 })], (pairs) => {
    const [text, html] = [pairs.map((p) => p[0]).join(' '), pairs.map((p) => p[1]).join(' ')];
    expect(renderToString(<T>{text}</T>)).toBe(html);
  });

  forAll('can be drawn anywhere, with and without German words beside it', [texts], (text) => {
    expect(renderToString(<Scope as="p">{rich(text)}</Scope>)).toMatch(/^<p data-scope[^>]*>/);
  });
});
