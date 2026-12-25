import * as fc from 'fast-check';
import { describe, expect } from 'vitest';
import { adviseBid } from '../../src/ai/bidding.ts';
import { simpleBid, simpleDeclare } from '../../src/ai/simple.ts';
import type { PlayAdvice } from '../../src/ai/types.ts';
import { reviewBid } from '../../src/app/play/review.ts';
import {
  type CoachNote,
  explainBid,
  explainDeclare,
  explainPlay,
  explainSkat,
  type MoveReview,
  reviewDeclare,
  reviewPlay,
  situation,
  summarize,
} from '../../src/coach/index.ts';
import { after, mustHold, type Pos, read, sameCard, worlds } from '../../src/coach/read.ts';
import {
  type Card,
  type Contract,
  cardText,
  contract,
  type GameState,
  type Lead,
  leadOf,
  legalBidActions,
  legalCards,
  popcount,
  type Seat,
  toAct,
  type View,
  viewOf,
  winningIndex,
} from '../../src/engine/index.ts';
import { DECLARED, frozen, lookalikes, type Played, pairsOf, played, SEATS } from './arbitraries.ts';
import { forAll } from './property.ts';

/** Games with a declarer, half of them played sensibly, half at random. */
const alone = (stop: 'anywhere' | 'play' | 'end'): fc.Arbitrary<Played> =>
  fc.boolean().chain((sense) => played({ auction: 'alone', stop, sense, jumps: false }));
/** One moment of such a game at which `phase` is on. */
const moment = (phase: GameState['phase']): fc.Arbitrary<GameState> =>
  fc
    .tuple(alone('end'), fc.nat())
    .map(([{ states }, n]) => {
      const all = states.filter((g) => g.phase === phase);
      return all[n % Math.max(1, all.length)]!;
    })
    .filter(Boolean);
const mine = (g: GameState): View => frozen(viewOf(g, toAct(g)!));
const names = fc.constantFrom(undefined, ['you', 'Renate', 'Jupp'] as const);

/** A simulation that has come to any result at all: chances, points and the number of layouts are made up. */
const numbers = fc.record(
  {
    results: fc.array(
      fc.record(
        {
          win: fc.oneof(fc.constantFrom(0, 0.5, 1), fc.double({ min: 0, max: 1, noNaN: true })),
          points: fc.integer({ min: 0, max: 120 }),
        },
        { noNullPrototype: true },
      ),
      { minLength: 12, maxLength: 12 },
    ),
    samples: fc.constantFrom(0, 1, 4, 20, 90),
  },
  { noNullPrototype: true },
);
const adviceFor = (
  v: View,
  { results, samples }: { results: { win: number; points: number }[]; samples: number },
): PlayAdvice => ({
  options: legalCards(v.hand, v.trick, v.contract!.game)
    .map((card, i) => ({ card, ...results[i]!, score: results[i]!.win }))
    .sort((a, b) => b.score - a.score),
  samples,
});

