import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Ai } from '../src/ai/types.ts';
import { openingText } from '../src/app/play/opening.ts';
import { limitFor } from '../src/app/play/people.ts';
import { Patience } from '../src/app/play/regulars.ts';
import { readSaved } from '../src/app/play/saved.ts';
import {
  actionCode,
  goalOf,
  positionBefore,
  priceOfGivingUp,
  skipping,
  totals,
} from '../src/app/play/state.ts';
import type { Table } from '../src/app/play/table.ts';
import { sayingsFor } from '../src/content/sayings.ts';
import { gameAtQuestion } from '../src/content/scenario.ts';
import { SCENARIOS } from '../src/content/scenarios/index.ts';
import {
  type Action,
  apply,
  type Card,
  canConcede,
  contract,
  type GameState,
  GRAND,
  isFull,
  isTrump,
  knowledge,
  leadOf,
  NULL,
  newGame,
  parseCards,
  pointsBySide,
  type Seat,
  toAct,
  viewOf,
} from '../src/engine/index.ts';
import { fakeAi, playOut, ready, rig, simple, tick, until } from './helpers/table-rig.ts';

describe('complete deals', () => {
  it('plays 60 deals in a row, fills the sheet and the history', async () => {
    const r = rig(5);
    const { table } = r;
    let passed = 0;
    for (let i = 0; i < 60; i++) {
      const dealer = table.state.dealer;
      await table.next();
      expect(table.state.game!.dealer).toBe(dealer);
      await playOut(table);
      const g = table.state.game!;
      expect(g.phase).toBe('done');
      if (!g.result) passed++;
      expect(table.state.sheet).toHaveLength(i + 1);
      expect(table.state.sheet[i]!.score).toBe(g.result?.score ?? 0);
      expect(table.state.deal!.heard.length).toBeLessThanOrEqual(2);
    }
    await until(() => r.games.length === 60, 'the history');
    const t = totals(table.state.sheet);
    for (const s of [0, 1, 2] as Seat[])
      expect(t[s].tournament).toBe(r.games.reduce((n, g) => n + g.scores[s], 0));
    // Every card of the learner was judged.
    const judged = r.games.reduce((n, g) => n + Object.values(g.verdicts!).reduce((a, b) => a + b, 0), 0);
    expect(judged).toBeGreaterThan((60 - passed) * 9);
  });

  it('is the same deal for the same number', async () => {
    const [a, b] = [rig(1), rig(2)];
    await a.table.next({ seed: 4711, dealer: 1 });
    await b.table.next({ seed: 4711, dealer: 1 });
    expect(a.table.state.game!.dealt).toEqual(b.table.state.game!.dealt);
  });

  it('refuses what the rules refuse and says why', async () => {
    const { table } = rig(3);
    expect(table.act({ type: 'pass' })).toBeTruthy();
    await table.next({ seed: 11, dealer: 1 });
    await ready(table);
    expect(table.act({ type: 'play', card: table.state.game!.hands[0][0]! })).toBeTruthy();
    expect(table.act({ type: 'bid', value: 19 })).toMatch(/19/);
    expect(
      table.state.deal!.log.filter((_, i) => table.state.deal!.moves.some((m) => m.at === i)),
    ).toHaveLength(0);
  });
});

