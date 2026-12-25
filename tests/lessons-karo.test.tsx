/** Level 1, and the parts that all lessons share: letters on the cards, reasons for a trick, questions inside a game. */
import renderToString from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import { FIRST_GAME } from '../src/content/games/first-game.ts';
import { GAMES } from '../src/content/games/index.ts';
import { replay } from '../src/content/walkthrough.ts';
import { GRAND, HEARTS, NULL, parseCard, parseCards, SPADES, sumPoints } from '../src/engine/index.ts';
import Karo, { page, QUESTIONS } from '../src/lessons/karo.tsx';
import { GermanLetters } from '../src/ui/cards.tsx';
import { yourCard } from '../src/ui/GameStepper.tsx';
import { rich } from '../src/ui/rich.tsx';
import { whyWins } from '../src/ui/widgets/explain.ts';

const text = (html: string): string => html.replace(/<[^>]+>/g, '');

describe('level 1', () => {
  const html = renderToString(<Karo />);

  it('renders, with unique anchors and a short description', () => {
    const ids = [...html.matchAll(/<(?:section|div) class="[^"]*" id="([^"]+)"/g)].map((m) => m[1]);
    expect(ids).toContain('tricks');
    expect(new Set(ids).size).toBe(ids.length);
    for (const [, anchor] of html.matchAll(/<a href="#([a-z]+)"/g)) expect(ids).toContain(anchor);
    expect(page.description.length).toBeLessThan(500);
  });

  it('says what is different in Grand and Null, where the ten and the jacks change places', () => {
    const t = text(html);
    expect(t).toContain('A 10 K Q 9 8 7');
    expect(t).toContain('A K Q J 10 9 8 7');
    expect(t).toMatch(/Only in Null does it go home/);
  });

  it('answers the number questions the way the engine counts', () => {
    const answer = (start: string): string => {
      const q = QUESTIONS.find((x) => x.q.startsWith(start))!;
      return q.options[q.answer]!;
    };
    expect(answer('How many points is this trick')).toBe(String(sumPoints(parseCards('HA H10 HK'))));
    expect(answer('Diamonds are trumps and you hold')).toBe(String(11 - 6));
    expect(answer('Spades are trumps')).toBe('11');
  });

  it('translates the words of the first auction', () => {
    const auction = FIRST_GAME.steps.find((s) => s.do?.startsWith('pass; bid 18'))!;
    for (const [de, en] of [
      ['weg', 'gone'],
      ['achtzehn', 'eighteen'],
      ['ja', 'yes'],
    ])
      expect(auction.text).toContain(`*${de}*, ${en}`);
  });
});

describe('the reason for a trick', () => {
  const why = (cards: string, game: Parameters<typeof whyWins>[1]): string =>
    whyWins(parseCards(cards), game);
  const ten = /the ten ranks right below the ace: A 10 K Q 9 8 7/;

  it('explains the ten whenever it beats a king or a queen of its suit', () => {
    expect(why('H10 D8 HK', GRAND)).toMatch(ten);
    expect(why('SK S10 S7', HEARTS)).toMatch(ten);
    expect(why('SQ S10 S7', SPADES)).toMatch(ten);
  });
  it('and only then', () => {
    expect(why('H10 D8 H9', GRAND)).not.toMatch(ten);
    expect(why('H10 DK H9', GRAND)).not.toMatch(ten);
    expect(why('HA H10 HK', GRAND)).not.toMatch(ten);
    expect(why('H9 H10 H8', NULL)).not.toMatch(ten);
  });
});

describe('letters on the cards', () => {
  const show = (s: string, german: boolean): string =>
    text(renderToString(<GermanLetters.Provider value={german}>{rich(s)}</GermanLetters.Provider>));

  it('changes cards and rows of ranks, and leaves sentences alone', () => {
    expect(show('♣J, then A 10 K Q 9 8 7', true)).toContain('A 10 K D 9 8 7');
    expect(show('♣J, then A 10 K Q 9 8 7', false)).toContain('A 10 K Q 9 8 7');
    expect(show('♣J', true)).toContain('B');
    expect(show('A Quick Jump over 10 9 8', true)).toBe('A Quick Jump over 10 9 8');
  });
});

describe('questions inside the annotated games', () => {
  it('have one right answer, and "playable" never stands on it', () => {
    for (const w of GAMES)
      for (const s of w.steps)
        if (s.ask) {
          expect(s.ask.options.filter((o) => o.right)).toHaveLength(1);
          expect(s.ask.options.some((o) => o.right && o.fine)).toBe(false);
        }
  });

  it('know which card you play in the end', () => {
    for (const w of GAMES) {
      const states = replay(w);
      w.steps.forEach((s, i) => {
        const card = yourCard(states[i]!, s);
        if (card === null) return;
        expect(states[i]!.hands[0], `${w.id}, step ${i + 1}`).toContain(card);
        expect(states[i + 1]!.hands[0]).not.toContain(card);
      });
    }
    const limit = GAMES.find((w) => w.id === 'kreuz-limit')!;
    const at = limit.steps.findIndex((s) => s.do === 'S9 S10 S7');
    expect(yourCard(replay(limit)[at]!, limit.steps[at]!)).toBe(parseCard('S9'));
  });
});
