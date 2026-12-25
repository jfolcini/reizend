import { describe, expect, it } from 'vitest';
import { adviseBid, adviseDeclare, adviseSkat, expected } from '../src/ai/bidding.ts';
import type { GameEstimate } from '../src/ai/types.ts';
import {
  apply,
  BIDS,
  type Card,
  cardsCode,
  contract,
  DECK,
  type Game,
  type GameState,
  GRAND,
  gameValue,
  isTrump,
  NULL,
  newGame,
  nullHoles,
  parseCards,
  rng,
  type Seat,
  shuffled,
  toAct,
  viewOf,
} from '../src/engine/index.ts';

const H = parseCards;
/** Seat 1 is forehand (seat 0 deals), seat 2 middlehand. */
function dealt(hand: string, seat: Seat, skat = ''): GameState {
  const mine = H(hand);
  const down = H(skat);
  const rest = shuffled(
    DECK.filter((c) => !mine.includes(c) && !down.includes(c)),
    rng(1),
  );
  const hands: [Card[], Card[], Card[]] = [[], [], []];
  hands[seat] = mine;
  for (const s of [0, 1, 2] as Seat[]) if (s !== seat) hands[s] = rest.splice(0, 10);
  return newGame(0, 0, { hands, skat: [...down, ...rest].slice(0, 2) as [Card, Card] });
}
const bid = (hand: string, seat: Seat = 2) => adviseBid(viewOf(dealt(hand, seat), seat));

/** The auction is over, this seat has won it at `value`. */
function won(hand: string, seat: Seat, value: number, skat: string): GameState {
  let g = dealt(hand, seat, skat);
  while (g.phase === 'bidding') {
    const s = toAct(g)!;
    const listening = g.bidding.turn === g.bidding.listener && g.bidding.stage !== 'fore-alone';
    g = apply(g, s !== seat ? { type: 'pass' } : listening ? { type: 'hold' } : { type: 'bid', value });
  }
  return g;
}
const NO_SOLVER = { finalists: 6, layouts: 0, budget: 0 };
const declare = (g: GameState, settings = NO_SOLVER) =>
  adviseDeclare(viewOf(g, g.declarer!), settings).options;

