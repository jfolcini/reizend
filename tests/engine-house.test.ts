import { describe, expect, it } from 'vitest';
import {
  type Action,
  announcements,
  apply,
  type Card,
  contract,
  DECK,
  type GameState,
  GRAND,
  type HouseRules,
  isJack,
  knowledge,
  kontraFactor,
  legalActions,
  mySideHas,
  NULL,
  newGame,
  OFFICIAL_RULES,
  PUB_RULES,
  parseCards,
  RAMSCH,
  rng,
  type Seat,
  settleRamsch,
  sumPoints,
  type Trick,
  toAct,
  trickPoints,
  viewOf,
  whyNotKontra,
  whyNotPush,
  whyNotRe,
} from '../src/engine/index.ts';

const SEATS = [0, 1, 2] as const;
const PASS: Action = { type: 'pass' };
const HOLD: Action = { type: 'hold' };
const bid = (value: number): Action => ({ type: 'bid', value });
const run = (g: GameState, actions: readonly Action[]): GameState => actions.reduce(apply, g);

// Dealer 2: forehand is seat 0, middlehand seat 1, rearhand seat 2.
const FORE = 0;
const MIDDLE = 1;
const REAR = 2;
const table = (rules: HouseRules, seed = 7): GameState => newGame(seed, REAR, undefined, rules);
const passedIn = (rules: HouseRules, seed = 7): GameState => run(table(rules, seed), [PASS, PASS, PASS]);
const alone = (rules: HouseRules, auction: readonly Action[], hand = GRAND, ouvert = false): GameState =>
  run(table(rules), [...auction, { type: 'declare', contract: contract(hand, { hand: true, ouvert }) }]);

/** Plays random legal actions until the deal is over. */
function finish(g: GameState, random: () => number): GameState {
  let s = g;
  while (s.phase !== 'done') {
    const all = legalActions(s);
    s = apply(s, all[Math.floor(random() * all.length)]!);
  }
  return s;
}

describe('the official rules', () => {
  it('know neither Kontra nor Ramsch, and are what a new game starts with', () => {
    expect(newGame(1, 0).rules).toEqual(OFFICIAL_RULES);
    const over = passedIn(OFFICIAL_RULES);
    expect(over.phase).toBe('done');
    expect(over.ramsch).toBeNull();
    const g = alone(OFFICIAL_RULES, [bid(18), HOLD, PASS, PASS]);
    expect(announcements(g)).toEqual([]);
    for (const s of SEATS) expect(whyNotKontra(viewOf(g, s))).toMatch(/not played/);
    expect(() => apply(g, { type: 'kontra', seat: MIDDLE })).toThrow(/not played/);
  });
});

describe('who may say Kontra', () => {
  const may = (g: GameState): Seat[] =>
    announcements(g).flatMap((a) => (a.type === 'kontra' ? [a.seat] : []));
  const bidders: HouseRules = { kontra: 'bidders', ramsch: 'off' };
  const anyone: HouseRules = { kontra: 'anyone', ramsch: 'off' };

  it.each([
    ['both had a say above 18', [bid(18), HOLD, bid(20), HOLD, PASS, PASS], FORE, [MIDDLE, REAR]],
    ['forehand refused 18, rearhand was first asked for 20', [bid(18), PASS, PASS], MIDDLE, [REAR]],
    ['middlehand and forehand refused 18', [PASS, bid(18), PASS], REAR, []],
    ['both passed and forehand took it for 18', [PASS, PASS, bid(18)], FORE, []],
    ['forehand was first asked for 20 and refused', [bid(20), PASS, PASS], MIDDLE, [FORE, REAR]],
    ['rearhand outbid somebody who had held 18', [bid(18), HOLD, PASS, bid(20), PASS], REAR, [FORE, MIDDLE]],
  ] as [string, Action[], Seat, Seat[]][])('%s', (_, auction, declarer, allowed) => {
    const g = alone(bidders, auction);
    expect(g.declarer).toBe(declarer);
    expect(may(g)).toEqual(allowed);
    expect(may(alone(anyone, auction))).toEqual(SEATS.filter((s) => s !== declarer));
  });

  it('is never open to the declarer, and never against cards that lie on the table', () => {
    const g = alone(anyone, [bid(18), PASS, PASS]);
    expect(whyNotKontra(viewOf(g, MIDDLE))).toMatch(/defenders/);
    expect(may(alone(anyone, [bid(18), PASS, PASS], NULL, true))).toEqual([]);
    expect(may(alone(anyone, [bid(18), PASS, PASS], NULL))).toEqual([FORE, REAR]);
  });

  it('ends with the own first card, not with the first card of the trick', () => {
    let g = alone(anyone, [bid(18), PASS, PASS]);
    expect(may(g)).toEqual([FORE, REAR]);
    g = apply(g, legalActions(g)[0]!);
    expect(may(g)).toEqual([REAR]);
    expect(whyNotKontra(viewOf(g, FORE))).toMatch(/first card/);
    g = run(g, [legalActions(g)[0]!]);
    expect(may(g)).toEqual([REAR]);
    g = run(g, [legalActions(g)[0]!]);
    expect(may(g)).toEqual([]);
  });

  it('is not possible before a game has been named, nor twice', () => {
    expect(may(run(table(anyone), [bid(18), PASS, PASS]))).toEqual([]);
    const g = apply(alone(anyone, [bid(18), PASS, PASS]), { type: 'kontra', seat: REAR });
    expect(may(g)).toEqual([]);
    expect(whyNotKontra(viewOf(g, FORE))).toMatch(/already/);
  });
});

