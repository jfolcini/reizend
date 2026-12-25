/** The result on the beer mat, and the words around it: names in a row, German headlines with English, what no card shows. */
import { renderToString } from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import { endOf } from '../src/app/play/events.ts';
import { namesOf } from '../src/app/play/people.ts';
import { RamschMat } from '../src/app/play/RamschMat.tsx';
import { Review } from '../src/app/play/Review.tsx';
import { mistakeInWords } from '../src/app/play/review.ts';
import type { Advice, Deal, Move } from '../src/app/play/state.ts';
import type { Table } from '../src/app/play/table.ts';
import type { MoveReview } from '../src/coach/index.ts';
import {
  apply,
  type GameState,
  legalActions,
  newGame,
  PUB_RULES,
  type RamschResult,
  type Seat,
} from '../src/engine/index.ts';
import { rig, simple } from './helpers/table-rig.ts';

const text = (html: string): string =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Everybody passes, and everybody plays the first card that is allowed. */
function ramsch(seed = 5): GameState {
  let g = newGame(seed, 1, undefined, PUB_RULES);
  for (const type of ['pass', 'pass', 'pass'] as const) g = apply(g, { type });
  while (g.phase !== 'done') g = apply(g, legalActions(g)[0]!);
  return g;
}
const mat = (g: GameState, r: RamschResult): string =>
  text(renderToString(<RamschMat g={g} r={r} faces={null} talk={null} note={null} />));

describe('names in a row', () => {
  it('put the learner last and in small letters, unless he stands alone', () => {
    expect(namesOf([0])).toBe('You');
    expect(namesOf([1])).toBe('Renate');
    expect(namesOf([0, 2])).toBe('Jupp and you');
    expect(namesOf([1, 2])).toBe('Renate and Jupp');
  });
});

describe('the result of a Ramsch', () => {
  const g = ramsch();
  const r = g.ramsch!.result!;

  it('says in English what the big German word means', () => {
    expect(mat(g, { ...r, losers: [1] })).toMatch(/^Davongekommen you got away with it/);
    expect(mat(g, { ...r, losers: [0] })).toMatch(/^Verloren lost: you pay/);
    expect(mat(g, { ...r, march: 2, losers: [] })).toMatch(/^Durchmarsch every trick for one player/);
  });

  it('names the two cards in the skat and their points', () => {
    const last = g.tricks.at(-1)!.winner;
    expect(mat(g, r)).toMatch(
      new RegExp(
        `${last === 0 ? 'You have' : '(Renate|Jupp) has'} taken the last trick( Stich ,|,) and the skat with it: `,
      ),
    );
    expect(mat(g, r)).toMatch(/with it: \w+ \w+ , \d+ points\./);
  });

  it('explains why no points are not enough for a Jungfrau', () => {
    const none: RamschResult = { ...r, points: [0, 70, 50], losers: [1], virgins: [], march: null };
    expect(mat(g, none)).toMatch(/You have no points, but a trick( Stich ,|,) so you were no Jungfrau \./);
    expect(mat(g, { ...none, virgins: [0] })).not.toContain('so you were no');
  });

  it('says who pays, also when it is you and somebody else', () => {
    const both: RamschResult = { ...r, points: [50, 20, 50], losers: [0, 2], march: null };
    expect(mat(g, both)).toContain('Jupp and you have, level at the top. Both pay.');
    expect(endOf({ ...g, ramsch: { ...g.ramsch!, result: both } })).toBe(
      'Jupp and you have the most points, 50, and pay.',
    );
  });
});

describe('mistakes that no card shows', () => {
  const review = (verdict: MoveReview['verdict']): MoveReview => ({
    verdict,
    lost: 0,
    lostPoints: 0,
    text: '',
    reasons: [],
  });
  const g = ramsch();
  const deal = (...moves: Partial<Move>[]): Deal =>
    ({
      moves: moves.map((m, id) => ({ id, at: id, advice: null, review: null, ...m })),
      chance: null,
    }) as never;

  it('are named by what was decided', () => {
    expect(mistakeInWords(deal({ action: { type: 're' }, review: review('mistake') }), g)).toBe(
      'The *Re* was a mistake.',
    );
    expect(mistakeInWords(deal({ action: { type: 'bid', value: 20 }, review: review('blunder') }), g)).toBe(
      'The bidding was a mistake.',
    );
    expect(mistakeInWords(deal({ action: { type: 'shove' }, review: review('mistake') }), g)).toBe(
      'Handing it on unseen was a mistake.',
    );
  });

  it('are not made up: a slip is none, and a card speaks for itself', () => {
    expect(mistakeInWords(deal({ action: { type: 're' }, review: review('slip') }), g)).toBe('');
    expect(mistakeInWords(deal({ action: { type: 'play', card: 3 }, review: review('mistake') }), g)).toBe(
      '',
    );
    expect(mistakeInWords(deal(), g)).toBe('');
  });
});

describe('a pass in the review', () => {
  /** Plays the words given and reads what the review says about the learner's. */
  const passed = (dealer: Seat, ...words: Parameters<Table['act']>[0][]): string => {
    const base = newGame(3, dealer, undefined, PUB_RULES);
    let g = base;
    const moves: Move[] = [];
    words.forEach((action, at) => {
      if (g.bidding.turn === 0)
        moves.push({ id: at, at, action, advice: null as Advice | null, review: null });
      g = apply(g, action);
    });
    const d = { base, log: words, moves, heard: [], chance: null } as unknown as Deal;
    const { table } = rig(1);
    return text(renderToString(<Review table={table} ai={simple as never} g={g} d={d} />));
  };

  it('tells a number that was refused from one that was not said', () => {
    // Dealer 2: the learner is forehand and answers.
    expect(passed(2, { type: 'bid', value: 18 }, { type: 'pass' })).toContain('You passed at 18');
    // Dealer 1: the learner is rearhand and would have had to say the next number.
    expect(
      passed(1, { type: 'bid', value: 18 }, { type: 'hold' }, { type: 'pass' }, { type: 'pass' }),
    ).toMatch(/You passed, (Renate|Jupp) had 18/);
  });
});
