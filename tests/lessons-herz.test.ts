/** Level 2: every number, best answer and card on the bidding page that a machine can check. */
import { h } from 'preact';
import renderToString from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import breakeven from '../data/lab/breakeven.json' with { type: 'json' };
import { openValues } from '../src/ai/direct.ts';
import { countSuitGame } from '../src/ai/handcount.ts';
import { load, reaches } from '../src/ai/solver.ts';
import { HERZ_GAMES, LISTENING } from '../src/content/games/herz.ts';
import { skatHolds } from '../src/content/odds.ts';
import { saying } from '../src/content/sayings.ts';
import { parseActions, replay, startOf } from '../src/content/walkthrough.ts';
import {
  apply,
  applyBid,
  BIDS,
  type Card,
  contract,
  DECK,
  type Game,
  GRAND,
  gameValue,
  germanNumber,
  matadors,
  parseCard,
  parseCards,
  pointsBySide,
  rng,
  settle,
  shuffled,
  startBidding,
  suitOf,
  sumPoints,
  toMask,
  tournamentScores,
  trumpOrder,
} from '../src/engine/index.ts';
import Herz, { EXAMPLE, LIMITS, page, QUESTIONS, RUNS } from '../src/lessons/herz.tsx';
import {
  AUCTIONS,
  advance,
  type Chair,
  DEALER,
  exchanges,
  gaveUpEarly,
  verdict,
} from '../src/ui/widgets/AuctionTrainer.tsx';
import { bidText, gamesWorth, LADDER } from '../src/ui/widgets/BidLadder.tsx';
import { matadorQuestion, whyMatadors } from '../src/ui/widgets/MatadorDrill.tsx';
import { TRAP_HAND, TRAP_SKATS, trapValues } from '../src/ui/widgets/SkatTrap.tsx';
import { chant, toggleExtra } from '../src/ui/widgets/ValueCalculator.tsx';

const value = (cards: string, game: Game, extra = {}): number =>
  gameValue(parseCards(cards), contract(game, extra)).value;