describe('Re', () => {
  const rules: HouseRules = { kontra: 'anyone', ramsch: 'off' };
  // Forehand plays and leads, so there is a card between Kontra and a late Re.
  const start = (): GameState => alone(rules, [bid(18), HOLD, PASS, PASS]);
  const doubled = (): GameState => apply(start(), { type: 'kontra', seat: REAR });

  it('answers a Kontra and only a Kontra', () => {
    expect(() => apply(start(), { type: 're' })).toThrow();
    expect(whyNotRe(viewOf(start(), FORE))).toMatch(/nobody/);
    expect(announcements(doubled())).toEqual([{ type: 're' }]);
    expect(whyNotRe(viewOf(doubled(), MIDDLE))).toMatch(/declarer/);
    const g = apply(doubled(), { type: 're' });
    expect(g.kontra).toEqual({ by: REAR, re: true, left: 10 });
    expect(announcements(g)).toEqual([]);
    expect(() => apply(g, { type: 're' })).toThrow(/already/);
  });

  it('has to come before the next card of the declarer', () => {
    const g = doubled();
    const later = apply(g, legalActions(g)[0]!);
    expect(announcements(later)).toEqual([]);
    expect(() => apply(later, { type: 're' })).toThrow(/Too late/);
  });

  it('may still be said when Kontra comes after the first card of the declarer', () => {
    const g = start();
    const led = apply(g, legalActions(g)[0]!);
    const answered = run(led, [{ type: 'kontra', seat: REAR }, { type: 're' }]);
    expect(answered.kontra).toEqual({ by: REAR, re: true, left: 9 });
  });
});

describe('what a Kontra costs', () => {
  const rules: HouseRules = { kontra: 'anyone', ramsch: 'off' };

  it('doubles the score of won and lost games, and Re doubles it again', () => {
    expect(kontraFactor(null)).toBe(1);
    let won = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const g = run(table(rules, seed), [
        bid(18),
        PASS,
        PASS,
        { type: 'declare', contract: contract(3, { hand: true }) },
      ]);
      const kontra = apply(g, { type: 'kontra', seat: FORE });
      const re = apply(kontra, { type: 're' });
      const [plain, twice, four] = [g, kontra, re].map((x) => finish(x, rng(seed)).result!);
      expect(twice).toEqual({ ...plain, factor: 2, score: 2 * plain!.score });
      expect(four).toEqual({ ...plain, factor: 4, score: 4 * plain!.score });
      if (plain!.won) won++;
    }
    expect(won).toBeGreaterThan(0);
    expect(won).toBeLessThan(60);
  });

  it('also counts when the declarer gives up', () => {
    const g = apply(alone(rules, [bid(18), PASS, PASS]), { type: 'kontra', seat: FORE });
    const over = apply(g, { type: 'concede' });
    expect(over.result!.factor).toBe(2);
    expect(over.result!.score).toBe(-4 * over.result!.value.value);
  });
});

