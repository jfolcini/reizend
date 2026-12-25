/** The rules of the pub at the table: who may double when, what waits for whom, and how a Ramsch is dealt and written down. */
import { describe, expect, it } from 'vitest';
import type { Ai } from '../src/ai/types.ts';
import { rulesFor } from '../src/app/play/dealing.ts';
import { endOf } from '../src/app/play/events.ts';
import { spokenOf } from '../src/app/play/moment.ts';
import { openingText } from '../src/app/play/opening.ts';
import { justLifted } from '../src/app/play/Push.tsx';
import { missedChance, mistakeInWords } from '../src/app/play/review.ts';
import { readSaved } from '../src/app/play/saved.ts';
import {
  type Deal,
  hasPubScores,
  mayKontra,
  owesAnswer,
  rowScores,
  type SheetRow,
  totals,
} from '../src/app/play/state.ts';
import type { Table } from '../src/app/play/table.ts';
import {
  type Action,
  apply,
  type Card,
  contract,
  type GameState,
  GRAND,
  type HouseRules,
  isJack,
  legalCards,
  newGame,
  OFFICIAL_RULES,
  PUB_RULES,
  parseCards,
  type Seat,
  toAct,
  viewOf,
} from '../src/engine/index.ts';
import { fakeAi, playOut, type Rig, ready, rig, simple, tick, until } from './helpers/table-rig.ts';

const ANYONE: HouseRules = { kontra: 'anyone', ramsch: 'plain' };
const PUSH: HouseRules = { kontra: 'bidders', ramsch: 'push' };
const pub = (
  seed: number,
  house: HouseRules,
  ai: Partial<Ai> = {},
  set: Partial<Rig['settings']> = {},
): Rig => rig(seed, { ai: fakeAi(ai) }, null, { house, ...set });

const says = (...seats: Seat[]): Partial<Ai> => ({
  kontra: async (v) => ({ say: seats.includes(v.seat), declarerWins: 0.3, even: 2 / 3, samples: 100 }),
});
const silent = says();

/** Seat 0 has a strong club hand. `turn` moves the three hands round the table. */
function clubs(turn: Seat, dealer: Seat, house: HouseRules): GameState {
  const hands = [
    parseCards('CJ SJ HJ CA C10 CK C9 HA H10 DA'),
    parseCards('DJ CQ C8 SA S10 S9 HK H9 DK D8'),
    parseCards('C7 SK SQ S8 S7 HQ H8 H7 D10 D9'),
  ];
  const at = (s: number): Card[] => hands[(s - turn + 3) % 3]!;
  return newGame(0, dealer, { hands: [at(0), at(1), at(2)], skat: [3, 0] }, house);
}
/** Plays the auction so that `declarer` gets the game for 18 or more, and lets him name a Grand from the hand. */
function named(g: GameState, declarer: Seat): GameState {
  let s = g;
  while (s.phase === 'bidding') {
    const b = s.bidding;
    const mine = b.turn === declarer;
    const a: Action = !mine
      ? { type: 'pass' }
      : b.turn === b.listener && b.stage !== 'fore-alone'
        ? { type: 'hold' }
        : { type: 'bid', value: b.value ? b.value + 2 : 18 };
    s = apply(s, a);
  }
  return s;
}
const grandHand: Action = { type: 'declare', contract: contract(GRAND, { hand: true }) };
/** The learner names a Grand from the hand; before that the regulars have passed. */
async function declareGrand(t: Table, dealer: Seat, house: HouseRules): Promise<void> {
  t.playFrom(named(clubs(0, dealer, house), 0));
  await ready(t);
  expect(t.act(grandHand)).toBeNull();
}

