/** The exercises whose answers come from the computer player and the coach. */
import { describe, expect, it } from 'vitest';
import type { BidAdvice } from '../src/ai/types.ts';
import { onAverage } from '../src/app/drills/gen/grand.ts';
import { leadQuestion, smearQuestion } from '../src/app/drills/gen/kontra.ts';
import { bestSuit, discardQuestion, handQuestion, pairs } from '../src/app/drills/gen/pik.ts';
import {
  bidAdvice,
  costTags,
  discardAdvice,
  opinionOn,
  opinionOnDiscard,
  outcomeOf,
  playAdvice,
  quickDiscards,
  stakes,
} from '../src/app/drills/judge.ts';
import { gameOutcome, prospects, signed, whyGame } from '../src/app/drills/screens/grand.tsx';
import { bidOutcome, countLabel, countNote, mainGame, whyBid } from '../src/app/drills/screens/pik.tsx';
import { whatLeaks } from '../src/coach/discard.ts';
import { saying } from '../src/content/sayings.ts';
import { cardText, type Game, parseCards } from '../src/engine/index.ts';

/** Traces of a template that met a missing value, and things that do not belong into a sentence. */
const clean = (text: string): void =>
  expect(text).not.toMatch(/undefined|null|NaN|\[object|\s{2,}|\s[,.:;]|\.\.|, \.|!/);

describe('questions the computer player judges', () => {
  it('a hand: right, wrong, or too close to call', () => {
    const advice = (limit: number, win: number): BidAdvice => ({
      limit,
      games: [{ game: 0, win, value: 18, limit }],
    });
    expect(bidOutcome(true, advice(18, 0.8))).toBe('right');
    expect(bidOutcome(false, advice(18, 0.8))).toBe('wrong');
    expect(bidOutcome(false, advice(0, 0.4))).toBe('right');
    expect(bidOutcome(true, advice(0, 0.4))).toBe('wrong');
    expect(bidOutcome(true, advice(0, 0.64))).toBe('close');
    expect(bidOutcome(false, advice(20, 0.7))).toBe('close');
  });

  it('a hand: the count names the cards it is about', () => {
    const hand = parseCards('CJ SJ HA H10 H8 CA C10 CK S9 D7');
    const { suit, count } = bestSuit(hand, true);
    expect(suit).toBe(1);
    const labels = count.lines.map((l) => countLabel(l.label, hand, suit));
    expect(labels).toContain('♥A counts double');
    expect(labels).toContain('♥10 counts double');
    expect(labels).toContain('clubs: ♣A ♣10 ♣K');
    expect(count.lines.reduce((sum, l) => sum + l.points, 0)).toBe(count.total);
  });

  it('a hand: the steps ask what they promise', () => {
    for (let s = 0; s < 60; s++) {
      const easy = handQuestion(s, 1);
      expect(easy.count.total >= 9.5 || easy.count.total <= 6.5).toBe(true);
      expect(easy.view.phase).toBe('bidding');
      expect(easy.view.hand).toHaveLength(10);
      const near = handQuestion(s, 2);
      expect(near.count.total >= 6.5 && near.count.total <= 9.5).toBe(true);
    }
  });

  it('a hand: clear cases are clear, and the reasons read well', async () => {
    let off = 0;
    for (const step of [1, 2, 3])
      for (let s = 0; s < 25; s++) {
        const q = handQuestion(s, step);
        const a = await bidAdvice(q.view);
        const top = mainGame(a);
        clean(whyBid(a));
        clean(countNote(q.hand, q.count.total, top, a));
        // The game talked about is never one that wins less often than it needs to while another one would do.
        if (a.limit >= 18 && a.games.some((g) => g.win > 0.7)) expect(top.win).toBeGreaterThan(0.66);
        if (step === 1 && q.count.total >= 8.5 !== a.limit >= 18) off++;
      }
    expect(off).toBeLessThanOrEqual(1);
  });

  it('a hand: count against computer, in numbers from the lab', () => {
    const hand = parseCards('CQ C9 SA S10 HA H10 HK H7 D10 D8');
    const pass: BidAdvice = { limit: 0, games: [{ game: 1, win: 0.34, value: 50, limit: 0 }] };
    expect(countNote(hand, 9, pass.games[0]!, pass)).toMatch(
      /^Hands that count 9 won \d+ of 100 in our simulation, but four trumps with one side ace only \d+\.$/,
    );
    const grand: BidAdvice = { limit: 48, games: [{ game: 4, win: 0.75, value: 48, limit: 48 }] };
    expect(countNote(hand, 4, grand.games[0]!, grand)).toContain('jacks, aces and the lead');
  });

  it('a discard: twelve cards, the game covers the bid, and the review knows better from worse', async () => {
    for (const step of [1, 2, 3])
      for (let s = 0; s < 6; s++) {
        const q = discardQuestion(s, step);
        expect(new Set(q.hand).size).toBe(12);
        expect(q.value).toBeGreaterThanOrEqual(q.state.bid);
        expect(pairs(q.hand)).toHaveLength(66);
        const all = quickDiscards(q.view, q.game);
        expect(all).toHaveLength(66);
        const advice = await discardAdvice(q.view, q.game);
        expect(advice.options.length).toBeGreaterThan(0);
        for (const o of advice.options) expect(o.contract.game).toBe(q.game);
        const best = advice.options[0]!.discard!;
        const good = opinionOnDiscard(q.view, q.game, best, advice);
        expect(good.outcome).toBe('right');
        clean(good.text);
        const worst = all.at(-1)!.discard!;
        const bad = opinionOnDiscard(q.view, q.game, worst, advice);
        expect(bad.outcome, worst.map((c) => cardText(c)).join(' ')).toBe('wrong');
        expect(bad.text.length).toBeGreaterThan(20);
      }
  });

  it('a discard for Null: says where the hand still leaks', () => {
    expect(whatLeaks(parseCards('C7 C9 CJ H7 H8 D7 D8 D10 S7 S9'))).toBe(
      'What stays can go under in every suit.',
    );
    expect(whatLeaks(parseCards('C7 C9 CJ H7 H8 D7 D8 D10 S8 H9'))).toBe('The weak spot that stays is ♠8.');
    expect(whatLeaks(parseCards('C7 C9 CK H7 H8 D7 D8 D10 S8 H9'))).toBe(
      'The weak spots that stay are ♣K and ♠8.',
    );
    // The declarer's own skat is out of the game: with ♠7 put away, ♠8 is the lowest spade there is.
    expect(whatLeaks(parseCards('C7 C9 CJ H7 H8 D7 D8 D10 S8 H9'), parseCards('S7 SA'))).toBe(
      'What stays can go under in every suit.',
    );
  });

  it('a card: every legal card gets an opinion, the best one is right', async () => {
    for (const make of [leadQuestion, smearQuestion])
      for (const step of [1, 2, 3])
        for (let s = 0; s < 3; s++) {
          const q = make(s, step);
          const advice = await playAdvice(q.view);
          expect([...advice.options.map((o) => o.card)].sort()).toEqual([...q.legal].sort());
          for (const c of q.legal) {
            const o = opinionOn(q.view, c, advice);
            expect(['right', 'close', 'wrong']).toContain(o.outcome);
            if (c === advice.options[0]!.card) expect(o.outcome).toBe('right');
            expect(o.text.length).toBeGreaterThan(5);
            expect(o.text).not.toMatch(/undefined|NaN|Better was|^\S+ was better/);
            if (o.outcome !== 'right') expect(o.best).not.toBe(c);
            // Numbers only if enough layouts stand behind them.
            const few = { ...advice, samples: 5 };
            expect(opinionOn(q.view, c, few).text).not.toMatch(/ in 100/);
            if (o.saying) saying(o.saying);
          }
        }
  });

  it('a game: compares what each brings in the long run', () => {
    const a: BidAdvice = {
      limit: 48,
      games: [
        { game: 3, win: 0.84, value: 24, limit: 24 },
        { game: 4, win: 0.78, value: 48, limit: 48 },
        { game: 5, win: 0.2, value: 23, limit: 0 },
      ],
    };
    const all = prospects(a);
    expect(all.map((x) => x.game)).toEqual([4, 3, 5]);
    expect(onAverage(24, 2 / 3)).toBeCloseTo(0, 10);
    expect(gameOutcome(4, all)).toBe('right');
    expect(gameOutcome(3, all)).toBe('close');
    expect(gameOutcome(5, all)).toBe('wrong');
    expect(gameOutcome(0, all)).toBe('wrong');
    for (const g of [3, 4, 5] as Game[]) clean(whyGame(g, all));
    // Next to nothing is nothing, with no sign in front of it.
    expect([-12.4, -0.4, 0, 0.3, 7.5].map(signed)).toEqual(['−12', '0', '0', '0', '+8']);
  });

  it('shows what a card costs only if something was counted', () => {
    const options = [
      { card: 1, win: 0.514, points: 60, score: 1 },
      { card: 2, win: 0.2, points: 50, score: 0 },
    ];
    expect(costTags({ options, samples: 0 }, 1).size).toBe(0);
    expect(costTags({ options, samples: 6 }, 1).size).toBe(0);
    expect([...costTags({ options, samples: 30 }, 1)]).toEqual([
      [1, 'best'],
      [2, '−31'],
    ]);
    // A card that did a little better by luck is no better than the best one.
    const lucky = [...options, { card: 3, win: 0.53, points: 50, score: 0 }];
    expect(costTags({ options: lucky, samples: 30 }, 1).get(3)).toBe('0');
    expect(stakes({ options, samples: 20 })).toBeCloseTo(0.314, 6);
    expect((['best', 'good', 'slip', 'mistake', 'blunder'] as const).map(outcomeOf)).toEqual([
      'right',
      'right',
      'close',
      'wrong',
      'wrong',
    ]);
  });
});