describe('taking back', () => {
  it('returns to the previous decision, and the others answer the same way again', async () => {
    const { table } = rig(8);
    let checked = 0;
    for (let i = 0; i < 12; i++) {
      await table.next();
      const flips = new Map<string, string>();
      for (let guard = 0; guard < 60; guard++) {
        await ready(table);
        if (table.over) break;
        const before = table.state.game!;
        const a = await simple.act(viewOf(before, 0));
        table.act(a);
        await ready(table);
        const after = JSON.stringify(table.state.game);
        table.takeBack();
        expect(table.state.game).toEqual(before);
        expect(toAct(table.state.game!)).toBe(0);
        table.act(a);
        await ready(table);
        expect(JSON.stringify(table.state.game)).toBe(after);
        flips.set(JSON.stringify(before), after);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(60);
  });

  it('counts a deal once, whatever is replayed afterwards', async () => {
    const r = rig(9);
    await r.table.next();
    await playOut(r.table);
    await until(() => r.games.length === 1, 'the history');
    const first = r.table.state.deal!.moves[0]!;
    r.table.rewind(first.id);
    expect(r.table.state.deal!.practice).toBe('rewind');
    await playOut(r.table);
    r.table.again();
    expect(r.table.state.deal!.practice).toBe('again');
    await playOut(r.table);
    r.table.playAs(1);
    await playOut(r.table);
    await tick();
    expect(r.table.state.sheet).toHaveLength(1);
    expect(r.games).toHaveLength(1);
  });

  it('gives the learner the cards of the chair they asked for', async () => {
    const { table } = rig(10);
    await table.next({ seed: 99, dealer: 2 });
    const { dealt } = table.state.game!;
    table.playAs(2);
    const g = table.state.game!;
    expect(g.dealt.hands[0]).toEqual(dealt.hands[2]);
    expect(g.dealt.hands[1]).toEqual(dealt.hands[0]);
    expect(g.dealt.skat).toEqual(dealt.skat);
    // The dealer keeps the dealer's cards.
    expect(g.dealer).toBe(0);
    expect(g.dealt.hands[g.dealer]).toEqual(dealt.hands[2]);
  });
});

/** Seat 0 has a strong club hand and sits in forehand. */
const STRONG = {
  hands: [
    parseCards('CJ SJ HJ CA C10 CK C9 HA H10 DA'),
    parseCards('DJ CQ C8 SA S10 S9 HK H9 DK D8'),
    parseCards('C7 SK SQ S8 S7 HQ H8 H7 D10 D9'),
  ],
  skat: parseCards('DQ D7'),
} as const;
const strong = (dealer: Seat = 2) =>
  newGame(0, dealer, {
    hands: STRONG.hands.map((h) => [...h]) as [Card[], Card[], Card[]],
    skat: [...STRONG.skat] as [Card, Card],
  });

/** Bids as long as somebody else does, then declares what `declare` says. */
const willPlay =
  (declare: (t: Table) => Action, pickup = true) =>
  (t: Table): Action | null => {
    const g = t.state.game!;
    if (g.phase === 'bidding') {
      const b = g.bidding;
      if (b.stage === 'fore-alone') return { type: 'bid', value: 18 };
      return b.turn === b.listener ? { type: 'hold' } : null;
    }
    if (g.phase === 'skat') return pickup ? { type: 'pickup' } : declare(t);
    if (g.phase === 'declare') return declare(t);
    return null;
  };

describe('special deals', () => {
  it('throws the deal in when everybody passes', async () => {
    const r = rig(1);
    let thrownIn = 0;
    for (let seed = 1; seed < 60 && thrownIn < 3; seed++) {
      const limits = await Promise.all(
        ([1, 2] as const).map(async (s) => limitFor(s, await simple.bid(viewOf(newGame(seed, 0), s)))),
      );
      if (Math.max(...limits) > 0) continue;
      await r.table.next({ seed, dealer: 0 });
      await ready(r.table);
      expect(r.table.act({ type: 'pass' })).toBeNull();
      await until(() => r.table.over, 'the end');
      thrownIn++;
      expect(r.table.state.game!.result).toBeNull();
      expect(r.table.state.sheet).toHaveLength(thrownIn);
      expect(r.table.state.sheet.at(-1)).toMatchObject({ declarer: null, score: 0 });
      await until(() => r.games.length === thrownIn, 'the history');
      expect(r.games.at(-1)).toMatchObject({ seed, declarer: null, scores: [0, 0, 0] });
    }
    expect(thrownIn).toBeGreaterThan(0);
  });

  it('plays a hand game with announcements', async () => {
    const { table } = rig(2);
    table.playFrom(strong());
    const c = contract(3, { hand: true, schneiderAnnounced: true });
    await playOut(
      table,
      willPlay(() => ({ type: 'declare', contract: c }), false),
    );
    const g = table.state.game!;
    expect(g.pickedUp).toBe(false);
    expect(g.contract).toMatchObject({ hand: true, schneiderAnnounced: true });
    // with 3, game 4, hand 5, Schneider 6, announced 7 (and maybe Schwarz)
    expect(g.result!.value.value).toBeGreaterThanOrEqual(84);
  });

  it('keeps quiet about the closed skat of a hand game', () => {
    // Hearts without two, bid 40: a black jack in the skat would leave the bid uncovered.
    const mine = parseCards('HJ DJ HA H10 HK H9 H8 H7 SA CA');
    const goals = ['D7 D8', 'SJ D8', 'CJ D8'].map((skat) => {
      const away = parseCards(skat);
      const rest = Array.from({ length: 32 }, (_, c) => c).filter(
        (c) => !mine.includes(c) && !away.includes(c),
      );
      let g = newGame(1, 2, {
        hands: [mine, rest.slice(0, 10), rest.slice(10)],
        skat: [away[0]!, away[1]!],
      });
      g = { ...g, phase: 'play', declarer: 0, bid: 40, contract: contract(1, { hand: true }) };
      return goalOf(g);
    });
    expect(goals).toEqual([61, 61, 61]);
  });

  it('plays Null, open and closed, to the first trick the declarer takes', async () => {
    for (const ouvert of [false, true]) {
      const { table } = rig(3);
      table.playFrom(strong());
      await playOut(
        table,
        willPlay((t) => ({
          type: 'declare',
          contract: contract(NULL, { ouvert }),
          discard: t.state.game!.hands[0].slice(0, 2) as [Card, Card],
        })),
      );
      const g = table.state.game!;
      expect(g.contract!.game).toBe(NULL);
      expect(g.result!.won).toBe(false);
      expect(g.result!.score).toBe(ouvert ? -92 : -46);
      expect(g.tricks.length).toBeLessThan(10);
    }
  });

  it('lets the declarer give up before the second card, also while the others think', async () => {
    const { table } = rig(4);
    table.playFrom(strong());
    const decide = willPlay((t) => ({
      type: 'declare',
      contract: contract(GRAND),
      discard: t.state.game!.hands[0].slice(-2) as [Card, Card],
    }));
    const playing = (): boolean => table.state.game!.phase === 'play';
    while (!playing()) {
      await ready(table);
      if (!playing())
        expect(table.act(decide(table) ?? (await simple.act(viewOf(table.state.game!, 0))))).toBeNull();
    }
    expect(canConcede(table.state.game!)).toBe(true);
    expect(table.act({ type: 'concede' })).toBeNull();
    await until(() => table.over, 'the end');
    expect(table.state.game!.result).toMatchObject({ won: false });
    expect(table.state.game!.result!.reason).toMatch(/gave up/);
    table.takeBack();
    expect(table.state.game!.phase).toBe('play');
  });

  it('plays a puzzle position out without touching the sheet', async () => {
    let g = strong();
    while (g.phase !== 'play' || g.tricks.length < 5) g = apply(g, await simple.act(viewOf(g, toAct(g)!)));
    const r = rig(5);
    r.table.playFrom(g);
    await playOut(r.table);
    expect(r.table.state.game!.tricks.length).toBe(10);
    expect(r.table.state.sheet).toHaveLength(0);
    r.table.again();
    expect(r.table.state.game!.tricks.length).toBe(5);
    expect(r.table.state.deal!.practice).toBe('puzzle');
  });
});

describe('a skipped auction', () => {
  it('asks the learner for cards only, and never shows a deal that nobody wanted', async () => {
    const r = rig(11, {}, null, { auction: 'skip' });
    const { table: t } = r;
    let alone = 0;
    for (let i = 0; i < 40; i++) {
      await t.next();
      await ready(t);
      const g = t.state.game!;
      expect(g.phase).toBe('play');
      expect(g.declarer).not.toBeNull();
      expect(t.state.deal!.moves).toEqual([]);
      expect(t.canTakeBack).toBe(false);
      expect(openingText(g)).toMatch(g.declarer === 0 ? /^You play / : /^(Renate|Jupp) plays /);
      if (g.declarer === 0) alone++;
      await playOut(t);
      expect(t.state.deal!.moves.every((m) => m.action.type === 'play')).toBe(true);
    }
    expect(alone).toBeGreaterThan(5);
    expect(alone).toBeLessThan(25);
    expect(t.state.sheet).toHaveLength(40);
    expect(r.games).toHaveLength(40);
  });

  it('stays behind closed doors until the game is named, and comes back the same', async () => {
    const { table: t, saved } = rig(12, {}, null, { auction: 'skip' });
    let hidden = 0;
    t.subscribe(() => {
      if (t.state.game && t.state.game.phase !== 'play' && t.state.game.phase !== 'done') {
        expect(skipping(t.state)).toBe(true);
        hidden++;
      }
    });
    await t.next({ seed: 4711 });
    await ready(t);
    expect(hidden).toBeGreaterThan(0);
    const before = t.state.deal!.log.map(actionCode).join(' ');
    // Taking back the first card does not reopen the auction.
    t.act(await simple.act(viewOf(t.state.game!, 0)));
    t.takeBack();
    await ready(t);
    expect(t.state.game!.phase).toBe('play');
    t.again();
    await ready(t);
    expect(t.state.deal!.log.map(actionCode).join(' ')).toBe(before);
    // Nor does a reload.
    const back = rig(12, {}, saved(), { auction: 'skip' });
    back.table.wake();
    await ready(back.table);
    expect(back.table.state.deal!.log.map(actionCode).join(' ')).toBe(before);
  });

  it('says so when everybody passes on cards that were asked for', async () => {
    const { table: t } = rig(13, {}, null, { auction: 'skip' });
    let seed = 0;
    for (let i = 1; !seed && i < 400; i++) {
      const g = newGame(i, 0);
      const limits = await Promise.all(([0, 1, 2] as Seat[]).map(async (s) => simple.bid(viewOf(g, s))));
      if (limits[0]!.limit < 18 && limitFor(1, limits[1]!) < 18 && limitFor(2, limits[2]!) < 18) seed = i;
    }
    expect(seed).toBeGreaterThan(0);
    await t.next({ seed, dealer: 0 });
    await until(() => t.over, 'the end');
    expect(t.state.game!.declarer).toBeNull();
    expect(t.state.deal!.base.seed).toBe(seed);
  });
});

describe('late, wrong and missing answers', () => {
  /** An AI whose answers come only when told to. */
  function slowAi() {
    const waiting: (() => void)[] = [];
    const gate = (): Promise<void> => new Promise((r) => waiting.push(r));
    const ai = fakeAi({
      act: async (v) => {
        await gate();
        return simple.act(v);
      },
    });
    return {
      ai,
      waiting,
      open: () => {
        for (const f of waiting.splice(0)) f();
      },
    };
  }

  it('ignores an answer that arrives after a take-back or a new deal', async () => {
    const { ai, open, waiting } = slowAi();
    const { table } = rig(6, { ai, patience: 60_000 });
    let g = strong(2);
    while (g.phase !== 'play') g = apply(g, await simple.act(viewOf(g, toAct(g)!)));
    expect(toAct(g)).toBe(0);
    table.playFrom(g);
    await ready(table);
    const before = table.state.game!;
    table.act({ type: 'play', card: before.hands[0][0]! });
    await until(() => waiting.length === 1, 'the computer to think');
    expect(table.state.thinking).toBe(1);
    table.takeBack();
    expect(table.state.game).toEqual(before);
    open();
    await tick();
    await tick();
    expect(table.state.game).toEqual(before);
    expect(table.state.thinking).toBeNull();

    table.act({ type: 'play', card: before.hands[0][1]! });
    await until(() => waiting.length === 1, 'the computer to think again');
    await table.next({ seed: 123, dealer: 1 });
    const fresh = table.state.deal!.base;
    open();
    await tick();
    expect(table.state.deal!.base).toBe(fresh);
    expect(table.state.game!.tricks).toHaveLength(0);
    expect(table.state.game!.trick).toHaveLength(0);
  });

  it('goes on with the rule-of-thumb player when the AI fails, cheats or falls asleep', async () => {
    const broken: Partial<Ai>[] = [
      { act: () => Promise.reject(new Error('worker died')), bid: () => Promise.reject(new Error('dead')) },
      { act: async () => ({ type: 'play', card: 99 }) },
      { act: () => new Promise(() => {}), play: () => new Promise(() => {}) },
    ];
    for (const [i, b] of broken.entries()) {
      const { table } = rig(20 + i, { ai: fakeAi(b), patience: 4 });
      await table.next({ seed: 31, dealer: 0 });
      await playOut(table);
      expect(table.state.game!.phase).toBe('done');
    }
  });
});

describe('a learner in a hurry', () => {
  it('gets no verdict from a count that was cut short, and all of them in the end', async () => {
    // Like the real one: a card of a regular interrupts whatever the coach is counting.
    let cut: (() => void) | null = null;
    let interrupted = 0;
    const ai = fakeAi({
      act: (v) => {
        cut?.();
        return simple.act(v);
      },
      play: async (v) => {
        const samples = await new Promise<number>((resolve) => {
          const t = setTimeout(() => resolve(90), 25);
          cut = () => {
            clearTimeout(t);
            interrupted++;
            resolve(5);
          };
        });
        cut = null;
        return { ...(await simple.play(v)), samples };
      },
    });
    const r = rig(80, { ai, patience: 5000 });
    for (let i = 0; i < 4; i++) {
      await r.table.next();
      const check = (): void => {
        for (const m of r.table.state.deal?.moves ?? [])
          if (m.advice?.kind === 'play' && m.advice.data.options.length > 1)
            expect(m.advice.data.samples).toBe(90);
      };
      const off = r.table.subscribe(check);
      await playOut(r.table);
      const cards = () => r.table.state.deal!.moves.filter((m) => m.action.type === 'play');
      await until(() => cards().every((m) => m.review), 'the last verdicts');
      check();
      off();
    }
    expect(interrupted).toBeGreaterThan(10);
    await until(() => r.games.length === 4, 'the history');
    for (const g of r.games.filter((x) => x.declarer !== null))
      expect(Object.values(g.verdicts!).reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(1);
  });
});

describe('another tab of the app', () => {
  it('does not turn a count that was cut short into a verdict', async () => {
    // The first count of every position is cut short, the second one is complete.
    const seen = new Set<string>();
    const ai = fakeAi({
      play: async (v) => {
        const key = JSON.stringify([v.hand, v.trick]);
        const samples = seen.has(key) ? 90 : 5;
        seen.add(key);
        return { ...(await simple.play(v)), samples };
      },
    });
    const { table } = rig(6, { ai });
    let g = strong(2);
    while (g.phase !== 'play') g = apply(g, await simple.act(viewOf(g, toAct(g)!)));
    table.playFrom(g);
    // Played before the coach has said anything, so that his count was a hurried one.
    table.act({ type: 'play', card: table.state.game!.hands[0][0]! });
    await tick();
    table.sleep();
    table.wake();
    await until(() => table.state.deal!.moves[0]!.advice !== null, 'the verdict');
    expect(table.state.deal!.moves[0]!.advice).toMatchObject({ kind: 'play', data: { samples: 90 } });
  });

  it('can hand the table over to this one', async () => {
    const here = rig(50);
    await here.table.next({ seed: 555, dealer: 1 });
    await ready(here.table);
    here.table.sleep();
    // The other window has the same cards and plays them to the end.
    const there = rig(51, {}, here.saved());
    there.table.wake();
    await playOut(there.table);
    let drawn = 0;
    here.table.subscribe(() => drawn++);
    here.table.reopen(there.saved());
    expect(drawn).toBeGreaterThan(0);
    expect(here.table.state.sheet).toEqual(there.table.state.sheet);
    here.table.wake();
    await tick();
    expect(here.table.over).toBe(true);
    expect(here.table.state.sheet).toHaveLength(1);
  });

  it('leaves no card without a verdict when it hands the table over in the middle of counting', async () => {
    // The coach over there never comes to an end.
    const there = rig(3, { ai: fakeAi({ play: () => new Promise(() => {}) }), patience: 60_000 });
    let g = strong(2);
    while (g.phase !== 'play') g = apply(g, await simple.act(viewOf(g, toAct(g)!)));
    there.table.playFrom(g);
    await ready(there.table);
    there.table.act({ type: 'play', card: g.hands[0][0]! });
    await until(() => there.table.myTurn, 'the others');
    // A puzzle is not stored, so this one is made to look like a deal.
    const { deal } = there.table.state;
    expect(deal!.moves.map((m) => m.advice)).toEqual([null]);
    const here = rig(4);
    here.table.reopen({ ...there.table.snapshot(), deal: { ...deal!, practice: null } });
    await until(() => here.table.state.deal!.moves[0]!.advice !== null, 'the verdict');
    expect(here.table.state.deal!.moves[0]!.review).not.toBeNull();
  });

  it('shares only the sheet while both are in sight, and leaves the cards here alone', async () => {
    const here = rig(50);
    await here.table.next({ seed: 555, dealer: 1 });
    await ready(here.table);
    const there = rig(51);
    await there.table.next({ seed: 556, dealer: 1 });
    await playOut(there.table);
    const { deal } = here.table.state;
    const stored = here.saved();
    here.table.takeOver(there.saved());
    expect(here.table.state.sheet).toEqual(there.table.state.sheet);
    expect(here.table.state.deal).toBe(deal);
    // The other window has saved it already.
    expect(here.saved()).toBe(stored);
    await playOut(here.table);
    expect(here.table.state.sheet).toHaveLength(2);
  });
});

describe('patience', () => {
  afterEach(() => vi.useRealTimers());

  it('takes an answer that is there when the page wakes up, although the clock says that it is too late', async () => {
    vi.useFakeTimers();
    const answerIn = (ms: number): Promise<string> =>
      new Promise((done) => setTimeout(() => done(`after ${ms}`), ms));
    const waiting = new Patience(1000).wait(answerIn(1020));
    await vi.advanceTimersByTimeAsync(1100);
    expect(await waiting).toBe('after 1020');
    const lost = expect(new Patience(1000).wait(answerIn(5000))).rejects.toThrow('No answer in time.');
    await vi.advanceTimersByTimeAsync(1100);
    await lost;
  });
});

describe('a puzzle about the auction', () => {
  it('leaves the word to the learner, also if he skips auctions at the table', async () => {
    for (const s of SCENARIOS.filter((x) => x.kind === 'bid')) {
      const { table } = rig(1, {}, null, { auction: 'skip' });
      table.playFrom(gameAtQuestion(s));
      await ready(table);
      expect(skipping(table.state), s.id).toBe(false);
      expect(table.state.game!.phase, s.id).toBe('bidding');
      expect(table.myTurn, s.id).toBe(true);
    }
  });
});

describe('giving up', () => {
  it('is priced by the ten cards alone as long as nobody has seen the skat', () => {
    const game = (skat: string): GameState => {
      // ♣J and ♥J in the hand: with one, unless ♠J lies in the skat.
      const hand = 'CJ HJ CA C10 CK C9 HA H10 DA D10';
      const others = ['SJ DJ', 'S7 S8'].filter((x) => x !== skat).join(' ');
      const rest = `CQ C8 C7 SA S10 SK SQ S9 HK HQ H9 H8 H7 DK DQ D9 D8 D7 ${others}`.split(' ');
      const g = newGame(1, 2, {
        hands: [
          parseCards(hand),
          parseCards(rest.slice(0, 10).join(' ')),
          parseCards(rest.slice(10).join(' ')),
        ],
        skat: parseCards(skat) as [Card, Card],
      });
      return apply(
        { ...g, phase: 'skat', declarer: 0, bid: 18 },
        { type: 'declare', contract: contract(3, { hand: true }) },
      );
    };
    const [jacks, sevens] = [game('SJ DJ'), game('S7 S8')];
    const real = (g: GameState): number => -apply(g, { type: 'concede' }).result!.score;
    expect(real(jacks)).toBeGreaterThan(real(sevens));
    expect(priceOfGivingUp(jacks)).toBe(priceOfGivingUp(sevens));
    expect(priceOfGivingUp(sevens)).toBe(real(sevens));
  });
});

describe('reload', () => {
  it('goes on where the deal was left', async () => {
    const a = rig(30);
    await a.table.next({ seed: 555, dealer: 1 });
    for (let i = 0; i < 5; i++) {
      await ready(a.table);
      if (a.table.over) break;
      a.table.act(await simple.act(viewOf(a.table.state.game!, 0)));
    }
    await ready(a.table);
    a.table.sleep();
    const b = rig(31, {}, a.saved());
    expect(b.table.state.game).toEqual(a.table.state.game);
    expect(b.table.state.deal!.moves.map((m) => actionCode(m.action))).toEqual(
      a.table.state.deal!.moves.map((m) => actionCode(m.action)),
    );
    b.table.wake();
    await playOut(b.table);
    expect(b.table.state.sheet).toHaveLength(1);
    // Reloading a finished deal does not count it twice.
    const c = rig(32, {}, b.saved());
    c.table.wake();
    await tick();
    await tick();
    expect(c.table.over).toBe(true);
    expect(c.table.state.sheet).toHaveLength(1);
    expect(b.games.length + c.games.length).toBe(1);
  });

  it('starts empty when the store holds nonsense', () => {
    const bad = { v: 1, deal: { base: { dealt: null }, log: [{ type: 'pass' }], moves: [] } };
    expect(readSaved(bad)).toMatchObject({ deal: null, sheet: [] });
  });
});

describe('the choice of cards', () => {
  it('finds hands to play alone and hands to defend', async () => {
    for (const wish of ['alone', 'defend'] as const) {
      const r = rig(40);
      r.table.setPrefs({ wish });
      let right = 0;
      for (let i = 0; i < 20; i++) {
        await r.table.next();
        await playOut(r.table);
        const d = r.table.state.game!.declarer;
        if (wish === 'alone' ? d === 0 : d === 1 || d === 2) right++;
      }
      expect(right).toBeGreaterThanOrEqual(18);
    }
  });

  it('makes Renate more careful than Jupp', async () => {
    let higher = 0;
    for (let i = 0; i < 300; i++) {
      const v = viewOf(newGame(i, 0), 1);
      const a = await simple.bid(v);
      expect(limitFor(1, a)).toBeLessThanOrEqual(limitFor(2, a));
      if (limitFor(1, a) < limitFor(2, a)) higher++;
    }
    expect(higher).toBeGreaterThan(10);
  });
});

describe('the memory test', () => {
  it('asks twice per deal at most, and its answers are true', async () => {
    const r = rig(50);
    r.table.setPrefs({ test: true });
    const kinds = new Set<string>();
    let asked = 0;
    for (let i = 0; i < 40; i++) {
      await r.table.next();
      let here = 0;
      for (let guard = 0; guard < 90; guard++) {
        await ready(r.table);
        if (r.table.over) break;
        const { quiz, game } = r.table.state;
        const g = game!;
        if (!quiz) {
          const a = await simple.act(viewOf(g, 0));
          // The question may have come up in the meantime.
          if (!r.table.state.quiz) expect(r.table.act(a)).toBeNull();
          continue;
        }
        asked++;
        here++;
        const { q } = quiz;
        kinds.add(q.id);
        const right = q.options[q.answer]!;
        const c = g.contract!;
        // Recount from the complete game state instead of the player's knowledge.
        const hidden = [...g.hands[1], ...g.hands[2], ...(g.declarer === 0 && g.pickedUp ? [] : g.skat)];
        const gone = g.tricks.flatMap((t) => t.cards);
        const open = c.ouvert && g.declarer !== 0 ? g.hands[g.declarer!] : [];
        const out = hidden.filter((x) => !open.includes(x));
        if (q.id === 'memory-trumps')
          expect(Number(right.text)).toBe(out.filter((x) => isTrump(x, c.game)).length);
        if (q.id === 'memory-points') {
          const p = pointsBySide(g);
          const skat = g.declarer === 0 && g.pickedUp ? knowledge(viewOf(g, 0)).skatPoints! : 0;
          expect(Number(right.text)).toBe(g.declarer === 0 ? p.declarer + skat : p.defenders);
        }
        if (q.id === 'memory-fulls') {
          const isGone = q.text.includes('gone');
          for (const [k, o] of q.options.entries()) {
            expect(isFull(o.card!)).toBe(true);
            expect((isGone ? gone : out).includes(o.card!)).toBe(k === q.answer);
          }
        }
        if (q.id === 'memory-voids') {
          const lead = q.text.includes('trump')
            ? 4
            : ['diamonds', 'hearts', 'spades', 'clubs'].findIndex((s) => q.text.includes(s));
          const none = ([1, 2] as Seat[]).filter((s) => !g.hands[s].some((x) => leadOf(x, c.game) === lead));
          if (right.text === 'Both') expect(none).toEqual([1, 2]);
          else expect(none).toContain(right.text === 'Renate' ? 1 : 2);
        }
        r.table.answer(i % 2 ? q.answer : (q.answer + 1) % q.options.length);
        expect(r.drills.at(-1)![1]).toBe(i % 2 === 1);
        r.table.closeQuiz();
      }
      expect(here).toBeLessThanOrEqual(2);
    }
    expect(asked).toBeGreaterThan(40);
    expect(kinds.size).toBeGreaterThanOrEqual(4);
  });
});

describe('table talk', () => {
  it('stays rare, true to the settings, and does not repeat itself', async () => {
    const r = rig(60, {}, null, { coarse: false });
    const heard: string[] = [];
    const perDeal: number[] = [];
    for (let i = 0; i < 120; i++) {
      await r.table.next();
      await playOut(r.table);
      const h = r.table.state.deal!.heard;
      perDeal.push(h.length);
      heard.push(...h.map((x) => x.id));
    }
    expect(Math.max(...perDeal)).toBeLessThanOrEqual(2);
    const mean = heard.length / perDeal.length;
    expect(mean).toBeGreaterThan(0.4);
    expect(mean).toBeLessThan(1.6);
    for (let i = 0; i < heard.length; i++) expect(heard.slice(i + 1, i + 12)).not.toContain(heard[i]);
    const coarse = new Set(
      sayingsFor('tie')
        .concat(sayingsFor('game-grand'), sayingsFor('lost'))
        .filter((s) => s.coarse)
        .map((s) => s.id),
    );
    expect(heard.some((id) => coarse.has(id))).toBe(false);
    r.settings.chatter = false;
    for (let i = 0; i < 10; i++) {
      await r.table.next();
      await playOut(r.table);
      expect(r.table.state.deal!.heard).toHaveLength(0);
    }
  });
});

describe('looking back', () => {
  it('rebuilds the position of every decision', async () => {
    const { table } = rig(70);
    await table.next({ seed: 42, dealer: 0 });
    await playOut(table);
    const d = table.state.deal!;
    for (const m of d.moves) {
      const g = positionBefore(d, m);
      expect(toAct(g)).toBe(0);
      expect(() => apply(g, m.action)).not.toThrow();
      expect(m.advice).toBeTruthy();
      expect(m.review).toBeTruthy();
    }
  });
});