describe('a Kontra against the learner', () => {
  it('stops the table until the learner has answered, wherever he sits', async () => {
    for (const dealer of [0, 1, 2] as Seat[]) {
      const { table: t } = pub(1, ANYONE, says(2));
      await declareGrand(t, dealer, ANYONE);
      await until(() => owesAnswer(t.state), 'the Kontra');
      expect(t.state.game!.kontra).toEqual({ by: 2, re: false, left: 10 });
      expect(t.state.bubbles[2]?.call?.de).toBe('Kontra');
      for (let i = 0; i < 5; i++) await tick();
      expect(t.state.game!.trick).toEqual([]);
      await until(() => t.state.doubling !== null, 'the coach');
      expect(t.state.deal!.chance?.at).toBe(t.state.deal!.log.length);
      t.playOn();
      expect(owesAnswer(t.state)).toBe(false);
      await playOut(t);
      expect(t.state.game!.result!.factor).toBe(2);
    }
  });

  it('counts four times after Re, and both words can be taken back', async () => {
    const { table: t } = pub(2, ANYONE, says(1));
    await declareGrand(t, 0, ANYONE);
    await until(() => owesAnswer(t.state), 'the Kontra');
    expect(t.act({ type: 're' })).toBeNull();
    expect(t.state.game!.kontra?.re).toBe(true);
    expect(owesAnswer(t.state)).toBe(false);
    t.takeBack();
    expect(owesAnswer(t.state)).toBe(true);
    expect(t.state.game!.kontra).toMatchObject({ by: 1, re: false });
    t.act({ type: 're' });
    await playOut(t);
    expect(t.state.game!.result!.factor).toBe(4);
    await until(() => t.state.deal!.moves.every((m) => m.review !== null), 'the verdicts');
  });

  it('is asked for as well if it was said before the position of a puzzle', async () => {
    const said = apply(apply(named(clubs(0, 1, ANYONE), 0), grandHand), { type: 'kontra', seat: 1 });
    const { table: t } = pub(4, ANYONE, silent);
    t.playFrom(said);
    await until(() => owesAnswer(t.state), 'the question');
    expect(t.act({ type: 're' })).toBeNull();
    t.takeBack();
    expect(owesAnswer(t.state)).toBe(true);
    t.playOn();
    expect(owesAnswer(t.state)).toBe(false);
    await playOut(t);
    expect(t.state.game!.result!.factor).toBe(2);
  });

  it('is still waiting after a reload, and stays answered once it has been', async () => {
    const first = pub(3, ANYONE, says(1));
    await declareGrand(first.table, 0, ANYONE);
    await until(() => owesAnswer(first.table.state), 'the Kontra');
    const back = rig(3, { ai: fakeAi(says(1)) }, first.saved(), { house: ANYONE });
    back.table.wake();
    for (let i = 0; i < 5; i++) await tick();
    expect(owesAnswer(back.table.state)).toBe(true);
    back.table.playOn();
    const again = rig(3, { ai: fakeAi(says(1)) }, back.saved(), { house: ANYONE });
    expect(owesAnswer(again.table.state)).toBe(false);
    again.table.wake();
    await playOut(again.table);
    expect(again.table.state.game!.result!.factor).toBe(2);
  });

  it('may be answered with a card at once, if the learner leads', async () => {
    const { table: t } = pub(4, ANYONE, says(1));
    await declareGrand(t, 2, ANYONE);
    await until(() => owesAnswer(t.state), 'the Kontra');
    expect(toAct(t.state.game!)).toBe(0);
    expect(t.act({ type: 'play', card: t.state.game!.hands[0][0]! })).toBeNull();
    expect(owesAnswer(t.state)).toBe(false);
    expect(t.act({ type: 're' })).toMatch(/Too late/);
  });
});

