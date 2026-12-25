/** Labels in two languages: what they show, and that the text around them does not repeat it. */
import type { ComponentChild } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import { findWords } from '../src/content/find-words.ts';
import {
  cardName,
  cardNameDe,
  DECK,
  GRAND,
  NULL,
  parseCard,
  RAMSCH,
  type Seat,
} from '../src/engine/index.ts';
import { Both, Count, Label, Nth, SuitName, TrumpIs } from '../src/ui/both.tsx';
import { Scope } from '../src/ui/gloss.tsx';
import { Player, roleOf } from '../src/ui/TrickTable.tsx';

/** What eyes see, the German in square brackets: "Next [Weiter]". */
const read = (node: ComponentChild): string =>
  renderToString(<div>{node}</div>)
    .replace(/<span class="(?:gl|duo-de)" lang="de">([^<]*)<\/span>/g, '[$1]')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[\s\u00a0]+/g, ' ')
    .replace(/\[ /g, ' [')
    .trim();

describe('a label', () => {
  it('stands there in both languages', () => {
    expect(read(<Both en="The last card" de="Die letzte Karte" />)).toBe('The last card [Die letzte Karte]');
    expect(read(<Label en="Next trick" />)).toBe('Next trick [Nächster Stich]');
  });

  it('says a word once if both languages have it', () => {
    expect(read(<Both en="Grand" de="Grand" />)).toBe('Grand');
    expect(read(<Label en="partner" />)).toBe('partner');
  });

  it('says it once as well if only "and", "of" or "to" stands between names and numbers', () => {
    expect(read(<Both en="Kontra and Re" de="Kontra und Re" />)).toBe('Kontra and Re');
    expect(read(<Both en="Kontra and Re" de="Kontra and Re" />)).toBe('Kontra and Re');
    expect(read(<Both en="3 of 7" de="3 von 7" />)).toBe('3 of 7');
    expect(read(<Both en="41 to 45" de="41 bis 45" />)).toBe('41 to 45');
    expect(read(<Both en="6. Grand and Null" de="Grand und Null" />)).toBe('6. Grand and Null');
    expect(read(<Both en="Level 6 of 8: Grand and Null" de="Grand und Null" />)).toBe(
      'Level 6 of 8: Grand and Null',
    );
    expect(read(<Both en="Partner and Null" de="Partner oder Null" />)).toBe(
      'Partner and Null [Partner oder Null]',
    );
    expect(read(<Both en="Band and Ton" de="Bund und Ton" />)).toBe('Band and Ton [Bund und Ton]');
  });

  it('puts the German below, or beside it where there is no height', () => {
    expect(renderToString(<Label en="Back" />)).toContain('class="duo"');
    expect(renderToString(<Label en="Back" side />)).toContain('class="duo is-side"');
  });

  it('counts, and names what it counts', () => {
    expect(read(<Count of="You two" n={23} />)).toBe('You two [Ihr beide] 23');
    expect(read(<Nth what="Hand" n={2} of={5} />)).toBe('Hand 2 of 5 [Blatt]');
  });

  it('knows the suits, and says what is trump the way it is said at the table', () => {
    expect(read(<SuitName suit={3} />)).toContain('clubs [Kreuz]');
    expect(read(<TrumpIs game={1} />)).toContain('hearts are trumps [Herz ist Trumpf]');
    for (const game of [GRAND, RAMSCH] as const)
      expect(read(<TrumpIs game={game} />)).toBe('only the jacks are trumps [nur die Buben sind Trumpf]');
    expect(read(<TrumpIs game={NULL} />)).toBe('no trumps [kein Trumpf]');
  });
});

describe('beside a label', () => {
  it('the text does not repeat its German', () => {
    const page = (
      <Scope>
        <Label en="Next trick" />
        <p>The trick is yours, and so is the lead.</p>
      </Scope>
    );
    expect(read(page)).toBe('Next trick [Nächster Stich] The trick is yours, and so is the lead [Ausspiel].');
  });

  it('the text says it if the label says something else', () => {
    const page = (
      <Scope>
        <Label en="Back" />
        <p>The trick is yours.</p>
      </Scope>
    );
    expect(read(page)).toBe('Back [Zurück] The trick [Stich] is yours.');
  });
});

describe('a player at the table', () => {
  it('is what they are for you', () => {
    const roles = (declarer: Seat | null) => ([0, 1, 2] as const).map((seat) => roleOf(seat, declarer));
    expect(roles(null)).toEqual([false, false, false]);
    expect(roles(0)).toEqual(['declarer', false, false]);
    expect(roles(1)).toEqual([false, 'declarer', 'partner']);
    expect(roles(2)).toEqual([false, 'partner', 'declarer']);
  });

  it('has a name and a role in both languages', () => {
    const text = read(
      <Player seat={1} tags={[roleOf(1, 1), false, <Both key="b" en="bids" de="reizt" />]} />,
    );
    expect(text.replace('\u00ad', '')).toBe('Left [Links] declarer [Alleinspieler] bids [reizt]');
  });
});

describe('the name of a card', () => {
  it('is one German word, suit first', () => {
    const names = ['CJ', 'H10', 'D7', 'SA'].map((c) => cardNameDe(parseCard(c)));
    expect(names).toEqual(['Kreuz-Bube', 'Herz-Zehn', 'Karo-Sieben', 'Pik-Ass']);
  });

  it('is the one that the dictionary finds in a text, for all 32 cards', () => {
    for (const c of DECK) expect(findWords(cardName(c)).map((f) => f.german)).toEqual([cardNameDe(c)]);
  });
});
