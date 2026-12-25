/** What the rules say no to, and in which words. Mutation tests have asked for these: nobody had looked at the sentences. */
import { describe, expect, it } from 'vitest';
import {
  type Action,
  apply,
  applyBid,
  type BidAction,
  type BidState,
  cardsCode,
  contract,
  DECK,
  type Game,
  type GameState,
  GRAND,
  germanNumber,
  highestBidOf,
  isSuitGame,
  legalBidActions,
  legalCards,
  newGame,
  onlyJacks,
  parseCard,
  parseCards,
  refusedAtOnce,
  type Seat,
  startBidding,
  viewOf,
  whyIllegal,
  whyNotKontra,
  whyNotRe,
} from '../src/engine/index.ts';

const HEARTS: Game = 1;
const pass: BidAction = { type: 'pass' };
const bid = (value: number): BidAction => ({ type: 'bid', value });

it('the number of a deal stands for the same cards for ever, or nobody could play the deal of a friend', () => {
  const { hands, skat } = newGame(47_111, 0);
  expect([...hands, skat].map(cardsCode)).toEqual([
    'HJ C9 C7 CQ SK DK C10 D10 CK S7',
    'S9 D9 CJ DJ DA S10 H8 CA SQ D7',
    'S8 SA HQ SJ HA DQ H7 C8 H10 HK',
    'D8 H9',
  ]);
});

describe('a card that may not be played', () => {
  const hand = parseCards('CJ HA H7 SK S8 D9');
  const why = (card: string, trick: string, game: Game = HEARTS): string | null =>
    whyIllegal(parseCard(card), hand, parseCards(trick), game);

  it('is refused with the reason, and with the name of what was led', () => {
    expect(why('SK', 'HK')).toBe('Trump was led and you still hold trumps, so you have to follow with one.');
    expect(why('D9', 'S7')).toBe('Spades were led and you still hold spades, so you have to follow suit.');
    expect(why('CJ', 'S7')).toBe(
      'Spades were led and you still hold spades, so you have to follow suit. A jack is a trump, not a card of its printed suit.',
    );
    expect(why('HK', 'S7')).toBe('You do not hold the king of hearts.');
    expect(why('S8', 'S7')).toBeNull();
  });

  it('is any card again once the trick is complete', () => {
    expect(legalCards(hand, parseCards('S7 S9 SA'), HEARTS)).toEqual(hand);
    expect(legalCards(hand, parseCards('S7 S9'), HEARTS)).toEqual(parseCards('SK S8'));
  });
});

it('only the jacks are trumps in a Grand and in a Ramsch, and there are four games with a trump suit', () => {
  const games: readonly Game[] = [0, 1, 2, 3, 4, 5, 6];
  expect(games.filter(onlyJacks)).toEqual([4, 6]);
  expect(games.filter(isSuitGame)).toEqual([0, 1, 2, 3]);
});

describe('the auction', () => {
  const dealer: Seat = 2; // seat 0 is forehand, 1 middlehand
  const said = (...words: BidAction[]): BidState =>
    words.reduce((b, a) => applyBid(b, a, dealer), startBidding(dealer));

  it('writes down who said what', () => {
    expect(said().history).toEqual([]);
    expect(said(bid(18), { type: 'hold' }, pass, bid(20), pass).history).toEqual([
      { seat: 1, kind: 'bid', value: 18 },
      { seat: 0, kind: 'hold', value: 18 },
      { seat: 1, kind: 'pass', value: 18 },
      { seat: 2, kind: 'bid', value: 20 },
      { seat: 0, kind: 'pass', value: 20 },
    ]);
    expect(said(pass, pass, pass).history.map((e) => e.kind)).toEqual(['pass', 'pass', 'pass']);
    expect(said(pass, pass, bid(18)).history.at(-1)).toEqual({ seat: 0, kind: 'bid', value: 18 });
  });

  it('has no number above 264, so that only a pass is left', () => {
    expect(legalBidActions(said(bid(264), { type: 'hold' }))).toEqual([pass]);
    expect(legalBidActions(said(bid(240), { type: 'hold' }))).toEqual([bid(264), pass]);
  });

  it('is over when it is over', () => {
    const over = said(pass, pass, bid(18));
    expect(legalBidActions(over)).toEqual([]);
    expect(() => applyBid(over, pass, dealer)).toThrow('The auction is over.');
  });

  it('is first between middlehand and forehand, then between rearhand and whoever is left', () => {
    expect(said().stage).toBe('middle-vs-fore');
    expect(said(pass)).toMatchObject({ stage: 'rear-vs-survivor', caller: 2, listener: 0, turn: 2 });
    expect(said(bid(18), pass)).toMatchObject({ stage: 'rear-vs-survivor', caller: 2, listener: 1 });
    expect(said(pass, pass)).toMatchObject({ stage: 'fore-alone', turn: 0 });
  });

  it('remembers how far everybody went, and a refused number does not count', () => {
    const b = said(bid(18), { type: 'hold' }, bid(20), pass, bid(22), { type: 'hold' }, pass);
    expect([0, 1, 2].map((s) => highestBidOf(b, s as Seat))).toEqual([18, 22, 22]);
    expect(highestBidOf(said(pass), 1)).toBe(0);
  });

  it('knows who has refused 18 with the first word', () => {
    const b = said(pass, bid(18), pass);
    expect([0, 1, 2].map((s) => refusedAtOnce(b, s as Seat, dealer))).toEqual([18, 18, null]);
    // Rearhand has not said anything yet, so nothing has been refused.
    expect(refusedAtOnce(said(bid(18), pass), 2, dealer)).toBeNull();
  });
});

