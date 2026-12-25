import { describe, expect, it } from 'vitest';
import {
  type Action,
  apply,
  BIDS,
  beats,
  type Card,
  cardsCode,
  contract,
  DECK,
  deal,
  declarerCards,
  forehand,
  type Game,
  type GameState,
  GRAND,
  gameValue,
  germanNumber,
  legalActions,
  legalCards,
  matadors,
  middlehand,
  NULL,
  newGame,
  parseCard,
  parseCards,
  popcount,
  rng,
  type Seat,
  settle,
  sortHand,
  spokenBid,
  sumPoints,
  toAct,
  toMask,
  tournamentScores,
  trumpOrder,
  viewOf,
  whyIllegal,
  winningIndex,
} from '../src/engine/index.ts';

const C = parseCard;
const H = parseCards;

describe('cards', () => {
  it('adds up to 120 points, 30 per suit', () => {
    expect(sumPoints(DECK)).toBe(120);
    for (const s of ['D', 'H', 'S', 'C'])
      expect(sumPoints(H(`${s}7 ${s}8 ${s}9 ${s}10 ${s}J ${s}Q ${s}K ${s}A`))).toBe(30);
  });
  it('round-trips card codes and rejects nonsense', () => {
    expect(H(cardsCode(DECK))).toEqual([...DECK]);
    expect(C('♥T')).toBe(C('H10'));
    expect(() => C('X7')).toThrow();
    expect(() => C('Dconstructor')).toThrow();
    expect(() => H('CJ CJ')).toThrow();
  });
  it('counts bits', () => {
    expect(popcount(toMask(DECK))).toBe(32);
    expect(popcount(toMask(H('CJ D7 HA')))).toBe(3);
  });
});

describe('trumps and tricks', () => {
  it('orders the eleven trumps of a suit game: four jacks, then A 10 K Q 9 8 7', () => {
    expect(cardsCode(trumpOrder(1))).toBe('CJ SJ HJ DJ HA H10 HK HQ H9 H8 H7');
    expect(cardsCode(trumpOrder(GRAND))).toBe('CJ SJ HJ DJ');
    expect(trumpOrder(NULL)).toHaveLength(0);
  });
  it('ranks the ten above the king, except in Null', () => {
    expect(beats(C('H10'), C('HK'), 2)).toBe(true);
    expect(beats(C('H10'), C('HK'), NULL)).toBe(false);
    expect(beats(C('H10'), C('H9'), NULL)).toBe(true);
    expect(beats(C('HJ'), C('H10'), NULL)).toBe(true);
  });
  it('lets the lowest trump beat the highest side card', () => {
    expect(winningIndex(H('SA S10 H7'), 1)).toBe(2);
    expect(winningIndex(H('SA H7 DJ'), 1)).toBe(2);
    expect(winningIndex(H('SA H10 HA'), 3)).toBe(0);
  });
  it('treats jacks as trumps, not as their printed suit', () => {
    // Spades led, hearts are trump: the jack of spades does not have to follow.
    expect(cardsCode(legalCards(H('SJ H7 DA'), H('SA'), 1))).toBe('SJ H7 DA');
    // Trump led: a jack must follow.
    expect(cardsCode(legalCards(H('SJ S7 DA'), H('HA'), 1))).toBe('SJ');
    // In Null the jack is just another spade.
    expect(cardsCode(legalCards(H('SJ H7 DA'), H('SA'), NULL))).toBe('SJ');
  });
  it('says why a jack has to stay in the hand, and does not call it a trump in Null', () => {
    expect(whyIllegal(C('SJ'), H('SJ H7'), H('HA'), 2)).toMatch(/follow suit\. A jack is a trump/);
    expect(whyIllegal(C('SJ'), H('SJ H7'), H('HA'), NULL)).toMatch(/follow suit\.$/);
  });
  it('sorts a hand with trumps first', () => {
    expect(cardsCode(sortHand(H('D7 SA HJ H9 CJ HA C10 S7'), 1))).toBe('CJ HJ HA H9 C10 SA S7 D7');
    expect(cardsCode(sortHand(H('H10 HJ HA H7'), NULL))).toBe('HA HJ H10 H7');
  });
});