describe('the learner as a defender', () => {
  /** Seat 1 plays a Grand from the hand against the learner. */
  const against: Partial<Ai> = {
    act: async (v) => (v.phase === 'skat' ? grandHand : simple.act(v)),
  };

  it('can say Kontra until the first card of his own, also while somebody else is thinking', async () => {
    for (const dealer of [0, 1, 2] as Seat[]) {
      const { table: t } = pub(5, ANYONE, { ...against, ...silent });
      t.playFrom(named(clubs(1, dealer, ANYONE), 1), false);
      let early = false;
      t.subscribe(() => {
        if (!early && t.state.thinking !== null && mayKontra(t.state.game)) {
          early = true;
          expect(t.act({ type: 'kontra', seat: 0 })).toBeNull();
        }
      });
      t.wake();
      await ready(t);
      if (!early) expect(t.act({ type: 'kontra', seat: 0 })).toBeNull();
      expect(t.state.game!.kontra).toMatchObject({ by: 0, re: false });
      expect(t.act({ type: 'kontra', seat: 0 })).toMatch(/already/);
      await playOut(t);
      expect(t.state.game!.result!.factor).toBe(2);
      await until(() => t.state.deal!.moves.every((m) => m.review !== null), 'the verdicts');
    }
  });

  it('hears Re from a declarer who feels strong', async () => {
    const { table: t } = pub(6, ANYONE, { ...against, ...says(1) });
    t.playFrom(named(clubs(1, 1, ANYONE), 1));
    await ready(t);
    expect(t.act({ type: 'kontra', seat: 0 })).toBeNull();
    // Nobody plays a card before the declarer has had time to answer.
    expect(t.act({ type: 'play', card: t.state.game!.hands[0][0]! })).toMatch(/not your turn/);
    await ready(t);
    expect(t.state.game!.kontra).toMatchObject({ by: 0, re: true });
    await playOut(t);
    expect(t.state.game!.result!.factor).toBe(4);
  });

  it('may not say it after passing at 18, where the pub plays it that way', async () => {
    const { table: t } = pub(7, PUB_RULES, { ...against, ...silent });
    t.playFrom(named(clubs(1, 1, PUB_RULES), 1));
    await ready(t);
    expect(mayKontra(t.state.game)).toBe(false);
    expect(t.act({ type: 'kontra', seat: 0 })).toMatch(/18/);
    expect(openingText(t.state.game!)).toMatch(/You passed at 18, so no \*Kontra\* for you\.$/);
  });

  it('is told until when he may double, who has doubled, and what the answer was', async () => {
    const { table: t } = pub(6, ANYONE, { ...against, ...says(1) });
    t.playFrom(named(clubs(1, 1, ANYONE), 1));
    await ready(t);
    expect(openingText(t.state.game!)).toMatch(/\*Kontra\* only before your first card\.$/);
    t.act({ type: 'kontra', seat: 0 });
    expect(openingText(t.state.game!)).toBe('You have said *Kontra*: the game counts double.');
    await ready(t);
    expect(openingText(t.state.game!)).toBe('Renate answers with *Re*: the game counts four times.');
    // The answer is news, so the coach's praise for the Kontra steps aside.
    await until(() => t.state.deal!.moves[0]!.review !== null, 'the verdict');
    expect(spokenOf(t.state, 'always')).toBeNull();
  });

  it('reads that no Re has come once the declarer has played on', () => {
    const start = apply(apply(named(clubs(1, 1, ANYONE), 1), grandHand), { type: 'kontra', seat: 0 });
    expect(openingText(start)).toBe('You have said *Kontra*: the game counts double.');
    let g = start;
    while (g.hands[1].length === 10) {
      const [card] = legalCards(g.hands[toAct(g)!], g.trick, GRAND);
      g = apply(g, { type: 'play', card: card! });
    }
    expect(openingText(g)).toBe('You have said *Kontra*: the game counts double. No *Re* from Renate.');
  });

  it('remembers what the coach thought of the chance that was let go', async () => {
    const { table: t } = pub(8, ANYONE, { ...against, ...says(0) });
    t.playFrom(named(clubs(1, 1, ANYONE), 1));
    await ready(t);
    await until(() => t.state.doubling !== null, 'the coach');
    expect(t.state.doubling).toMatchObject({ say: true });
    await playOut(t);
    expect(t.state.game!.kontra).toBeNull();
    expect(t.state.deal!.chance?.data.say).toBe(true);
    expect(mistakeInWords(t.state.deal!, t.state.game!)).toBe('You could have said *Kontra*.');
  });

  it('hears at once that the chance is gone with the first card, and nothing about it later', async () => {
    const { table: t } = pub(8, ANYONE, { ...against, ...says(0) });
    t.playFrom(named(clubs(1, 1, ANYONE), 1));
    await ready(t);
    await until(() => t.state.doubling !== null, 'the coach');
    expect(missedChance(t.state.deal!, t.state.game!)).toBeNull();
    const play = async (): Promise<void> => {
      const { act } = simple;
      expect(t.act(await act.call(simple, viewOf(t.state.game!, 0)))).toBeNull();
      await until(() => t.state.deal!.moves.at(-1)!.review !== null, 'the verdict');
    };
    await play();
    expect(spokenOf(t.state, 'always')!.review.text).toBe(
      'This hand was worth a *Kontra*. With your first card the chance is gone.',
    );
    await ready(t);
    await play();
    expect(spokenOf(t.state, 'always')!.review.text).not.toContain('Kontra');
  });
});

