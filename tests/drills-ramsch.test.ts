/** The exercises of level 8: every question is what it says, and every answer gets a reason. */
import { describe, expect, it } from 'vitest';
import { adviseRamsch } from '../src/ai/ramschPlay.ts';
import type { KontraAdvice } from '../src/ai/types.ts';
import { doubling, kontraQuestion, stillOut, throwQuestion } from '../src/app/drills/gen/ramsch.ts';
import { opinionInRamsch, stakes } from '../src/app/drills/judge.ts';
import { explainKontra, settle } from '../src/coach/index.ts';
import {
  type Card,
  cardText,
  isFull,
  isJack,
  leadOf,
  NULL,
  RAMSCH,
  type Seat,
  suitOf,
  toAct,
  whyNotKontra,
} from '../src/engine/index.ts';

const SEEDS = Array.from({ length: 25 }, (_, i) => i);
const SEATS: readonly Seat[] = [0, 1, 2];
const clean = (text: string): void =>
  expect(text).not.toMatch(/undefined|null|NaN|\[object|\s{2,}|\s[,.:;]|\.\.|, \.|!/);

describe('which card is the danger', () => {
  it('asks when you cannot follow suit in a Ramsch and hold a full', () => {
    for (const step of [1, 2, 3])
      for (const seed of SEEDS) {
        const { state, hand, legal } = throwQuestion(seed, step);
        const at = `seed ${seed}, step ${step}`;
        expect(state.contract?.game, at).toBe(RAMSCH);
        expect(toAct(state), at).toBe(0);
        const led = leadOf(state.trick[0]!, RAMSCH);
        expect(hand.some((c) => leadOf(c, RAMSCH) === led)).toBe(false);
        expect(legal.length, at).toBe(hand.length);
        const fulls = hand.filter(isFull).length;
        expect(fulls, at).toBeGreaterThan(0);
        expect(fulls, at).toBeLessThan(hand.length);
        if (step === 1) expect(fulls, at).toBe(1);
        if (step === 2) expect(fulls, at).toBeGreaterThan(1);
        if (step < 3) expect(state.trick, at).toHaveLength(2);
      }
  });

  it('is the same question for the same seed', () => {
    expect(throwQuestion(7, 2)).toEqual(throwQuestion(7, 2));
  });

  it('shows exactly the cards that others may still hold in your suits', () => {
    for (const seed of SEEDS) {
      const { state, view, hand } = throwQuestion(seed, 2);
      const elsewhere = [...state.hands[1], ...state.hands[2], ...state.skat];
      const rows = stillOut(view);
      expect(new Set(rows.map((r) => r.suit))).toEqual(
        new Set(hand.filter((c) => !isJack(c)).map((c: Card) => suitOf(c))),
      );
      for (const { suit, cards } of rows)
        expect(new Set(cards)).toEqual(new Set(elsewhere.filter((c) => suitOf(c) === suit && !isJack(c))));
    }
  });

  it('gets a verdict and a reason for every card', () => {
    let decided = 0;
    const seen = { fine: 0, costs: 0 };
    for (const seed of SEEDS.slice(0, 6)) {
      const { view, legal } = throwQuestion(seed, 1);
      const advice = settle(view, adviseRamsch(view, { layouts: 60, budget: 10_000, atLeast: 60 }));
      const best = advice.options[0]!.card;
      if (stakes(advice) >= 0.06) decided++;
      for (const c of legal) {
        const o = opinionInRamsch(view, c, advice);
        const at = `seed ${seed}, ${cardText(c)}: ${o.text}`;
        clean(o.text);
        expect(['right', 'close', 'wrong']).toContain(o.outcome);
        expect(o.best).toBe(best);
        if (c === best) expect(o.outcome).toBe('right');
        // One measure: the number in the text is the one on the card.
        const n = o.behind.get(c) ?? 0;
        const said = /you have to pay in about (\d+) more of 100 deals\.$/.exec(o.text)?.[1];
        if (o.outcome === 'right' || n === 0) expect(said, at).toBeUndefined();
        else {
          seen.costs++;
          expect(Number(said), at).toBe(n);
          expect(o.text, at).not.toMatch(/On average that costs|more likely that you are the one who pays/);
        }
        // Numbers only if enough layouts stand behind them.
        const rough = opinionInRamsch(view, c, { ...advice, samples: 5 });
        expect(rough.behind.size).toBe(0);
        expect(rough.text).not.toMatch(/of 100 deals/);
        // An accepted card is fine in the thoughts as well.
        if (/^\S+ is fine/.test(o.thinking[0]!)) {
          seen.fine++;
          expect(o.outcome, at).toBe('right');
          expect(c).not.toBe(best);
        }
      }
    }
    expect(decided).toBeGreaterThan(2);
    expect(seen.costs).toBeGreaterThan(5);
  });
});

describe('Kontra or not', () => {
  it('asks a defender who may still say it, about a suit game or a Grand', () => {
    for (const seed of SEEDS) {
      const { state, view, hand } = kontraQuestion(seed);
      expect(hand).toHaveLength(10);
      expect(state.declarer).not.toBe(0);
      expect(state.contract!.game).not.toBe(NULL);
      expect(whyNotKontra(view)).toBeNull();
      for (const s of SEATS) expect(state.hands[s]).toHaveLength(10);
    }
  });

  const advice = (declarerWins: number): KontraAdvice => ({
    say: declarerWins < 2 / 3,
    declarerWins,
    even: 2 / 3,
    samples: 200,
  });

  it('is right below two in three, wrong above, and undecided at the line', () => {
    for (let won = 0; won <= 100; won++) {
      const [double, silent] = [true, false].map((said) => doubling(said, advice(won / 100)).outcome);
      if (won >= 62 && won <= 71) expect([double, silent], String(won)).toEqual(['close', 'close']);
      else expect([double, silent], String(won)).toEqual(won < 67 ? ['right', 'wrong'] : ['wrong', 'right']);
    }
  });

  it('gets a reason from the hand', () => {
    for (const seed of SEEDS)
      for (const won of [0.3, 0.9]) {
        const reason = explainKontra(kontraQuestion(seed).view, advice(won)).reasons[0]!.text;
        expect(reason.length).toBeGreaterThan(20);
        clean(reason);
      }
  });
});
