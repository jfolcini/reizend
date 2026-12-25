/** Before a Schieberamsch: when the players look at the skat, and which two cards they hand on. */
import { describe, expect, it } from 'vitest';
import { finish } from '../src/ai/play.ts';
import { simplePush } from '../src/ai/ramsch.ts';
import { RAMSCH_CLUB, RAMSCH_MASTER } from '../src/ai/ramschPlay.ts';
import { advisePush, pairValue, pushSteps, quickPush } from '../src/ai/ramschPush.ts';
import {
  apply,
  type Card,
  cardText,
  DECK,
  fromMask,
  type GameState,
  isJack,
  type Pair,
  parseCards,
  rankOf,
  rng,
  shuffled,
  toAct,
  toMask,
  type View,
  viewOf,
} from '../src/engine/index.ts';
import { ramschDeal, ramschWith } from './helpers/ramsch.ts';

const PATIENT = { layouts: 100, budget: Number.POSITIVE_INFINITY, atLeast: 100 };
const names = (cards: readonly Card[]): string =>
  [...cards]
    .sort((a, b) => b - a)
    .map((c) => cardText(c))
    .join(' ');
const looked = (g: GameState): GameState => apply(g, { type: 'pickup' });
const view = (g: GameState): View => viewOf(g, toAct(g)!);
const best = (g: GameState): Pair => advisePush(view(looked(g)), PATIENT).options[0]!.cards;

describe('look or hand on', () => {
  it('looks with a hand full of trouble, and hands on unseen what cannot get better', () => {
    // Whoever leads speaks first, before anybody has looked.
    const bad = ramschWith({ mine: 'HJ DJ CA CQ S10 SK HA HQ DK D9', kind: 'push' });
    expect(advisePush(view(bad), PATIENT)).toEqual({ look: true, options: [] });
    const low = ramschWith({ mine: 'C7 C8 C9 S7 S8 S9 H7 H8 D7 D8', kind: 'push' });
    expect(advisePush(view(low), PATIENT)).toEqual({ look: false, options: [] });
    // Nobody pays with this one either: it takes all ten tricks, and unseen that is worth twice as much.
    const march = ramschWith({ mine: 'CJ SJ CA C10 SA S10 HA H10 DA D10', kind: 'push' });
    expect(advisePush(view(march), PATIENT).look).toBe(false);
  });
});

describe('the two cards that go', () => {
  it('are offered in every combination without a jack', () => {
    for (let seed = 0; seed < 12; seed++) {
      const v = view(looked(ramschDeal(seed, 'push')));
      const plain = v.hand.filter((c) => !isJack(c));
      const { look, options } = advisePush(v, { ...PATIENT, layouts: 5 });
      expect(look).toBe(true);
      expect(options).toHaveLength((plain.length * (plain.length - 1)) / 2);
      expect(new Set(options.map((o) => names(o.cards))).size).toBe(options.length);
      for (const o of options) {
        for (const c of o.cards) expect(plain).toContain(c);
        expect(o.win).toBeGreaterThanOrEqual(0);
        expect(o.win).toBeLessThanOrEqual(1);
        expect(Number.isFinite(o.expected)).toBe(true);
      }
    }
  });

  it('leave a suit empty if it consists of ace and ten', () => {
    const g = ramschWith({ mine: 'HJ DA D10 C7 C9 CQ S7 S8 S9 HQ', skat: 'H7 H8', kind: 'push' });
    expect(names(best(g))).toBe(names(parseCards('DA D10')));
  });

  it('are worth more or less points on the sheet, twice as many for everybody who has shoved', () => {
    const v = view(looked(ramschDeal(5, 'push')));
    const once = advisePush(v, PATIENT).options;
    const twice = advisePush({ ...v, shoved: [0] }, PATIENT).options;
    expect(twice.map((o) => names(o.cards))).toEqual(once.map((o) => names(o.cards)));
    once.forEach((o, i) => {
      expect(twice[i]!.expected).toBeCloseTo(2 * o.expected, 9);
      expect(twice[i]!.win).toBe(o.win);
    });
  });

  it('are the two highest for a beginner', () => {
    const g = looked(ramschWith({ mine: 'CJ SA S10 S7 H9 HQ DK D7 C8 CK', skat: 'HA C9', kind: 'push' }));
    const [option] = simplePush(view(g)).options;
    expect(option!.cards.map(rankOf)).toEqual(parseCards('SA HA').map(rankOf));
  });
});

describe('the short look', () => {
  it('picks the pair with the highest value, never a jack', () => {
    const random = rng(77);
    for (let i = 0; i < 200; i++) {
      const twelve = shuffled(DECK, random).slice(0, 12);
      const plain = twelve.filter((c) => !isJack(c));
      const dealer = i % 2 === 0;
      const values = plain.flatMap((a, n) =>
        plain.slice(n + 1).map((b) => {
          const value = pairValue(toMask(twelve), a, b, dealer);
          expect(pairValue(toMask(twelve), b, a, dealer)).toBeCloseTo(value, 9);
          return { pair: names([a, b]), value };
        }),
      );
      const picked = names(fromMask(quickPush(toMask(twelve), dealer)));
      const top = Math.max(...values.map((x) => x.value));
      expect(values.find((x) => x.pair === picked)?.value, `twelve ${names(twelve)}`).toBeCloseTo(top, 9);
    }
  });
});

describe('time', () => {
  it('ends after a few layouts when somebody is in a hurry', () => {
    const v = view(looked(ramschDeal(9, 'push')));
    for (const settings of [RAMSCH_CLUB, RAMSCH_MASTER]) {
      const steps = pushSteps(v, { ...settings, budget: PATIENT.budget }, rng(1), { hurry: true });
      let n = 0;
      while (!steps.next().done) n++;
      expect(n).toBe(settings.atLeast);
    }
    expect(finish(pushSteps(v, { ...RAMSCH_MASTER, budget: 0 })).options.length).toBeGreaterThan(20);
  });
});