describe('Ramsch', () => {
  it('begins when everybody has passed, with forehand leading and nobody playing alone', () => {
    const g = passedIn(PUB_RULES);
    expect(g.phase).toBe('play');
    expect(g.contract).toEqual(contract(RAMSCH));
    expect(g.declarer).toBeNull();
    expect(toAct(g)).toBe(FORE);
    expect(announcements(g)).toEqual([]);
    expect(() => apply(g, { type: 'concede' })).toThrow();
  });

  it('is not a game that a declarer can name', () => {
    const g = run(table(PUB_RULES), [bid(18), PASS, PASS]);
    expect(() => apply(g, { type: 'declare', contract: contract(RAMSCH, { hand: true }) })).toThrow(/passed/);
  });

  it('shares out all 120 points and charges whoever has the most', () => {
    for (let seed = 1; seed <= 150; seed++) {
      const g = finish(passedIn({ kontra: 'off', ramsch: seed % 2 ? 'plain' : 'push' }, seed), rng(seed));
      const r = g.ramsch!.result!;
      expect(g.result).toBeNull();
      expect(g.tricks).toHaveLength(10);
      expect(r.points[0] + r.points[1] + r.points[2]).toBe(120);
      expect(r.tricks[0] + r.tricks[1] + r.tricks[2]).toBe(10);
      const most = Math.max(...r.points);
      for (const s of SEATS) {
        if (r.march !== null) expect(r.scores[s]).toBe(s === r.march ? 120 * r.factor : 0);
        else if (r.losers.includes(s)) expect(r.scores[s]).toBe(-most * r.factor);
        else expect(r.scores[s]).toBe(0);
      }
    }
  });

  it('gives the skat to the last trick', () => {
    const g = finish(passedIn(PUB_RULES, 11), rng(3));
    const r = g.ramsch!.result!;
    const last = g.tricks.at(-1)!.winner;
    const inTricks = (s: Seat): number =>
      g.tricks.filter((t) => t.winner === s).reduce((n, t) => n + t.points, 0);
    for (const s of SEATS) expect(r.points[s]).toBe(inTricks(s) + (s === last ? sumPoints(g.skat) : 0));
  });

  /** Ten tricks from a script like "0:SA S10 SK". The winner stands in front; only points and winners matter here. */
  const tricksOf = (lines: readonly string[]): Trick[] =>
    lines.map((line) => {
      const [winner, cards] = line.split(':');
      const trick = parseCards(cards!);
      return { leader: 0, cards: trick, winner: Number(winner) as Seat, points: trickPoints(trick) };
    });
  const fill = (lines: string[], winner: Seat): Trick[] => {
    const used = new Set(tricksOf(lines).flatMap((t) => t.cards));
    const rest = DECK.filter((c) => !used.has(c));
    const out = tricksOf(lines);
    while (out.length < 10) {
      const cards = rest.splice(0, 3);
      out.push({ leader: 0, cards, winner, points: trickPoints(cards) });
    }
    return out;
  };
  const skatOf = (tricks: readonly Trick[]): Card[] => {
    const used = new Set(tricks.flatMap((t) => t.cards));
    return DECK.filter((c) => !used.has(c));
  };

  it('doubles the loss once if one player stays without a trick', () => {
    const tricks = fill(['1:S7 S8 S9'], 2);
    const r = settleRamsch(tricks, skatOf(tricks), 0);
    expect(r).toMatchObject({ virgins: [0], march: null, factor: 2, losers: [2], points: [0, 0, 120] });
    expect(r.scores).toEqual([0, 0, -240]);
  });

  it('pays 120 for all ten tricks, and does not count the two empty hands as a doubling', () => {
    const tricks = fill([], 1);
    const r = settleRamsch(tricks, skatOf(tricks), 1);
    expect(r).toMatchObject({ march: 1, virgins: [0, 2], losers: [], factor: 2, scores: [0, 240, 0] });
  });

  it('charges both players who are level at the top', () => {
    // 55 for seat 0, 55 for seat 1, 10 for seat 2.
    const lines = [
      '0:SA S10 HA',
      '0:H10 DA HJ',
      '1:CA C10 D10',
      '1:SK HK CK',
      '1:DK SQ HQ',
      '1:CJ CQ C7',
      '2:DQ SJ DJ',
      '2:S7 S8 S9',
      '2:H7 H8 H9',
      '2:D7 D8 D9',
    ];
    const tricks = tricksOf(lines);
    const r = settleRamsch(tricks, parseCards('C8 C9'), 0);
    expect(r.points).toEqual([55, 58, 7]);
    const level = settleRamsch(
      tricks.map((t, i) => (i === 5 ? { ...t, points: t.points - 3 } : t)),
      [],
      0,
    );
    expect(level.points).toEqual([55, 55, 7]);
    expect(level.losers).toEqual([0, 1]);
    expect(level.scores).toEqual([-55, -55, 0]);
  });

  it('charges nobody when all three have 40', () => {
    const even = [40, 40, 40].map((points, i) => ({
      leader: 0 as Seat,
      cards: [],
      winner: i as Seat,
      points,
    }));
    expect(settleRamsch(even, [], 2)).toMatchObject({ losers: [], scores: [0, 0, 0], factor: 4 });
  });

  it('counts the own points, not those of a side', () => {
    let g = passedIn(PUB_RULES, 5);
    const random = rng(5);
    while (g.tricks.length < 6) {
      const all = legalActions(g);
      g = apply(g, all[Math.floor(random() * all.length)]!);
    }
    for (const s of SEATS) {
      const v = viewOf(g, s);
      const mine = g.tricks.filter((t) => t.winner === s).reduce((n, t) => n + t.points, 0);
      expect(mySideHas(v, knowledge(v))).toBe(mine);
      expect(knowledge(v).points[s]).toBe(mine);
    }
  });
});

