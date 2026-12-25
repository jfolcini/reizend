/** German beside the English: where it appears, where it does not, and that it never changes a text. */
import type { ComponentChild } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import { inTrainer, PAGES } from '../src/app/lesson.tsx';
import { LEVELS } from '../src/content/levels.ts';
import { Where } from '../src/lessons/place.ts';
import { GermanWords, Gloss, Glossed, Plain, Scope } from '../src/ui/gloss.tsx';
import { type Claims, claimWords, giveBack } from '../src/ui/gloss-claims.ts';
import { rich } from '../src/ui/rich.tsx';

/** Text with the German in square brackets: "trick [Stich]". */
const read = (node: ComponentChild): string =>
  renderToString(<div>{node}</div>)
    .replace(/<span class="gl" lang="de">\u00a0([^<]*)<\/span>/g, ' [$1]')
    .replace(/<[^>]+>/g, '')
    .replaceAll('\u00a0', ' ');

/** Two components with a text: one that asks for its German, and one that does not. */
const Note = () => (
  <Glossed>
    <p>A trick.</p>
  </Glossed>
);
const Bare = () => <p>A trump.</p>;

describe('a scope', () => {
  it('says each word once, where it comes up first', () => {
    const page = (
      <Scope>
        <p>The first trick is yours.</p>
        <p>
          Two <b>tricks</b> and a trump.
        </p>
        <p>Trumps win tricks.</p>
      </Scope>
    );
    expect(read(page)).toBe(
      'The first trick [Stich] is yours.Two tricks and a trump [Trumpf].Trumps win tricks.',
    );
  });

  it('starts afresh for every element that is one', () => {
    const page = (
      <Scope>
        <p>A trick.</p>
        <Scope as="section">A trick.</Scope>
      </Scope>
    );
    expect(read(page)).toBe('A trick [Stich].A trick [Stich].');
  });

  it('leaves names, buttons, links and pictures alone', () => {
    const page = (
      <Scope>
        <h2>Tricks</h2>
        <button type="button">Next trick</button>
        <a href="#tricks">Tricks</a>
        <svg>
          <title>trick</title>
        </svg>
        <p>A trick.</p>
      </Scope>
    );
    expect(read(page)).toBe('TricksNext trickTrickstrickA trick [Stich].');
  });

  it('is silent about what the author says in German, before or after', () => {
    expect(
      read(
        <Scope>
          <p>A trick is a trick.</p>
          <p>
            Germans call it <i lang="de">Stich</i>.
          </p>
        </Scope>,
      ),
    ).toBe('A trick is a trick.Germans call it Stich.');
    expect(read(<Scope>{rich('Throw it away (*abwerfen*) or trump it.')}</Scope>)).toBe(
      'Throw it away (abwerfen) or trump [stechen] it.',
    );
  });

  it('counts a word as said when it is a part of another one', () => {
    expect(read(<Scope>{rich('♠A wins the trick. The next trick is theirs.')}</Scope>)).toBe(
      'A wins the trick [macht den Stich]. The next trick is theirs.',
    );
  });

  it('reads strings as a whole, cards and bold type included', () => {
    expect(read(<Scope>{rich('Then ♥10 trumps ♦10.')}</Scope>)).toBe('Then 10 trumps [sticht] 10.');
    expect(read(<Scope>{rich('**Trumps** out')}</Scope>)).toBe('Trumps [Trümpfe] out');
  });

  it('reaches into components that say so, and stays out of <Plain>', () => {
    expect(
      read(
        <Scope>
          <Plain>A trick.</Plain>
          <Note />
          <Bare />
        </Scope>,
      ),
    ).toBe('A trick.A trick [Stich].A trump.');
  });

  it('adds nothing when it is switched off, and nothing outside of all scopes', () => {
    const page = <Scope>{rich('A trick')}</Scope>;
    expect(read(<GermanWords.Provider value={false}>{page}</GermanWords.Provider>)).toBe('A trick');
    expect(read(rich('A trick'))).toBe('A trick');
    expect(read(<Gloss>A trick</Gloss>)).toBe('A trick');
  });
});

describe('claims', () => {
  const [first, second] = [{}, {}];
  const said = (claims: Claims, who: object, text: string): (string | undefined)[] =>
    claimWords(claims, who, text).flatMap((p) => p.german ?? []);

  it('stay with a text that is drawn again', () => {
    const claims: Claims = new Map();
    expect(said(claims, first, 'A trick')).toEqual(['Stich']);
    expect(said(claims, second, 'A trick and a trump')).toEqual(['Trumpf']);
    expect(said(claims, first, 'A trick')).toEqual(['Stich']);
    expect(said(claims, second, 'A trick and a trump')).toEqual(['Trumpf']);
  });

  it('are free again when the text says something else or goes away', () => {
    const claims: Claims = new Map();
    said(claims, first, 'A trick');
    expect(said(claims, first, 'A trump')).toEqual(['Trumpf']);
    expect(said(claims, second, 'A trick and a trump')).toEqual(['Stich']);
    giveBack(claims, first);
    expect(said(claims, second, 'A trick and a trump')).toEqual(['Stich', 'Trumpf']);
  });

  it('cut a text into pieces that add up to it', () => {
    const text = 'The dealer deals, forehand leads, and the ace of trumps wins the trick.';
    const pieces = claimWords(new Map(), first, text);
    expect(pieces.length).toBeGreaterThan(4);
    expect(pieces.map((p) => p.text).join('')).toBe(text);
  });
});

describe('every lesson', () => {
  it.each(LEVELS.map((l) => l.id))('%s reads the same without the German', async (id) => {
    const { default: Page } = await PAGES[id]();
    const place = inTrainer(id, () => {});
    const page = (shown: boolean): string =>
      renderToString(
        <Where.Provider value={place}>
          <GermanWords.Provider value={shown}>
            <Page />
          </GermanWords.Provider>
        </Where.Provider>,
      ).replace(/ aria-pressed="[a-z]+"/g, ''); // the switch at the foot of the page
    const html = page(true);
    expect(html.replace(/<span class="gl" lang="de">\u00a0[^<]*<\/span>/g, '')).toBe(page(false));
    expect(html.match(/class="gl"/g)?.length ?? 0).toBeGreaterThan(id === 'ramsch' ? 0 : 40);
  });
});
