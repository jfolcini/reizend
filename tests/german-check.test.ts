/** The check behind german-*.test.tsx has to find what it is there for. */
import { describe, expect, it } from 'vitest';
import { gaps } from './helpers/german-visible.ts';

const de = (text: string): string => `<span lang="de">${text}</span>`;

describe('the check for German', () => {
  it('names the word, its sentence and the place', () => {
    expect(gaps('<section data-scope="" id="s"><p class="a">Take the first trick.</p></section>')).toEqual([
      'trick (der Stich) in “Take the first [trick].”, p.a of section#s',
    ]);
  });

  it('is content with the German anywhere in the same scope, in any form', () => {
    expect(gaps(`<div data-scope=""><p>Two tricks.</p><p>${de('Stich')}</p></div>`)).toEqual([]);
    expect(gaps(`<div data-scope=""><p>He leads it.</p>${de('Er spielt ein Ass aus.')}</div>`)).toEqual([]);
  });

  it('is not content with the German of another scope', () => {
    const page = `<div data-scope=""><p>A trick.</p></div><div data-scope="">${de('Stich')}</div>`;
    expect(gaps(page)).toHaveLength(1);
  });

  it('reads a sentence as a whole, bold words and cards included', () => {
    const cards = '<svg aria-label="spades"></svg>10 trumps <b>it</b>.';
    expect(gaps(`<p data-scope="">Then ${cards}</p>`)).toEqual([
      'to trump (stechen) in “Then ♠10 [trumps] it.”, p of p',
    ]);
  });

  it('keeps the items of a list apart', () => {
    // Read as one sentence, "two leads" would be two cards; here the second item is about what somebody does.
    const items = ['The first two', 'Leads'].map((x) => `<a href="#x"><span>${x}</span></a>`).join('');
    expect(gaps(`<nav>${items}</nav>`)).toEqual(['to lead (ausspielen) in “[Leads]”, nav of #root']);
  });

  it('leaves alone what is not for reading, and what has no German on purpose', () => {
    expect(gaps('<p data-plain="">A trick.</p><p aria-hidden="true">A trick.</p>')).toEqual([]);
  });

  it('wants the German of a label inside the label', () => {
    const scope = (label: string): string => `<div data-scope=""><p>${de('Stich')}</p>${label}</div>`;
    expect(gaps(scope('<button type="button">Next trick</button>'))).toEqual([
      'label “Next trick” lacks der Stich, button',
    ]);
    expect(gaps(scope(`<button type="button">Next trick ${de('Nächster Stich')}</button>`))).toEqual([]);
    expect(gaps(scope('<p class="cap">The trick</p>'))).toHaveLength(1);
    expect(gaps(scope('<p class="cap">What the last trick was about</p>'))).toEqual([]);
  });

  it('wants a second language on every button, except where both share the word', () => {
    expect(gaps('<button type="button">This one</button>')).toEqual([
      'button “This one” is English only, button',
    ]);
    expect(gaps('<a class="btn" href="#x">Go on</a>')).toHaveLength(1);
    expect(gaps('<button type="button">Grand</button><button type="button">18</button>')).toEqual([]);
    expect(gaps('<button type="button" class="opt">This one</button>')).toEqual([]);
  });
});