describe('Ramsch', () => {
  it('is dealt to whoever asks for it, whatever the rules say, and nobody has a game in his hand', async () => {
    expect(rulesFor('ramsch', OFFICIAL_RULES, PUB_RULES).ramsch).toBe('plain');
    expect(rulesFor('ramsch', OFFICIAL_RULES, PUSH).ramsch).toBe('push');
    expect(rulesFor('any', OFFICIAL_RULES, PUSH)).toEqual(OFFICIAL_RULES);
    const r = rig(9);
    r.table.setPrefs({ wish: 'ramsch' });
    for (let i = 0; i < 12; i++) {
      await r.table.next();
      const g = r.table.state.game!;
      expect(g.ramsch).not.toBeNull();
      for (const s of [0, 1, 2] as Seat[]) expect((await simple.bid(viewOf(g, s))).limit).toBe(0);
      await playOut(r.table);
    }
    const { sheet } = r.table.state;
    expect(sheet).toHaveLength(12);
    await until(() => r.games.length === 12, 'the history');
    const sums = totals(sheet);
    for (const s of [0, 1, 2] as Seat[]) {
      expect(sums[s].plain).toBe(r.games.reduce((n, g) => n + g.pub![s], 0));
      // A tournament would have thrown these cards in.
      expect(sums[s].tournament).toBe(0);
    }
    expect(sums.some((x) => x.plain < 0)).toBe(true);
  });

  it('follows when everybody passes, with a bidding learner and with a skipped auction', async () => {
    for (const auction of ['bid', 'skip'] as const) {
      const r = pub(10, PUB_RULES, {}, { auction });
      let ramsch = 0;
      for (let i = 0; i < 40; i++) {
        await r.table.next();
        await playOut(r.table);
        const g = r.table.state.game!;
        expect(g.result ?? g.ramsch?.result).toBeTruthy();
        if (g.ramsch) ramsch++;
      }
      expect(ramsch).toBeGreaterThan(1);
      expect(r.table.state.sheet).toHaveLength(40);
      expect(hasPubScores(r.table.state.sheet)).toBe(true);
    }
  });

  it('is played again as a Ramsch, also with the cards of somebody else', async () => {
    const { table: t } = rig(11);
    t.setPrefs({ wish: 'ramsch' });
    await t.next();
    const { dealt, dealer } = t.state.game!;
    await playOut(t);
    t.again();
    expect(t.state.game!.ramsch).not.toBeNull();
    expect(t.state.game!.dealt).toEqual(dealt);
    t.playAs(2);
    expect(t.state.game!.ramsch).not.toBeNull();
    expect(t.state.game!.dealt.hands[0]).toEqual(dealt.hands[2]);
    expect(t.state.game!.dealer).toBe((dealer + 1) % 3);
  });

  it('says in one sentence who pays', async () => {
    const { table: t } = rig(12);
    t.setPrefs({ wish: 'ramsch' });
    for (let i = 0; i < 10; i++) {
      await t.next();
      await playOut(t);
      const r = t.state.game!.ramsch!.result!;
      const text = endOf(t.state.game!);
      if (r.march === null && r.losers.length === 1)
        expect(text).toContain(`${['You have', 'Renate has', 'Jupp has'][r.losers[0]!]} the most points`);
      expect(text).toMatch(/\.$/);
    }
  });
});