describe('matadors and values', () => {
  const value = (cards: string, game: Game, extra = {}, outcome = {}) =>
    gameValue(H(cards), contract(game, extra), outcome).value;

  it('counts with and without', () => {
    expect(matadors(H('CJ HJ DA'), 1)).toEqual({ with: true, count: 1 });
    expect(matadors(H('CJ SJ HJ DJ HA H10 S7'), 1)).toEqual({ with: true, count: 6 });
    expect(matadors(H('CJ SJ HJ DJ HA H10 S7'), GRAND)).toEqual({ with: true, count: 4 });
    expect(matadors(H('HJ HA S7'), 1)).toEqual({ with: false, count: 2 });
    expect(matadors(H('HK S7'), 1)).toEqual({ with: false, count: 6 });
  });
  it('multiplies matadors plus game by the base value', () => {
    expect(value('CJ HJ D7', 3)).toBe(24); // with 1, game 2, clubs
    expect(value('SJ HJ D7', 0)).toBe(18); // without 1, game 2, diamonds
    expect(value('CJ SJ DA', 2, { hand: true })).toBe(44); // with 2, game 3, hand 4, spades
    expect(value('CJ SJ HA CA', GRAND)).toBe(72);
  });
  it('knows the extremes', () => {
    const all = 'CJ SJ HJ DJ CA C10 CK CQ C9 C8 C7 SA';
    expect(value(all, 3, { ouvert: true }, { schwarz: true })).toBe(216);
    expect(value('CJ SJ HJ DJ', GRAND, { ouvert: true }, { schwarz: true })).toBe(264);
    expect(gameValue([], contract(NULL)).value).toBe(23);
    expect(gameValue([], contract(NULL, { hand: true })).value).toBe(35);
    expect(gameValue([], contract(NULL, { ouvert: true })).value).toBe(46);
    expect(gameValue([], contract(NULL, { ouvert: true, hand: true })).value).toBe(59);
  });
  it('speaks the chant', () => {
    expect(gameValue(H('CJ SJ'), contract(3, { hand: true })).spoken).toBe(
      'Mit 2, Spiel 3, Hand 4, mal Kreuz 12: 48',
    );
    expect(gameValue(H('DJ'), contract(1)).spoken).toBe('Ohne 3, Spiel 4, mal Herz 10: 40');
  });
  it('starts the bidding ladder 18 20 22 23 24 27 30 33 35 36 40', () => {
    expect(BIDS.slice(0, 16)).toEqual([18, 20, 22, 23, 24, 27, 30, 33, 35, 36, 40, 44, 45, 46, 48, 50]);
    expect(BIDS.at(-1)).toBe(264);
  });
  it('says the numbers in German', () => {
    expect(spokenBid(22)).toBe('zwo');
    expect(germanNumber(27)).toBe('siebenundzwanzig');
    expect(germanNumber(108)).toBe('einhundertacht');
    expect(germanNumber(33)).toBe('dreiunddreißig');
  });
});

describe('settling', () => {
  const cards = H('CJ HJ CA C10 CK C9 HA H7 S8 D8 D9 DQ');
  const plain = contract(3);
  const tally = (p: number, dt = 6) => ({ declarerPoints: p, declarerTricks: dt, defenderTricks: 10 - dt });

  it('needs 61', () => {
    expect(settle(cards, plain, 18, tally(61))).toMatchObject({ won: true, score: 24 });
    expect(settle(cards, plain, 18, tally(60))).toMatchObject({ won: false, score: -48 });
  });
  it('counts Schneider at 90, and against the declarer at 30', () => {
    expect(settle(cards, plain, 18, tally(89)).score).toBe(24);
    expect(settle(cards, plain, 18, tally(90)).score).toBe(36);
    expect(settle(cards, plain, 18, tally(31)).score).toBe(-48);
    expect(settle(cards, plain, 18, tally(30)).score).toBe(-72);
  });
  it('counts Schwarz only when a side has no trick', () => {
    expect(settle(cards, plain, 18, tally(120, 10)).score).toBe(48);
    expect(settle(cards, plain, 18, tally(120, 9)).score).toBe(36);
  });
  it('punishes overbidding with the next multiple, doubled', () => {
    const s = settle(cards, plain, 33, tally(80));
    expect(s).toMatchObject({ won: false, overbid: true, score: -72 }); // 36 is the first multiple of 12 covering 33
    expect(settle(cards, plain, 33, tally(95))).toMatchObject({ won: true, score: 36 }); // rescued by Schneider
  });
  it('loses an announced Schneider that is not made', () => {
    const c = contract(3, { schneiderAnnounced: true });
    expect(c.hand).toBe(true);
    // with 1, game 2, hand 3, Schneider 4, announced 5 × 12
    expect(settle(cards, c, 18, tally(80))).toMatchObject({ won: false, score: -120 });
    expect(settle(cards, c, 18, tally(91))).toMatchObject({ won: true, score: 60 });
  });
  it('scores a tournament sheet', () => {
    const won = settle(cards, plain, 18, tally(61));
    const lost = settle(cards, plain, 18, tally(50));
    expect(tournamentScores(0, 3, won)).toEqual([74, 0, 0]);
    expect(tournamentScores(1, 3, lost)).toEqual([40, -98, 40]);
    expect(tournamentScores(1, 4, lost)).toEqual([30, -98, 30, 30]);
  });
});

