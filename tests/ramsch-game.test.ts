/** The annotated Ramsch: sound play by all three, and every number in the comments. */
import { describe, expect, it } from 'vitest';
import { adviseBid } from '../src/ai/bidding.ts';
import { adviseRamsch } from '../src/ai/ramschPlay.ts';
import { OUT_IN_TIME } from '../src/content/games/ramsch.ts';
import { parseActions, replay, startOf } from '../src/content/walkthrough.ts';
import {
  apply,
  cardText,
  type GameState,
  parseCards,
  type Seat,
  seatTally,
  sumPoints,
  toAct,
  viewOf,
} from '../src/engine/index.ts';

const SEATS: readonly Seat[] = [0, 1, 2];
const states = replay(OUT_IN_TIME);
const stepWith = (text: string): number => {
  const i = OUT_IN_TIME.steps.findIndex((s) => s.text.includes(text));
  expect(i, text).toBeGreaterThanOrEqual(0);
  return i;
};
/** Points of all three after the step whose comment contains this text. */
const pointsAfter = (text: string): readonly number[] => seatTally(states[stepWith(text) + 1]!.tricks).points;

describe('out in time', () => {
  it('is a deal that nobody wants to play', () => {
    const g = startOf(OUT_IN_TIME);
    for (const s of SEATS) expect(adviseBid(viewOf(g, s)).limit).toBeLessThan(18);
  });

  it('is played well by everybody: no card costs more than a few points', () => {
    let g = startOf(OUT_IN_TIME);
    for (const step of OUT_IN_TIME.steps)
      for (const a of step.do ? parseActions(step.do) : []) {
        if (a.type === 'play' && g.hands[toAct(g)!].length > 1) {
          const { options } = adviseRamsch(viewOf(g, toAct(g)!), {
            layouts: 150,
            budget: 60_000,
            atLeast: 150,
            deals: 1500,
          });
          const cost = options[0]!.score - options.find((o) => o.card === a.card)!.score;
          expect(cost, `trick ${g.tricks.length + 1}: ${cardText(a.card)}`).toBeLessThan(9);
        }
        g = apply(g, a);
      }
    expect(g.phase).toBe('done');
  });

  it('asks three questions, and the marked answers are the good ones', () => {
    const asked = OUT_IN_TIME.steps.flatMap((s, i) => (s.ask ? [{ ask: s.ask, before: states[i]! }] : []));
    expect(asked).toHaveLength(3);
    for (const { ask, before } of asked) {
      const { options } = adviseRamsch(viewOf(before, 0), {
        layouts: 400,
        budget: 60_000,
        atLeast: 400,
        deals: 4000,
      });
      const cost = (text: string): number => {
        const card = parseCards(
          text
            .match(/[♦♥♠♣](?:10|[789JQKA])/)![0]
            .replace(/[♦♥♠♣]/, (x) => ({ '♦': 'D', '♥': 'H', '♠': 'S', '♣': 'C' })[x]!),
        )[0]!;
        return options[0]!.score - options.find((o) => o.card === card)!.score;
      };
      for (const o of ask.options) {
        if (o.right) expect(cost(o.text), o.text).toBeLessThan(3);
        else expect(cost(o.text), o.text).toBeGreaterThan(o.fine ? 2 : 8);
      }
    }
  });

  it('counts right', () => {
    expect(pointsAfter('Seven points for you')).toEqual([7, 0, 0]);
    expect(pointsAfter('Ten points over there')).toEqual([7, 10, 0]);
    expect(pointsAfter('That makes 35')).toEqual([7, 35, 0]);
    expect(pointsAfter('49 in all')).toEqual([13, 49, 0]);
    expect(pointsAfter('three points instead of six')).toEqual([16, 49, 0]);
    expect(pointsAfter('25 points')).toEqual([16, 74, 0]);
    // The ace of clubs on 21 points would have been the 39th.
    expect(7 + 21 + 11).toBe(39);
    // With 16 points the ace can bring 33 at most: itself and two more aces.
    expect(16 + 3 * 11).toBe(49);
    const end = states.at(-1)!;
    expect(sumPoints(end.skat)).toBe(5);
    expect(end.ramsch?.result).toMatchObject({
      points: [16, 104, 0],
      losers: [1],
      virgins: [2],
      scores: [0, -208, 0],
    });
  });

  it('says only what everybody at the table can know', () => {
    // Three tricks to go: all spades but the queen are gone, and one club is out.
    const g: GameState = states[stepWith('it decides the deal')]!;
    const gone = new Set(g.tricks.flatMap((t) => t.cards));
    expect(parseCards('SA S10 SK S9 S8 S7').every((c) => gone.has(c))).toBe(true);
    expect(parseCards('C10 CK C9 C8 C7').every((c) => gone.has(c))).toBe(true);
    expect(gone.has(parseCards('CQ')[0]!)).toBe(false);
  });
});