/** What no sentence of the coach may look like. */
const FLAWS: readonly [flaw: string, pattern: RegExp][] = [
  ['a hole', /undefined|NaN|null\b|\[object|Infinity/],
  ['odd spacing or punctuation', / {2}|\s[.,:;?]|\.\.|,,|!|—|–/],
  ['a lower-case start', /^[a-z]/],
  ['a wrong plural', /\b(one|1) (trumps|points|cards|jacks|tricks|hearts|spades|clubs|diamonds)\b/i],
  ['a guess about somebody’s sex', /\b(he|him|his|she|her|hers)\b/i],
];
function clean(texts: readonly string[]): void {
  for (const text of texts) {
    const flaw = text === '' ? 'nothing' : FLAWS.find(([, pattern]) => pattern.test(text))?.[0];
    if (flaw) throw new Error(`${flaw} in "${text}"`);
    if ((text.match(/\*\*/g) ?? []).length % 2 > 0) throw new Error(`open emphasis in "${text}"`);
  }
}
function cleanNote(note: CoachNote): void {
  clean([note.headline, ...note.reasons.map((r) => r.text), ...note.thinking]);
  expect(note.reasons.length).toBeLessThanOrEqual(4);
  expect(note.thinking.length).toBeLessThanOrEqual(5);
}

describe('the coach', () => {
  forAll(
    'names two to six facts about any position, in whole sentences',
    [alone('anywhere'), fc.constantFrom<Seat>(...SEATS), names],
    ({ game }, seat, called) => {
      fc.pre(game.phase !== 'done');
      const facts = situation(frozen(viewOf(game, seat)), called);
      clean(facts);
      expect(facts.length).toBeGreaterThanOrEqual(2);
      expect(facts.length).toBeLessThanOrEqual(6);
    },
  );

  forAll(
    'explains any card that comes out on top, and names it first',
    [alone('play'), numbers, names],
    ({ game }, made, called) => {
      const v = mine(game);
      const advice = adviceFor(v, made);
      const note = explainPlay(v, advice, called);
      cleanNote(note);
      const p = read(v);
      const best = advice.options[0]!.card;
      expect(p.legal.some((c) => sameCard(p, c, best) && note.headline.includes(cardText(c)))).toBe(true);
    },
    { runs: 80 },
  );

  forAll(
    'has a verdict on every card, praises the best one, and says first what was better',
    [alone('play'), numbers, names],
    ({ game }, made, called) => {
      const v = mine(game);
      const advice = adviceFor(v, made);
      for (const { card } of advice.options) {
        const r = reviewPlay(v, card, advice, called);
        clean([r.text, ...r.reasons.map((x) => x.text)]);
        expect(r.lost >= 0 && r.lost <= 1 && r.lostPoints >= 0).toBe(true);
        if (card === advice.options[0]!.card) expect(r.verdict).toBe('best');
        if (!['best', 'good'].includes(r.verdict)) expect(r.text.slice(0, 60)).toContain(cardText(r.better!));
        if (advice.samples === 0) expect(r.verdict).not.toBe('blunder');
      }
    },
    { runs: 50 },
  );

  forAll(
    'has something to say about every bid, and a verdict on every answer',
    [moment('bidding'), names],
    (g, called) => {
      const v = mine(g);
      for (const advice of [simpleBid(v), adviseBid(v)]) {
        cleanNote(explainBid(v, advice, called));
        for (const a of legalBidActions(v.bidding)) clean([reviewBid(v, a, advice).text]);
      }
    },
    { runs: 60 },
  );

  forAll(
    'explains the skat and any declaration that is possible, and judges the one that was made',
    [moment('declare'), fc.nat(), fc.nat(), names],
    (g, n, k, called) => {
      const v = mine(g);
      const advice = { options: simpleDeclare(v) };
      cleanNote(explainDeclare(v, advice, called));
      const pairs = pairsOf(v.hand);
      const c: Contract = contract(DECLARED[k % DECLARED.length]!);
      const r = reviewDeclare(v, { contract: c, discard: pairs[n % pairs.length]! }, advice);
      clean([r.text, ...r.reasons.map((x) => x.text)]);
      const best = advice.options[0]!;
      expect(reviewDeclare(v, { contract: best.contract, discard: best.discard }, advice).verdict).toBe(
        'best',
      );
      cleanNote(
        explainSkat(
          { ...v, phase: 'skat', hand: v.hand.slice(0, 10) },
          { pickup: true, hand: null, pickupExpected: 20 },
        ),
      );
    },
  );
});

describe('what the coach calls certain', () => {
  /** Every way the trick can end from here with the cards that are really there. */
  function* endings(g: GameState, trick: readonly Card[]): Generator<Seat> {
    if (trick.length === 3) {
      yield ((g.leader + winningIndex(trick, g.contract!.game)) % 3) as Seat;
      return;
    }
    const seat = ((g.leader + trick.length) % 3) as Seat;
    for (const c of legalCards(g.hands[seat], trick, g.contract!.game)) yield* endings(g, [...trick, c]);
  }
  const sure = (g: GameState, p: Pos): void => {
    for (const c of p.legal) {
      const a = after(p, c);
      if (!a.sure && !a.lost) continue;
      for (const winner of endings(g, [...g.trick, c])) expect((winner === p.decl) === p.solo).toBe(a.sure);
    }
  };

  forAll(
    'holds in every deal that looks the same to this player',
    [lookalikes(alone('play'))],
    ({ real, other }) => {
      const seat = toAct(real.game)!;
      const p = read(viewOf(real.game, seat));
      sure(real.game, p);
      if (toAct(other.game) === seat && other !== real) sure(other.game, read(viewOf(other.game, seat)));
    },
    { runs: 200 },
  );

  forAll(
    'includes a suit that somebody must hold only if they do hold it',
    [alone('play')],
    ({ game }) => {
      const p = read(viewOf(game, toAct(game)!));
      for (const s of SEATS)
        for (const lead of [0, 1, 2, 3, 4] as Lead[])
          if (s !== p.me && mustHold(p, s, lead))
            expect(game.hands[s].some((c) => leadOf(c, p.game) === lead)).toBe(true);
    },
    { runs: 200 },
  );

  forAll(
    'is worked out from layouts in which everybody holds as many cards as they do',
    [alone('play')],
    ({ game }) => {
      const p = read(viewOf(game, toAct(game)!));
      for (const w of worlds(p, 40)) for (const s of SEATS) expect(popcount(w[s])).toBe(game.hands[s].length);
    },
    { runs: 60 },
  );
});

describe('the summary of a deal', () => {
  const verdicts = fc.constantFrom<MoveReview['verdict']>('best', 'good', 'slip', 'mistake', 'blunder');
  const review = fc.record(
    {
      verdict: verdicts,
      lost: fc.double({ min: 0, max: 1, noNaN: true }),
      lostPoints: fc.nat({ max: 30 }),
      text: fc.constant('…'),
      reasons: fc.constant<MoveReview['reasons']>([]),
      broke: fc.array(
        fc.constantFrom('no-trump-lead', 'smear', 'ten-small', 'second-hand-high', 'no such rule'),
        { maxLength: 3 },
      ),
    },
    { noNullPrototype: true },
  );
  forAll(
    'counts every card once, and names two habits at most',
    [fc.array(review, { maxLength: 12 })],
    (reviews) => {
      const s = summarize(reviews);
      const counted = Object.values(s.counts).reduce((a, b) => a + b, 0);
      expect(counted).toBe(reviews.length);
      expect(s.habits.length).toBeLessThanOrEqual(2);
      clean([s.headline]);
    },
  );
});