describe('a whole deal', () => {
  it('deals 10-10-10-2', () => {
    const d = deal(42, 0);
    expect(d.hands.map((h) => h.length)).toEqual([10, 10, 10]);
    expect(new Set([...d.hands.flat(), ...d.skat]).size).toBe(32);
    expect(deal(42, 0)).toEqual(d);
  });
  it('runs the auction in the right order', () => {
    let g = newGame(1, 0);
    expect(toAct(g)).toBe(middlehand(0));
    g = apply(g, { type: 'bid', value: 18 });
    expect(toAct(g)).toBe(forehand(0));
    g = apply(g, { type: 'hold' });
    g = apply(g, { type: 'pass' }); // middlehand gives up, rearhand continues
    expect(toAct(g)).toBe(0);
    expect(legalActions(g)).toEqual([{ type: 'bid', value: 20 }, { type: 'pass' }]);
    g = apply(g, { type: 'pass' });
    expect(g).toMatchObject({ phase: 'skat', declarer: forehand(0), bid: 18 });
  });
  it('lets forehand play for 18 when the others pass, or throws the deal in', () => {
    let g = newGame(1, 2);
    g = apply(g, { type: 'pass' });
    g = apply(g, { type: 'pass' });
    expect(toAct(g)).toBe(forehand(2));
    expect(apply(g, { type: 'bid', value: 18 })).toMatchObject({
      declarer: forehand(2),
      bid: 18,
      phase: 'skat',
    });
    expect(apply(g, { type: 'pass' })).toMatchObject({ declarer: null, phase: 'done', result: null });
    for (const other of [{ type: 'hold' }, { type: 'bid', value: 20 }] as const)
      expect(() => apply(g, other)).toThrow(/18 or passes/);
  });
  it('refuses a Null that is worth less than the bid', () => {
    let g = newGame(1, 0);
    g = apply(g, { type: 'bid', value: 24 });
    g = apply(g, { type: 'pass' });
    g = apply(g, { type: 'pass' });
    g = apply(g, { type: 'pickup' });
    const discard = g.hands[g.declarer!].slice(0, 2) as [Card, Card];
    expect(() => apply(g, { type: 'declare', contract: contract(NULL), discard })).toThrow(/23/);
    expect(apply(g, { type: 'declare', contract: contract(NULL, { ouvert: true }), discard }).phase).toBe(
      'play',
    );
  });

  it('plays thousands of random games without breaking the rules', () => {
    const random = rng(7);
    const pick = <T>(a: readonly T[]): T => a[Math.floor(random() * a.length)]!;
    let finished = 0;
    for (let i = 0; i < 3000; i++) {
      let g: GameState = newGame(i, (i % 3) as Seat);
      let guard = 0;
      while (g.phase !== 'done' && guard++ < 200) {
        let a: Action;
        if (g.phase === 'declare') {
          const hand = g.hands[g.declarer!];
          const discard: [Card, Card] = [hand[0]!, hand[5]!];
          const game = pick([0, 1, 2, 3, 4] as Game[]);
          a = { type: 'declare', contract: contract(game), discard };
        } else if (g.phase === 'bidding') a = random() < 0.4 ? { type: 'pass' } : legalActions(g)[0]!;
        else a = pick(legalActions(g));
        const seat = toAct(g)!;
        const v = viewOf(g, seat);
        expect(v.hand).toEqual(g.hands[seat]);
        g = apply(g, a);
      }
      expect(g.phase).toBe('done');
      if (!g.result) continue;
      finished++;
      const isNull = g.contract!.game === NULL;
      if (!isNull) {
        expect(g.tricks).toHaveLength(10);
        expect(g.result.declarerPoints + g.result.defenderPoints).toBe(120);
        expect(declarerCards(g)).toHaveLength(12);
      }
      expect(g.result.won ? g.result.score > 0 : g.result.score < 0).toBe(true);
    }
    expect(finished).toBeGreaterThan(1500);
  });
});