describe('the annotated game', () => {
  const states = replay(LISTENING);
  const end = states.at(-1)!;

  it('ends 68 to 52 for 20', () => {
    expect(end.phase).toBe('done');
    expect(end.result).toMatchObject({ won: true, declarerPoints: 68, defenderPoints: 52, score: 20 });
    expect(HERZ_GAMES).toContain(LISTENING);
  });

  it('says the right counts in its comments', () => {
    const counts: [string, number, number, RegExp?][] = [
      ['DA H10 DK', 25, 0, /25 points/],
      ['H9 H7 HK', 25, 4, /four points/],
      ['CK CA C7', 40, 4, /15 points\. You have 40/],
      ['CJ H8 SJ', 44, 4, /44\./],
      ['HJ DJ CQ', 51, 4],
      ['C8 C10 D10', 51, 24, /20 points for them, 24 together/],
      ['SA S10 S8', 51, 45, /45\./],
      ['SQ SK S9', 51, 52, /They have 52/],
      ['DQ HQ C9', 57, 52],
      ['HA S7 D9', 68, 52, /68 to 52/],
    ];
    for (const [cards, mine, theirs, text] of counts) {
      const i = LISTENING.steps.findIndex((s) => s.do === cards);
      const g = states[i + 1]!;
      expect(pointsBySide(g), cards).toEqual({ declarer: mine, defenders: theirs });
      if (text) expect(LISTENING.steps[i]!.text, cards).toMatch(text);
    }
    expect(sumPoints(end.skat)).toBe(0);
    const won = LISTENING.steps.find((s) => s.do === 'HJ DJ CQ')!;
    expect(won.think).toMatch(/I have 51.*fourteen points.*65/s);
    expect(sumPoints(parseCards('HA HQ'))).toBe(14);
  });

  it('has an auction that fits the cards', () => {
    const [you, , right] = LISTENING.hands.map((x) => parseCards(x));
    expect(gameValue(you!, contract(1)).value).toBe(20);
    expect(matadors(right!, 0)).toEqual({ with: false, count: 1 });
    expect(gameValue(right!, contract(0)).value).toBe(18);
    expect(right).toContain(parseCard('SJ'));
    expect(value('HJ', 0)).toBe(27); // without two would have carried him past 20
    // Diamonds are his best suit, and nobody else had a game.
    const best = (hand: Card[], fore: boolean) =>
      ([0, 1, 2, 3] as Game[]).map((g) => countSuitGame(hand, g, fore).total);
    const r = best(right!, true);
    expect(Math.max(...r)).toBe(r[0]);
    expect(Math.max(...best(parseCards(LISTENING.hands[1]), false))).toBeLessThan(7.5);
  });

  it('asks questions with exactly one right answer and known sayings', () => {
    const asks = LISTENING.steps.filter((s) => s.ask);
    expect(asks).toHaveLength(4);
    for (const s of asks) expect(s.ask!.options.filter((o) => o.right)).toHaveLength(1);
    for (const s of LISTENING.steps) if (s.say) saying(s.say);
  });

  it('is played well by all three, as the solver sees it', () => {
    let g = startOf(LISTENING);
    let lost = 0;
    for (const a of LISTENING.steps.flatMap((s) => (s.do ? parseActions(s.do) : []))) {
      if (a.type === 'play') {
        const mine = (g.leader + g.trick.length) % 3 === g.declarer;
        const values = openValues(g);
        const all = values.map((v) => v.declarerPoints);
        const best = mine ? Math.max(...all) : Math.min(...all);
        const loss = Math.abs(values.find((v) => v.card === a.card)!.declarerPoints - best);
        // Two points are what ♦A costs him at the start; from the second trick on it is one at most.
        expect(loss, `card ${a.card} in trick ${g.tricks.length + 1}`).toBeLessThanOrEqual(
          g.tricks.length ? 1 : 2,
        );
        lost += loss;
      }
      g = apply(g, a);
    }
    expect(lost).toBeLessThanOrEqual(4);
  });

  it('puts the right two cards away, given what the auction said', () => {
    // Deals that fit: Right has ♠J and diamonds worth a careful 18, Left has nothing worth a bid.
    const twelve = [...parseCards(LISTENING.hands[0]), ...parseCards(LISTENING.skat)];
    const rest = DECK.filter((c) => !twelve.includes(c));
    const random = rng(2024);
    const most = (hand: Card[], fore: boolean): [number, number] => {
      let top: [number, number] = [0, -1];
      for (const g of [0, 1, 2, 3] as Game[]) {
        const n = countSuitGame(hand, g, fore).total;
        if (n >= top[0]) top = [n, g];
      }
      return top;
    };
    const wins = { diamonds: 0, spades: 0 };
    let deals = 0;
    while (deals < 120) {
      const d = shuffled(rest, random);
      const right = d.slice(0, 10);
      if (!right.includes(parseCard('SJ')) || right.filter((c) => suitOf(c) === 0).length < 3) continue;
      const [n, suit] = most(right, true);
      if (suit !== 0 || n < 7 || n > 10) continue;
      const left = d.slice(10);
      if (most(left, false)[0] > 7.5) continue;
      deals++;
      for (const [key, pair] of [
        ['diamonds', 'D8 D7'],
        ['spades', 'S9 S8'],
      ] as const) {
        const away = parseCards(pair);
        load({
          game: 1,
          declarer: 0,
          hands: [toMask(twelve.filter((c) => !away.includes(c))), toMask(left), toMask(right)],
          leader: 2,
          trick: [],
          points: sumPoints(away),
        });
        if (reaches(61)) wins[key]++;
      }
    }
    // The page says 70 against 53 in 100 (2,500 layouts, all cards open).
    expect(wins.diamonds / deals).toBeGreaterThan(0.6);
    expect(wins.diamonds - wins.spades).toBeGreaterThan(0.08 * deals);
  });
});

