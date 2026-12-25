/** The position in words, as it goes to Claude along with a question. */
import { describe, expect, it } from 'vitest';
import type { PlayAdvice } from '../src/ai/types.ts';
import { describePosition } from '../src/app/describe.ts';
import {
  type Action,
  apply,
  type Card,
  contract,
  type GameState,
  HEARTS,
  type HouseRules,
  NULL,
  newGame,
  parseCards,
  viewOf,
} from '../src/engine/index.ts';

const H = parseCards;
/** Seat 0 deals, so seat 1 leads. Everybody holds a whole suit apart from the jacks and the odd three cards. */
const HANDS: [Card[], Card[], Card[]] = [
  H('CJ SJ HA H10 HK HQ H9 H8 CA C10'),
  H('HJ DJ SA S10 SK SQ S9 S8 S7 H7'),
  H('DA D10 DK DQ D9 D8 D7 C9 C8 C7'),
];
const start = (rules?: HouseRules): GameState =>
  newGame(0, 0, { hands: HANDS, skat: H('CK CQ') as [Card, Card] }, rules);
const reach = (g: GameState, ...actions: Action[]): GameState => actions.reduce(apply, g);
const play = (...cards: string[]): Action[] => cards.map((c) => ({ type: 'play', card: H(c)[0]! }));

const PASS: Action = { type: 'pass' };
/** Seat 0 plays hearts for 18 and has put the two clubs from the skat away. */
const HEARTS_BY_ME: Action[] = [
  PASS,
  { type: 'bid', value: 18 },
  PASS,
  { type: 'pickup' },
  { type: 'declare', contract: contract(HEARTS), discard: H('CK CQ') as [Card, Card] },
];

describe('the position in words', () => {
  it('names the seats, the auction, the game, the own cards and the way to the next card', () => {
    const g = reach(start(), ...HEARTS_BY_ME, ...play('SA', 'C7'));
    expect(describePosition(viewOf(g, 0)).split('\n')).toEqual([
      'Seats: You = rearhand, Left player = forehand, Right player = middlehand.',
      'Auction: Right player: pass; You: 18; Left player: pass.',
      'Game: hearts (Herz), declarer You, bid 18.',
      'Your hand: ♣J ♠J ♥A ♥10 ♥K ♥Q ♥9 ♥8 ♣A ♣10.',
      'You put away: ♣K ♣Q.',
      'Current trick: Left player ♠A, Right player ♣7. You are next.',
      'Points in tricks: declarer 0, defenders 0; skat 7.',
      'Trumps not yet seen by you: ♦J ♥7 ♥J.',
      'Right player has none left of: spades.',
    ]);
  });

  it('counts tricks and points, and says who has shown out of what', () => {
    const g = reach(start(), ...HEARTS_BY_ME, ...play('SA', 'C7', 'H8', 'CJ', 'HJ', 'D7'));
    const text = describePosition(viewOf(g, 0));
    expect(text).toContain('Trick 1: Left player ♠A, Right player ♣7, You ♥8. Won by You, 11 points.');
    expect(text).toContain('You are on lead.');
    expect(text).toContain('Points in tricks: declarer 15, defenders 0; skat 7.');
    expect(text).toContain('Right player has none left of: trumps, spades.');
  });

  it('does not count in a Null, which has neither points nor trumps', () => {
    const nullGame: Action = {
      type: 'declare',
      contract: contract(NULL),
      discard: H('CK CQ') as [Card, Card],
    };
    const text = describePosition(viewOf(reach(start(), ...HEARTS_BY_ME.slice(0, -1), nullGame), 0));
    expect(text).toContain('Game: null (Null), declarer You, bid 18.');
    expect(text).not.toMatch(/Points in tricks|Trumps not yet seen/);
  });

  it('explains a Ramsch, where everybody counts alone, and a skat nobody has looked at', () => {
    const g = reach(start({ kontra: 'off', ramsch: 'push' }), PASS, PASS, PASS, { type: 'shove' });
    const text = describePosition(viewOf(g, 0));
    expect(text).toContain('Game: Ramsch, a house rule.');
    expect(text).toContain('Handed on unseen by Left player: counts ×2.');
    expect(text).not.toContain('declarer');
  });

  it('says what Kontra and Re do', () => {
    const doubled = reach(start({ kontra: 'anyone', ramsch: 'off' }), ...HEARTS_BY_ME, {
      type: 'kontra',
      seat: 1,
    });
    expect(describePosition(viewOf(doubled, 0))).toContain('Kontra by Left player: the game counts double.');
    expect(describePosition(viewOf(reach(doubled, { type: 're' }), 0))).toContain(
      'Kontra by Left player, answered with Re: the game counts four times.',
    );
  });

  it('has nothing to count when nobody wanted the game', () => {
    const text = describePosition(viewOf(reach(start(), PASS, PASS, PASS), 0));
    expect(text).toContain('Auction: Right player: pass; You: pass; Left player: pass.');
    expect(text).not.toMatch(/Points|Trumps|none left/);
  });

  it('adds what the simulation has found', () => {
    const g = reach(start(), ...HEARTS_BY_ME, ...play('SA', 'C7'));
    const advice = {
      samples: 90,
      options: [
        { card: H('H8')[0]!, win: 0.876 },
        { card: H('C10')[0]!, win: 0.5 },
      ],
    } as PlayAdvice;
    expect(describePosition(viewOf(g, 0), advice)).toContain(
      'Simulation over 90 possible layouts, chance that your side wins after each card: ♥8 88%, ♣10 50%.',
    );
  });
});