describe('bidding', () => {
  it('says nothing with nothing', () => {
    expect(bid('D7 D8 S9 SK HQ H10 C9 CQ DJ CK').limit).toBe(0);
  });

  it('goes to the value of a safe hand, in a number that can be said', () => {
    const { limit, games } = bid('CJ SJ HA H10 HK H9 H7 CA C8 S7');
    expect(limit).toBeGreaterThanOrEqual(30); // hearts with 2, game 3
    expect(BIDS).toContain(limit);
    expect(games).toHaveLength(6);
    expect(new Set(games.map((g) => g.game)).size).toBe(6);
    for (const g of games) {
      expect(g.win).toBeGreaterThanOrEqual(0);
      expect(g.win).toBeLessThanOrEqual(1);
      expect(g.limit).toBeLessThanOrEqual(limit);
    }
  });

  it('knows the fixed values of Null', () => {
    const { limit, games, hand } = bid('C7 C8 C9 S7 S8 H7 H9 D7 D8 DQ');
    expect(games[0]).toMatchObject({ game: NULL, value: 46 });
    expect(hand).toMatchObject({ game: NULL, value: 59 });
    expect(limit).toBe(59);
  });

  it('talks about a hidden Null where a hole makes open cards a gamble', () => {
    // ♣Q and ♥8 can be caught. Open cards pay twice as much, but the defenders see where to go.
    const { games } = bid('S10 SK S7 S8 C8 CQ C7 CK D7 H8');
    expect(games[0]).toMatchObject({ game: NULL, value: 23, open: { value: 46 } });
    expect(games[0]!.open!.win).toBeLessThan(games[0]!.win);
  });

  it('goes on for a hand game where the cards are strong enough as they are', () => {
    // Diamonds are worth 18 with the skat and 27 without it.
    const { limit, games, hand } = bid('CJ HJ D10 DQ D9 D7 HA H10 S8 SK');
    expect(games[0]).toMatchObject({ game: 0, value: 18, limit: 18 });
    expect(hand).toMatchObject({ game: 0, value: 27 });
    expect(hand!.from).toBeGreaterThan(18);
    expect(limit).toBe(27);
    // Without the ace outside there is nothing to be proud of: this one needs the two cards.
    expect(bid('CJ HJ D10 DQ D9 D7 HK H9 S8 SK').hand).toBeUndefined();
  });

  it('is careful with a bid "without": a jack in the skat can ruin it', () => {
    // Without 3 the hearts are worth 40, but any black jack in the skat takes that away.
    const { games } = bid('DJ HA H10 HK HQ H9 H8 CA C10 D7');
    const hearts = games.find((g) => g.game === 1)!;
    expect(hearts.value).toBe(40);
    expect(hearts.win).toBeGreaterThan(0.7);
    expect(hearts.limit).toBeLessThanOrEqual(40);
  });

  it('does not fall for a Grand without aces', () => {
    // Three jacks, two tens, no ace: played out 1,200 times by the lab's players the Grand won 57 ± 1.4 %.
    const { limit, games } = bid('SJ HJ DJ C8 H10 HK H8 D10 DQ D9', 1);
    const chance = (game: Game): number => games.find((g) => g.game === game)!.win;
    expect(chance(GRAND)).toBeGreaterThan(0.5);
    expect(chance(GRAND)).toBeLessThan(0.62);
    expect(chance(0)).toBeGreaterThan(0.8); // diamonds: 88 ± 2 %
    expect(limit).toBeLessThan(33);
    // With weak hands and hardly an ace it has to stay modest, whatever the seat.
    for (const hand of ['SJ HJ CA C9 C8 HK H9 S10 S8 D7', 'CJ DJ H10 HK HQ H8 S10 S9 D9 D8']) {
      const g = bid(hand, 1).games.find((x) => x.game === GRAND)!;
      expect(g.win, hand).toBeLessThan(0.5);
      expect(g.limit, hand).toBe(0);
    }
  });

  it('thinks less of its hand when others bid too', () => {
    const quiet = dealt('CJ HJ HA HK H9 H7 CA C8 S9 D7', 1);
    const loud = apply(quiet, { type: 'bid', value: 18 });
    const win = (g: GameState): number => adviseBid(viewOf(g, 1)).games.find((x) => x.game === 1)!.win;
    expect(win(loud)).toBeLessThan(win(quiet));
  });

  it('is quick: all 231 skats in a fraction of a second', () => {
    bid('CJ SJ HA H10 HK H9 H7 CA C8 S7');
    const t = process.cpuUsage();
    for (let i = 0; i < 5; i++) bid('CJ HJ CA C10 CK C9 HA H8 S9 D7');
    const { user, system } = process.cpuUsage(t);
    expect((user + system) / 5000).toBeLessThan(150);
  });
});