describe('values and matadors on the page', () => {
  it('counts the example like the calculator', () => {
    const c = chant(parseCards(EXAMPLE), contract(1));
    expect(c.spoken).toBe('Mit zwei, Spiel drei, mal Herz zehn: dreißig.');
    expect(c.value).toBe(30);
    expect(chant(parseCards('HJ DJ'), contract(GRAND)).spoken).toBe(
      'Ohne zwei, Spiel drei, mal Grand vierundzwanzig: zweiundsiebzig.',
    );
  });

  it('always agrees with the engine, whatever is switched on', () => {
    const jacks = parseCards('CJ SJ HJ DJ');
    const extras = [
      'hand',
      'schneider',
      'schwarz',
      'schneiderAnnounced',
      'schwarzAnnounced',
      'ouvert',
    ] as const;
    const random = rng(3);
    let on: Set<(typeof extras)[number]> = new Set();
    for (let i = 0; i < 500; i++) {
      on = toggleExtra(on, extras[Math.floor(random() * 6)]!);
      if (!on.has('hand')) for (const x of extras.slice(3)) on.delete(x);
      if (on.has('schwarz')) expect(on.has('schneider')).toBe(true);
      if (on.has('ouvert')) expect(on.has('schwarzAnnounced') && on.has('hand')).toBe(true);
      const game = Math.floor(random() * 5) as Game;
      const held = jacks.filter(() => random() < 0.5);
      const c = contract(game, {
        hand: on.has('hand'),
        schneiderAnnounced: on.has('schneiderAnnounced'),
        schwarzAnnounced: on.has('schwarzAnnounced'),
        ouvert: on.has('ouvert'),
      });
      const outcome = { schneider: on.has('schneider'), schwarz: on.has('schwarz') };
      const bill = chant(held, c, outcome);
      expect(bill.value).toBe(gameValue(held, c, outcome).value);
      expect(bill.lines.at(-2)!.n * bill.lines.at(-1)!.n).toBe(bill.value);
      expect(bill.spoken.endsWith(`: ${germanNumber(bill.value)}.`)).toBe(true);
    }
  });

  it('labels the example runs correctly', () => {
    expect(RUNS.map(([held]) => matadors(parseCards(held), 1))).toEqual([
      { with: true, count: 1 },
      { with: false, count: 1 },
      { with: false, count: 3 },
    ]);
    expect(matadors(parseCards('CJ SJ HJ DJ HA'), 1).count).toBe(5);
    expect(BIDS[0]).toBe(18);
    expect(BIDS.at(-1)).toBe(264);
  });

  it('makes fair matador questions', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 1500; seed++) {
      const { game, trumps } = matadorQuestion(seed);
      const m = matadors(trumps, game);
      expect(trumps.every((c) => trumpOrder(game).includes(c))).toBe(true);
      expect(m.count).toBeGreaterThanOrEqual(1);
      expect(m.count).toBeLessThanOrEqual(5);
      expect(whyMatadors(trumps, game)).toContain(`${m.with ? 'with' : 'without'} ${m.count}`);
      seen.add(`${m.with}${m.count}`);
    }
    expect(seen.size).toBeGreaterThanOrEqual(9);
  });

  it('gives the right limits', () => {
    const answer = (i: number): number => Number(LIMITS[i]!.options[LIMITS[i]!.answer]);
    expect(answer(0)).toBe(value(LIMITS[0]!.cards!, 1));
    expect(answer(1)).toBe(value(LIMITS[1]!.cards!, 2));
    expect(answer(2)).toBe(value(LIMITS[2]!.cards!, 0));
    expect([value(LIMITS[2]!.cards!, 3), value(LIMITS[2]!.cards!, GRAND)]).toEqual([36, 72]);
    expect(value(LIMITS[3]!.cards!, 0)).toBe(18);
    // The first three are games by the club count, the fourth is far from one.
    const count = (i: number, g: Game): number =>
      countSuitGame(parseCards(LIMITS[i]!.cards!), g, false).total;
    expect([count(0, 1), count(1, 2), count(2, 0)].every((n) => n >= 8.5)).toBe(true);
    for (const g of [0, 1, 2, 3] as Game[]) expect(count(3, g)).toBeLessThan(7);
    for (const q of LIMITS) expect(parseCards(q.cards!)).toHaveLength(10);
  });

  it('answers the quiz the way the engine does', () => {
    const picked = (i: number): string => QUESTIONS[i]!.options[QUESTIONS[i]!.answer]!;
    expect(QUESTIONS).toHaveLength(10);
    expect(Number(picked(1))).toBe(value(QUESTIONS[1]!.cards!, 3));
    expect(Number(picked(2))).toBe(value(QUESTIONS[2]!.cards!, 0, { hand: true }));
    expect(value('SJ HJ SA', 2)).toBe(22);
    expect(gameValue(parseCards('SJ HJ SA'), contract(2), { schneider: true }).value).toBe(33);
    expect(value('SJ HJ', GRAND)).toBe(48);
    const lost = settle(parseCards('CJ HJ HA H10 H9 H8 SA S7 C10 C9 D7 D8'), contract(1), 20, {
      declarerPoints: 58,
      declarerTricks: 6,
      defenderTricks: 4,
    });
    expect(picked(6)).toBe(`−${-lost.score}`);
    expect(picked(9)).toContain(germanNumber(value('CJ SJ HJ SA', 2)));
    for (const q of [...LIMITS, ...QUESTIONS]) {
      expect(new Set(q.options).size).toBe(q.options.length);
      expect(q.options[q.answer]).toBeTruthy();
      if (q.cards) expect(parseCards(q.cards)).toHaveLength(10);
    }
  });
});

describe('the ladder', () => {
  it('runs from 18 to 48 and names every game behind a number', () => {
    expect(LADDER).toEqual([18, 20, 22, 23, 24, 27, 30, 33, 35, 36, 40, 44, 45, 46, 48]);
    for (const b of BIDS) {
      expect(gamesWorth(b).length, String(b)).toBeGreaterThan(0);
      expect(bidText(b)).toMatch(/^[A-Z].*\.$/);
    }
    for (const b of [19, 21, 25, 26]) expect(gamesWorth(b)).toHaveLength(0);
    expect(gamesWorth(36).map((g) => g.name)).toEqual(['clubs', 'diamonds']);
    expect(gamesWorth(48).map((g) => g.name)).toEqual(['Grand', 'clubs']);
  });
});