describe('Schieberamsch', () => {
  const PUSH: HouseRules = { kontra: 'off', ramsch: 'push' };
  const plain = (g: GameState, seat: Seat): Card[] => g.hands[seat].filter((c) => !isJack(c));

  it('lets forehand, middlehand and the dealer exchange two cards in turn', () => {
    let g = passedIn(PUSH, 21);
    let skat = g.skat;
    for (const seat of [FORE, MIDDLE, REAR] as Seat[]) {
      expect(g.phase).toBe('push');
      expect(toAct(g)).toBe(seat);
      g = apply(g, { type: 'pickup' });
      expect(g.hands[seat]).toHaveLength(12);
      expect(skat.every((c) => g.hands[seat].includes(c))).toBe(true);
      expect(() => apply(g, { type: 'shove' })).toThrow(/looked/);
      const [a, b] = plain(g, seat);
      g = apply(g, { type: 'push', cards: [a!, b!] });
      expect(g.hands[seat]).toHaveLength(10);
      expect(g.skat).toEqual([a, b]);
      skat = g.skat;
    }
    expect(g.phase).toBe('play');
    expect(toAct(g)).toBe(FORE);
    expect(new Set([...g.hands.flat(), ...g.skat]).size).toBe(32);
  });

  it('does not let jacks through', () => {
    const hand = parseCards('CJ SJ HA H10 H7');
    expect(whyNotPush(hand, parseCards('CJ HA'))).toMatch(/Jacks/);
    expect(whyNotPush(hand, parseCards('HA'))).toMatch(/two/);
    expect(whyNotPush(hand, [hand[2]!, hand[2]!])).toMatch(/two/);
    expect(whyNotPush(hand, parseCards('HA D7'))).toMatch(/hold/);
    expect(whyNotPush(hand, parseCards('HA H10'))).toBeNull();
    for (let seed = 1; seed <= 40; seed++) {
      const g = apply(passedIn(PUSH, seed), { type: 'pickup' });
      for (const a of legalActions(g)) if (a.type === 'push') expect(a.cards.some(isJack)).toBe(false);
    }
  });

  it('doubles the deal for everybody who hands the skat on unseen', () => {
    const g = run(passedIn(PUSH, 9), [{ type: 'shove' }, { type: 'shove' }, { type: 'shove' }]);
    expect(g.ramsch!.shoved).toEqual([FORE, MIDDLE, REAR]);
    expect(g.skat).toEqual(g.dealt.skat);
    const r = finish(g, rng(1)).ramsch!.result!;
    expect(r.factor % 8).toBe(0);
  });

  it('tells nobody but the dealer what lies in the skat, and everybody only what they handed on themselves', () => {
    const g = finishPush(passedIn(PUSH, 33), rng(33));
    for (const s of SEATS) {
      const v = viewOf(g, s);
      expect(v.passed).toEqual(g.ramsch!.passed[s]);
      expect(v.skat).toEqual(s === g.dealer && g.ramsch!.passed[s] ? g.skat : null);
      expect(knowledge(v).skatPoints).toBe(v.skat ? sumPoints(g.skat) : null);
    }
  });

  it('tells whoever exchanged cards last what lies in the skat, if the others hand it on unseen', () => {
    let g = apply(passedIn(PUSH, 9), { type: 'pickup' });
    const [a, b] = plain(g, FORE) as [Card, Card];
    g = apply(g, { type: 'push', cards: [a, b] });
    const looked = apply(g, { type: 'pickup' });
    expect(viewOf(looked, FORE).skat).toBeNull();
    g = run(g, [{ type: 'shove' }, { type: 'shove' }]);
    expect(SEATS.map((s) => viewOf(g, s).skat)).toEqual([[a, b], null, null]);
    expect(knowledge(viewOf(g, FORE)).unseen).not.toContain(a);
  });

  function finishPush(g: GameState, random: () => number): GameState {
    let s = g;
    while (s.phase === 'push') {
      const all = legalActions(s).filter((a) => a.type !== 'shove');
      s = apply(s, all[Math.floor(random() * all.length)]!);
    }
    return s;
  }
});