describe('Schieberamsch', () => {
  const start = async (seed: number): Promise<Rig> => {
    const r = pub(seed, PUSH);
    r.table.setPrefs({ wish: 'ramsch' });
    await r.table.next();
    await ready(r.table);
    return r;
  };

  it('lets the learner look and hand on two cards, and take it back step by step', async () => {
    for (let seed = 20; seed < 26; seed++) {
      const { table: t } = await start(seed);
      const before = t.state.game!;
      expect(before.phase).toBe('push');
      expect(before.ramsch!.turn).toBe(0);
      expect(justLifted(before)).toEqual([]);
      expect(t.act({ type: 'pickup' })).toBeNull();
      const lifted = t.state.game!;
      expect(new Set(justLifted(lifted))).toEqual(new Set(before.skat));
      const jack = lifted.hands[0].find(isJack);
      const plain = lifted.hands[0].filter((c) => !isJack(c));
      if (jack !== undefined) expect(t.act({ type: 'push', cards: [jack, plain[0]!] })).toMatch(/Jacks/);
      expect(t.act({ type: 'push', cards: [plain[0]!, plain[1]!] })).toBeNull();
      await ready(t);
      t.takeBack();
      expect(t.state.game).toEqual(lifted);
      t.takeBack();
      expect(t.state.game).toEqual(before);
      await playOut(t);
      await until(() => t.state.deal!.moves.every((m) => m.review !== null), 'the verdicts');
    }
  });

  it('doubles for whoever hands the skat on unseen', async () => {
    const { table: t } = await start(30);
    expect(t.act({ type: 'shove' })).toBeNull();
    await playOut(t);
    const { shoved, result } = t.state.game!.ramsch!;
    expect(shoved).toEqual([0]);
    expect(result!.factor % 2).toBe(0);
    expect(t.state.sheet.at(-1)!.factor).toBe(result!.factor);
  });

  it('is not decided by the coach when the auction is skipped', async () => {
    const r = pub(31, PUSH, {}, { auction: 'skip' });
    r.table.setPrefs({ wish: 'ramsch' });
    await r.table.next();
    await ready(r.table);
    expect(r.table.myTurn).toBe(true);
    expect(r.table.state.game!.phase).toBe('push');
  });
});

describe('the sheet', () => {
  const row = (x: Partial<Deal> & Record<string, unknown>) =>
    ({
      declarer: 1,
      contract: contract(3),
      tops: 'with 1',
      won: true,
      score: 24,
      ...x,
    }) as SheetRow;

  it('writes down what the pub counts and keeps the tournament apart', () => {
    const rows = [
      row({}),
      row({ score: 48, factor: 2 }),
      row({ declarer: 0, won: false, score: -192, factor: 4 }),
      row({ declarer: null, contract: null, won: false, score: 0, ramsch: [0, 0, -57], factor: 1 }),
    ];
    expect(rows.map(rowScores)).toEqual([
      [0, 24, 0],
      [0, 48, 0],
      [-192, 0, 0],
      [0, 0, -57],
    ]);
    const [you, renate, jupp] = totals(rows);
    expect([you.plain, renate.plain, jupp.plain]).toEqual([-192, 72, -57]);
    // By the book: 24 + 24 for two games won, 48 lost, plus 50 and 40 each.
    expect(you.tournament).toBe(-48 - 50);
    expect(renate.tournament).toBe(48 + 100 + 40);
    expect(jupp.tournament).toBe(40);
    expect(hasPubScores(rows.slice(0, 1))).toBe(false);
  });

  it('takes over a table that an older version has stored', async () => {
    const r = rig(40);
    await r.table.next({ seed: 4711, dealer: 1 });
    await ready(r.table);
    const old = r.saved();
    // Before there were house rules, none of this was stored.
    const { rules: _r, kontra: _k, ramsch: _m, ...base } = old.deal!.base;
    const { silent: _s, chance: _c, ...deal } = old.deal!;
    const back = rig(40, {}, readSaved({ ...old, deal: { ...deal, base } }));
    expect(back.table.state.game).not.toBeNull();
    expect(back.table.state.game!.rules).toEqual(OFFICIAL_RULES);
    back.table.wake();
    await playOut(back.table);
    expect(back.table.state.game!.phase).toBe('done');
  });
});