it('a number is said in German as it is said at the table', () => {
  const words: Readonly<Record<number, string>> = {
    1: 'eins',
    7: 'sieben',
    10: 'zehn',
    11: 'elf',
    12: 'zwölf',
    16: 'sechzehn',
    17: 'siebzehn',
    19: 'neunzehn',
    20: 'zwanzig',
    21: 'einundzwanzig',
    30: 'dreißig',
    99: 'neunundneunzig',
    100: 'einhundert',
    101: 'einhunderteins',
    144: 'einhundertvierundvierzig',
    264: 'zweihundertvierundsechzig',
  };
  for (const [n, word] of Object.entries(words)) expect(germanNumber(Number(n))).toBe(word);
});

describe('Kontra and Re', () => {
  /** Both others have passed at once, and forehand (seat 0) plays a Grand from the hand. */
  function grand(kontra: 'bidders' | 'anyone', ouvert = false): GameState {
    const hands = [
      parseCards('CJ SJ HA H10 HK HQ H9 CA SA DA'),
      parseCards('HJ H8 H7 C10 CK CQ S10 SK SQ D10'),
      parseCards('DJ C9 C8 C7 S9 S8 S7 DK DQ D9'),
    ] as const;
    const skat = DECK.filter((c) => !hands.some((h) => h.includes(c)));
    const deal = {
      hands: hands.map((h) => [...h]) as GameState['dealt']['hands'],
      skat: [skat[0]!, skat[1]!] as [number, number],
    };
    const words: Action[] = [
      pass,
      pass,
      bid(18),
      { type: 'declare', contract: contract(GRAND, { hand: true, ouvert }) },
    ];
    return words.reduce(apply, newGame(1, 2, deal, { kontra, ramsch: 'off' }));
  }

  it('are refused with a reason', () => {
    expect(whyNotKontra(viewOf(grand('anyone'), 1))).toBeNull();
    expect(whyNotKontra(viewOf(grand('bidders'), 1))).toBe(
      'You passed at 18. At this table that rules out a Kontra.',
    );
    expect(whyNotKontra(viewOf(grand('anyone', true), 1))).toBe(
      'The cards are on the table, so nobody doubles any more.',
    );
    expect(whyNotKontra(viewOf(grand('anyone'), 0))).toBe('Only the defenders can say Kontra.');
    expect(whyNotKontra(viewOf(newGame(1, 2, undefined, { kontra: 'anyone', ramsch: 'off' }), 1))).toBe(
      'There is no game to double.',
    );
  });

  it('have no place where nobody plays alone, and none after the end', () => {
    const ramsch = [pass, pass, pass].reduce(
      apply,
      newGame(1, 2, undefined, { kontra: 'anyone', ramsch: 'plain' }),
    );
    expect(ramsch.phase).toBe('play');
    expect(whyNotKontra(viewOf(ramsch, 1))).toBe('There is no game to double.');
    const over = apply(grand('anyone'), { type: 'concede' });
    expect(whyNotKontra(viewOf(over, 1))).toBe('There is no game to double.');
  });

  it('come too late once the declarer has given up', () => {
    const doubled = apply(grand('anyone'), { type: 'kontra', seat: 1 });
    expect(whyNotRe(viewOf(doubled, 0))).toBeNull();
    const over = apply(doubled, { type: 'concede' });
    expect(whyNotRe(viewOf(over, 0))).toBe('Too late: Re has to come before your next card.');
    expect(() => apply(over, { type: 're' })).toThrow('Too late');
  });
});
