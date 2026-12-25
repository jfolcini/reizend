/** German beside the English: where it appears, where it does not, and that it never changes a text. */
import type { ComponentChild } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import { wordsIn } from '../src/content/find-words.ts';
import type { Word } from '../src/content/words.ts';
import { Both } from '../src/ui/both.tsx';
import { GermanWords, Gloss, Glossed, LongText, Plain, Scope } from '../src/ui/gloss.tsx';
import {
  aside,
  type Books,
  type Claims,
  claim,
  claimWords,
  giveBack,
  leave,
} from '../src/ui/gloss-claims.ts';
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
      'Throw it away (abwerfen) or trump it [stechen].',
    );
  });

  it('counts a word as said when it is a part of another one', () => {
    expect(read(<Scope>{rich('♠A wins the trick. The next trick is theirs.')}</Scope>)).toBe(
      'A wins the trick [macht den Stich]. The next trick is theirs.',
    );
  });

  it('reads strings as a whole, cards and bold type included', () => {
    expect(read(<Scope>{rich('Then ♥10 trumps it.')}</Scope>)).toBe('Then 10 trumps it [sticht].');
    expect(read(<Scope>{rich('**Trumps** out')}</Scope>)).toBe('Trumps [Trümpfe] out');
    expect(read(<Scope>{rich('**Trump** it.')}</Scope>)).toBe('Trump it [stechen].');
  });

  it('reads markup line by line, across bold type and up to whatever is no text', () => {
    const line = (
      <p>
        You <b>lead</b> <i lang="de">Pik</i>, and then they <b>lead</b>.
      </p>
    );
    expect(read(<Scope>{line}</Scope>)).toBe('You lead Pik, and then they lead [ausspielen].');
    const two = (
      <>
        <p>
          One <b>jack</b> {5}
        </p>
        <p>One jack</p>
      </>
    );
    expect(read(<Scope>{two}</Scope>)).toBe('One jack 5One jack [Bube]');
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

describe('a long text', () => {
  /** For whoever has learned what a trick is, and nothing else. */
  const knows = (word: Word): boolean => word.en === 'trick';

  it('says a word that is known once in all of it, and a new one in every section', () => {
    const text = (
      <LongText knows={knows}>
        <Scope as="section">A trick and a trump.</Scope>
        <Scope as="section">Another trick, another trump.</Scope>
      </LongText>
    );
    expect(read(text)).toBe('A trick [Stich] and a trump [Trumpf].Another trick, another trump [Trumpf].');
  });

  it('does not say a new word again in what a section contains', () => {
    const text = (
      <LongText knows={knows}>
        <Scope as="section">
          <p>A trump.</p>
          <Scope>A trump, an ace.</Scope>
          <p>An ace.</p>
        </Scope>
      </LongText>
    );
    expect(read(text)).toBe('A trump [Trumpf].A trump, an ace [Ass].An ace.');
  });

  it('counts what a label says, and what the author says in the same section', () => {
    const text = (
      <LongText knows={knows}>
        <Scope as="section">
          <Both en="The next one" de="Nächster Stich" />
          <p>A trump.</p>
          <p>
            Germans say <i lang="de">Trumpf</i>.
          </p>
        </Scope>
        <Scope as="section">A trick and a trump.</Scope>
      </LongText>
    );
    expect(read(text)).toBe(
      'The next one Nächster StichA trump.Germans say Trumpf.A trick and a trump [Trumpf].',
    );
  });

  it('is no quieter outside for what is folded away inside', () => {
    const text = (
      <LongText knows={knows}>
        <Scope as="section">
          <p>A trump.</p>
          <details>
            <summary>More</summary>
            <p>
              A trump, a trick, an ace. Germans say <i lang="de">König</i>.
            </p>
          </details>
          <p>A trick, an ace and a king.</p>
        </Scope>
      </LongText>
    );
    expect(read(text)).toBe(
      'A trump [Trumpf].MoreA trump, a trick [Stich], an ace [Ass]. Germans say König.A trick [Stich], an ace [Ass] and a king [König].',
    );
  });
});

describe('claims', () => {
  const [first, second] = [{}, {}];
  const said = (claims: Claims, who: object, text: string): (string | undefined)[] =>
    claimWords(claims, who, text).flatMap((p) => p.german ?? []);
  const claimedBy = (text: string): Iterable<Word> => {
    const claims: Claims = { texts: new Map() };
    said(claims, first, text);
    return claims.texts.keys();
  };

  it('stay with a text that is drawn again', () => {
    const claims: Claims = { texts: new Map() };
    expect(said(claims, first, 'A trick')).toEqual(['Stich']);
    expect(said(claims, second, 'A trick and a trump')).toEqual(['Trumpf']);
    expect(said(claims, first, 'A trick')).toEqual(['Stich']);
    expect(said(claims, second, 'A trick and a trump')).toEqual(['Trumpf']);
  });

  it('are free again when the text says something else or goes away', () => {
    const claims: Claims = { texts: new Map() };
    said(claims, first, 'A trick');
    expect(said(claims, first, 'A trump')).toEqual(['Trumpf']);
    expect(said(claims, second, 'A trick and a trump')).toEqual(['Stich']);
    giveBack(claims, first);
    expect(said(claims, second, 'A trick and a trump')).toEqual(['Stich', 'Trumpf']);
  });

  it('go to the next one that shows the word when the first one leaves', () => {
    // A button with "Stich" makes room for a label with "Stich". The label comes before the button has gone.
    const claims: Claims = { texts: new Map() };
    const [button, label] = [{}, {}];
    claim(claims, button, wordsIn('Nächster Stich'));
    claim(claims, label, wordsIn('Der letzte Stich'));
    giveBack(claims, button);
    expect(said(claims, first, 'A trick')).toEqual([]);
    giveBack(claims, label);
    expect(said(claims, first, 'A trick')).toEqual(['Stich']);
  });

  it('stay with a text although a label below shows the word as well', () => {
    const claims: Claims = { texts: new Map() };
    said(claims, first, 'A trick');
    claim(claims, second, wordsIn('Nächster Stich'));
    expect(said(claims, first, 'A trick')).toEqual(['Stich']);
  });

  it('cut a text into pieces that add up to it', () => {
    const text = 'The dealer deals, forehand leads, and the ace of trumps wins the trick.';
    const pieces = claimWords({ texts: new Map() }, first, text);
    expect(pieces.length).toBeGreaterThan(4);
    expect(pieces.map((p) => p.text).join('')).toBe(text);
  });

  /** Two scopes with the same books: every word is known, or none is. */
  const together = (known: boolean): [Claims, Claims, Books] => {
    const books: Books = { knows: () => known, page: new Map(), section: new Map() };
    return [{ texts: new Map(), books }, { texts: new Map(), books }, books];
  };

  it.each([true, false])('of one scope hold for the others with the same books, known words: %s', (known) => {
    const [here, there] = together(known);
    expect(said(here, first, 'A trick')).toEqual(['Stich']);
    expect(said(there, second, 'A trick and a trump')).toEqual(['Trumpf']);
    // The text has gone, but its scope has said the word: another text there may show it, another scope may not.
    giveBack(here, first);
    expect(said(there, second, 'A trick and a trump')).toEqual(['Trumpf']);
    expect(said(here, second, 'A trick')).toEqual(['Stich']);
  });

  it('are free for the others once their scope has left', () => {
    const [here, there, books] = together(true);
    said(here, first, 'A trick');
    said(there, second, 'A trump');
    leave(here);
    expect([...books.page.values()]).toEqual([there]);
    expect(said(there, first, 'A trick')).toEqual(['Stich']);
  });

  it('do not mix the words that are known with the new ones', () => {
    const trick = [...claimedBy('A trick')][0]!;
    const books: Books = { knows: (w) => w === trick, page: new Map(), section: new Map() };
    said({ texts: new Map(), books }, first, 'A trick and a trump');
    expect([...books.page.keys()]).toEqual([trick]);
    expect([...books.section!.keys()].map((w) => w.en)).toEqual(['trump']);
  });

  it('in a copy that is put aside stay there', () => {
    const [here, there] = together(false);
    said(here, first, 'A trick');
    const copy = aside(here);
    expect(said(copy, second, 'A trick and a trump')).toEqual(['Trumpf']);
    expect(said(there, second, 'A trick and a trump')).toEqual(['Trumpf']);
  });

  it('without books are the same for a copy', () => {
    const alone: Claims = { texts: new Map() };
    said(alone, first, 'A trick');
    expect(said(aside(alone), second, 'A trick and a trump')).toEqual(['Trumpf']);
    expect(said(alone, second, 'A trump')).toEqual(['Trumpf']);
  });
});