describe('the auction simulator', () => {
  /** Plays every chair up to `limit` and no further. */
  const play = (setIndex: number, chair: Chair, limit: number) => {
    const set = AUCTIONS[setIndex]!;
    const dealer = DEALER[chair];
    const limits = [set.limit, set.others[chair][0].limit, set.others[chair][1].limit] as const;
    let b = advance(startBidding(dealer), limits, dealer);
    while (b.stage !== 'done') {
      const asked = b.turn === b.listener ? b.value : BIDS.find((x) => x > b.value)!;
      const yes = asked <= limit;
      b = applyBid(
        b,
        !yes ? { type: 'pass' } : b.turn === b.listener ? { type: 'hold' } : { type: 'bid', value: asked },
        dealer,
      );
      b = advance(b, limits, dealer);
    }
    return b;
  };

  it('gives limits that fit the cards', () => {
    for (const s of AUCTIONS) expect(gameValue(parseCards(s.hand), contract(s.game)).value).toBe(s.limit);
    // Diamonds without three tie with clubs with two.
    expect(value('DJ', 0)).toBe(36);
  });

  it('ends the way the lessons under it say', () => {
    const result = (i: number, c: Chair) => {
      const b = play(i, c, AUCTIONS[i]!.limit);
      expect(gaveUpEarly(b.history, AUCTIONS[i]!.limit)).toBe(false);
      return [b.winner, b.value];
    };
    expect(result(0, 'forehand')).toEqual([0, 20]);
    expect(result(0, 'middlehand')).toEqual([0, 22]);
    expect(result(0, 'rearhand')).toEqual([0, 22]);
    expect(result(1, 'forehand')).toEqual([0, 36]);
    expect(result(1, 'middlehand')).toEqual([2, 36]);
    expect(result(1, 'rearhand')).toEqual([1, 36]);
  });

  it('notices when you stop too early or go too far', () => {
    const early = play(1, 'middlehand', 24);
    expect(gaveUpEarly(early.history, 36)).toBe(true);
    expect(verdict(early, AUCTIONS[1]!, 'middlehand')).toMatch(/You stopped although/);
    const late = play(1, 'middlehand', 40);
    expect(late.winner).toBe(0);
    expect(verdict(late, AUCTIONS[1]!, 'middlehand')).toMatch(/no longer win it/);
    const quick = play(0, 'middlehand', 0);
    expect(gaveUpEarly(quick.history, 22)).toBe(true);
    for (const row of exchanges(early.history)) expect(row.length).toBeLessThanOrEqual(2);
  });
});

describe('the trap and the price of a loss', () => {
  it('shrinks from 33 to 22 when one black jack lies in the skat', () => {
    expect(TRAP_SKATS.map((s) => trapValues(s.cards).plain)).toEqual([33, 22, 22, 44]);
    expect(TRAP_SKATS.map((s) => trapValues(s.cards).text)).toEqual([
      'without 2',
      'without 1',
      'with 1',
      'with 3',
    ]);
    expect(trapValues('SJ D7').schneider).toBe(33);
    expect(parseCards(TRAP_HAND)).toHaveLength(10);
    // Exactly one of two among 22 unseen cards: 17.3 %. Both: once in 231 deals.
    expect(skatHolds(2, 1) - skatHolds(2, 2)).toBeCloseTo(0.173, 3);
    expect(1 / skatHolds(2, 2)).toBeCloseTo(231, 6);
  });

  it('quotes the score sheet and the break-even points correctly', () => {
    const cards = parseCards('CJ HJ SA SK S9 S8 HA H7 C10 C8 D7 D8');
    const tally = (p: number) => ({ declarerPoints: p, declarerTricks: 6, defenderTricks: 4 });
    const won = settle(cards, contract(2), 18, tally(70));
    const lost = settle(cards, contract(2), 18, tally(50));
    expect([won.score, lost.score]).toEqual([22, -44]);
    expect(tournamentScores(0, 3, won)).toEqual([72, 0, 0]);
    expect(tournamentScores(0, 3, lost)).toEqual([-94, 40, 40]);
    for (const r of breakeven.rows) {
      expect(r.pub).toBeCloseTo(2 / 3, 3);
      if (r.value <= 48) expect(Math.abs(r.tournament3 - 0.65)).toBeLessThan(0.007);
    }
  });
});

describe('the page', () => {
  it('renders, with unique anchors and a short description', () => {
    const html = renderToString(h(Herz, {}));
    const ids = [...html.matchAll(/<(?:section|div) class="[^"]*" id="([^"]+)"/g)].map((m) => m[1]);
    expect(ids).toContain('auction');
    expect(new Set(ids).size).toBe(ids.length);
    for (const [, anchor] of html.matchAll(/<a href="#([a-z]+)"/g)) expect(ids).toContain(anchor);
    expect(page.description.length).toBeLessThan(500);
  });
});
