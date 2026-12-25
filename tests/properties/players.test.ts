import * as fc from 'fast-check';
import { describe, expect } from 'vitest';
import { DirectAi } from '../../src/ai/direct.ts';
import type { PlayAdvice, Strength } from '../../src/ai/types.ts';
import {
  BIDS,
  contract,
  type GameState,
  gameValue,
  legalCards,
  NULL,
  type Seat,
  toAct,
  type View,
  viewOf,
  whyNotDeclare,
  whyNotPush,
} from '../../src/engine/index.ts';
import { DECLARED, frozen, type Played, played, SEATS } from './arbitraries.ts';
import { forAll } from './property.ts';
import { may } from './rulebook.ts';

const strengths = (): fc.Arbitrary<Strength> => fc.constantFrom('beginner', 'club', 'master');

/** The answer of a player who is told to hurry as soon as they take a breath. */
function atOnce<T>(ask: (ai: DirectAi) => Promise<T>): Promise<T> {
  const ai: DirectAi = new DirectAi(async () => ai.hurry());
  return ask(ai);
}

/** Deals played sensibly and deals played at random, half and half. */
const deals = (stop: 'anywhere' | 'play', auction: 'any' | 'alone' = 'any'): fc.Arbitrary<Played> =>
  fc.boolean().chain((sense) => played({ auction, stop, sense, jumps: !sense }));
/** One moment of a deal at which `phase` is on. */
const moment = (
  phase: GameState['phase'],
  auction: 'any' | 'alone' | 'passed' = 'any',
): fc.Arbitrary<GameState> =>
  fc
    .tuple(
      fc.boolean().chain((sense) => played({ auction, sense, jumps: !sense })),
      fc.nat(),
    )
    .map(([{ states }, n]) => {
      const all = states.filter((g) => g.phase === phase);
      return all[n % Math.max(1, all.length)];
    })
    .filter((g): g is GameState => g !== undefined);

const mine = (g: GameState): View => frozen(viewOf(g, toAct(g)!));
const isShare = (x: number): boolean => x >= 0 && x <= 1;
const falling = (xs: readonly number[]): boolean => xs.every((x, i) => i === 0 || x <= xs[i - 1]!);

describe('a computer player', () => {
  forAll(
    'does something that the rules allow, in every phase and at every strength',
    [deals('anywhere'), strengths()],
    async ({ game }, strength) => {
      fc.pre(toAct(game) !== null);
      const a = await atOnce((ai) => ai.act(mine(game), strength));
      if (!may(game, a)) throw new Error(`${strength}: ${JSON.stringify(a)}`);
    },
    { runs: 120 },
  );

  forAll(
    'has an opinion on every card that may be played, and on no other, the best one first',
    [deals('play'), strengths()],
    async ({ game }, strength) => {
      const v = mine(game);
      const { options, samples }: PlayAdvice = await atOnce((ai) => ai.play(v, strength));
      const legal = legalCards(v.hand, v.trick, v.contract!.game);
      expect(options.map((o) => o.card).sort((a, b) => a - b)).toEqual([...legal].sort((a, b) => a - b));
      expect(falling(options.map((o) => o.score))).toBe(true);
      for (const o of options) {
        expect(isShare(o.win) && isShare(o.chance ?? 0)).toBe(true);
        expect(o.points >= 0 && o.points <= 120).toBe(true);
      }
      expect(samples).toBeGreaterThanOrEqual(0);
    },
  );

  forAll(
    'has an outlook for every game when bidding, and a limit that can be bid',
    [moment('bidding'), strengths()],
    async (g, strength) => {
      const v = mine(g);
      const { limit, games } = await atOnce((ai) => ai.bid(v, strength));
      expect(limit === 0 || BIDS.includes(limit)).toBe(true);
      expect(new Set(games.map((x) => x.game))).toEqual(new Set(DECLARED));
      expect(games).toHaveLength(DECLARED.length);
      for (const x of games) {
        expect(isShare(x.win)).toBe(true);
        expect(x.limit === 0 || BIDS.includes(x.limit)).toBe(true);
        if (x.game === NULL) expect([23, 46]).toContain(x.value);
        else expect(x.value).toBe(gameValue(v.hand, contract(x.game)).value);
      }
    },
    { runs: 60 },
  );

  forAll(
    'takes the skat or names a hand game that the bid allows',
    [moment('skat', 'alone'), strengths()],
    async (g, strength) => {
      const advice = await atOnce((ai) => ai.skat(mine(g), strength));
      expect(Number.isFinite(advice.pickupExpected)).toBe(true);
      if (!advice.hand) return expect(advice.pickup).toBe(true);
      const { contract: c, discard, win, value } = advice.hand;
      expect([whyNotDeclare(g, c), discard]).toEqual([null, null]);
      expect(isShare(win) && value > 0).toBe(true);
    },
    { runs: 30 },
  );

  forAll(
    'finds something to declare on any twelve cards and after any bid, the best first',
    [moment('declare', 'alone'), strengths()],
    async (g, strength) => {
      const { options } = await atOnce((ai) => ai.declare(mine(g), strength));
      expect(options.length).toBeGreaterThan(0);
      const [first, second] = options;
      expect(falling(options.slice(1).map((o) => o.expected))).toBe(true);
      // The best first, except for a hidden Null before an open one that is hardly better.
      if (second && second.expected > first!.expected)
        expect([first!.contract.game, first!.contract.ouvert, second.contract.ouvert]).toEqual([
          NULL,
          false,
          true,
        ]);
      for (const o of options) {
        expect(whyNotDeclare(g, o.contract, o.discard ?? undefined)).toBeNull();
        expect(isShare(o.win)).toBe(true);
        expect(o.value).toBe(gameValue(g.hands[g.declarer!], o.contract).value);
      }
    },
    { runs: 40 },
  );

  forAll(
    'hands on two plain cards before a Ramsch, once the skat has been looked at',
    [moment('push', 'passed'), strengths()],
    async (g, strength) => {
      const v = mine(g);
      const { options } = await atOnce((ai) => ai.push(v, strength));
      expect(options.length > 0).toBe(v.hand.length === 12);
      for (const o of options) {
        expect(whyNotPush(v.hand, o.cards)).toBeNull();
        expect(isShare(o.win) && Number.isFinite(o.expected)).toBe(true);
      }
    },
    { runs: 40 },
  );

  forAll(
    'weighs a Kontra or a Re with chances that are chances',
    [deals('play', 'alone'), fc.constantFrom<Seat>(...SEATS), strengths()],
    async ({ game }, seat, strength) => {
      const advice = await atOnce((ai) => ai.kontra(frozen(viewOf(game, seat)), strength));
      expect(isShare(advice.declarerWins) && isShare(advice.even)).toBe(true);
      expect(typeof advice.say).toBe('boolean');
    },
    { runs: 40 },
  );
});