describe('skat and discard', () => {
  it('looks at the skat unless the hand is strong enough without it', () => {
    const weak = won('CJ HJ HA HK H9 H7 CA C8 S9 D7', 2, 18, 'S7 D8');
    expect(adviseSkat(viewOf(weak, 2)).pickup).toBe(true);
    const strong = won('CJ SJ HJ DJ HA H10 HK HQ H9 CA', 2, 18, 'S7 D8');
    const advice = adviseSkat(viewOf(strong, 2));
    expect(advice.hand!.win).toBeGreaterThan(0.95);
    expect(advice.hand!.contract.hand).toBe(true);
    expect(advice.pickup).toBe(false);
  });

  it('puts bare points and short suits away, never a trump', () => {
    const g = apply(won('CJ SJ HA HK H9 H8 H7 CA C8 S10', 2, 18, 'D10 D7'), { type: 'pickup' });
    const hearts = declare(g).find((o) => o.contract.game === 1)!;
    expect(hearts.discard!.some((c) => isTrump(c, 1))).toBe(false);
    expect(cardsCode(hearts.discard!)).toMatch(/10/);
  });

  it('offers only declarations that the rules allow, best first, with honest values', () => {
    for (let seed = 0; seed < 6; seed++) {
      const d = shuffled(DECK, rng(seed));
      let g = newGame(seed, 0, {
        hands: [d.slice(0, 10), d.slice(10, 20), d.slice(20, 30)],
        skat: [d[30]!, d[31]!],
      });
      while (g.phase === 'bidding')
        g = apply(g, toAct(g) === 2 ? { type: 'bid', value: 27 } : { type: 'pass' });
      g = apply(g, { type: 'pickup' });
      const options = declare(g);
      expect(options.length).toBeGreaterThan(3);
      options.forEach((o, i) => {
        expect(() => apply(g, { type: 'declare', contract: o.contract, discard: o.discard! })).not.toThrow();
        if (o.contract.game !== NULL) expect(o.value).toBe(gameValue(g.hands[2], o.contract).value);
        if (o.value >= 27) expect(o.expected).toBeCloseTo(expected(o.value, o.win), 6);
        if (i > 1) expect(options[i - 1]!.expected).toBeGreaterThanOrEqual(o.expected);
      });
    }
  });

  it('plays a Null with a hole hidden, unless open cards are clearly better', () => {
    // Two high cards go away, and a hole stays behind. Open cards are a little better on average here, but not by eight points.
    for (const [hand, skat] of [
      ['DA H9 C8 HJ D7 CQ SK CA C9 H7', 'D10 C7'],
      ['CQ D9 H7 CA C8 D8 C7 DQ DK D7', 'SQ HQ'],
    ] as const) {
      const g = apply(won(hand, 1, 18, skat), { type: 'pickup' });
      const [first, second] = declare(g) as [GameEstimate, GameEstimate];
      expect(first.contract).toMatchObject({ game: NULL, ouvert: false });
      expect(second.contract).toMatchObject({ game: NULL, ouvert: true });
      expect(second.expected).toBeGreaterThan(first.expected);
      expect(second.expected - first.expected).toBeLessThan(8);
      const kept = g.hands[1].filter((c) => !second.discard!.includes(c));
      expect(nullHoles(kept, second.discard!).length).toBeGreaterThan(0);
    }
    // Nothing can be caught here, so it lies open.
    const safe = apply(won('C7 C8 C9 S7 S8 H7 H9 HJ D7 D8', 2, 18, 'SA DA'), { type: 'pickup' });
    expect(declare(safe)[0]!.contract).toMatchObject({ game: NULL, ouvert: true });
  });

  it('leaves the suit it has bid on for a Grand only if that is really worth more', () => {
    const hand = 'SJ HJ DJ C8 H10 HK H8 D10 DQ D9';
    let grands = 0;
    for (const skat of ['C7 S9', 'S7 CK', 'C9 S8', 'CA SA', 'CA HA', 'CJ HA', 'D7 HQ', 'S10 CQ']) {
      const g = apply(won(hand, 2, 18, skat), { type: 'pickup' });
      const [best, ...others] = declare(g);
      if (best!.contract.game !== GRAND) continue;
      grands++;
      const suit = others.find((o) => o.contract.game < 4)!;
      expect(best!.win, skat).toBeGreaterThan(0.7);
      expect(best!.expected, skat).toBeGreaterThan(suit.expected);
    }
    expect(grands).toBeGreaterThan(0); // two aces make it a Grand
    expect(grands).toBeLessThan(5); // junk does not
  });

  it('checks the favorites with the solver', () => {
    const g = apply(won('CJ SJ CA C10 HA H10 DA D10 S9 S8', 2, 48, 'D7 C7'), { type: 'pickup' });
    const best = declare(g, { finalists: 4, layouts: 12, budget: 1e9 })[0]!;
    expect(best.contract.game).toBe(GRAND);
    expect(best.win).toBeGreaterThan(0.85);
  });

  it('makes the best of an overbid hand', () => {
    // Bid 60 on a hand worth 24 at most: every option has to admit that it is nearly lost.
    const g = apply(won('CJ HJ CA CK C9 C8 HA H8 S9 D7', 2, 60, 'S7 D8'), { type: 'pickup' });
    for (const o of declare(g)) {
      expect(o.contract).toEqual(contract(o.contract.game, { ouvert: o.contract.ouvert }));
      if (o.value < 60) expect(o.expected).toBeLessThan(0);
    }
  });
});
