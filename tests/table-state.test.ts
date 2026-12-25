/** The small questions that the table asks itself (src/app/play/state.ts). */
import { describe, expect, it } from 'vitest';
import {
  type Advice,
  actionCode,
  adviceAction,
  callsOf,
  passedOut,
  replayLog,
  restarted,
  skipping,
  turned,
} from '../src/app/play/state.ts';
import {
  type Action,
  contract,
  GRAND,
  type HouseRules,
  newGame,
  type Pair,
  parseCard,
  parseCards,
} from '../src/engine/index.ts';

const pair = (text: string): Pair => {
  const [a, b] = parseCards(text);
  return [a!, b!];
};
const pass: Action = { type: 'pass' };
const bid = (value: number): Action => ({ type: 'bid', value });
const PUB: HouseRules = { kontra: 'anyone', ramsch: 'plain' };
/** The learner is forehand: 1 speaks first, then 2. */
const fresh = newGame(1, 2, undefined, PUB);

describe('the short text for what somebody has done', () => {
  const everything = { hand: true, schneiderAnnounced: true, schwarzAnnounced: true, ouvert: true };
  it.each<[string, Action]>([
    ['b18', bid(18)],
    ['hold', { type: 'hold' }],
    ['CJ', { type: 'play', card: parseCard('CJ') }],
    ['k2', { type: 'kontra', seat: 2 }],
    ['re', { type: 're' }],
    ['p:D7 C9', { type: 'push', cards: pair('C9 D7') }],
    ['d4:D7 C9', { type: 'declare', contract: contract(GRAND), discard: pair('C9 D7') }],
    ['d4h:', { type: 'declare', contract: contract(GRAND, { hand: true }) }],
    ['d4hszo:', { type: 'declare', contract: contract(GRAND, everything) }],
  ])('is %s', (code, action) => {
    expect(actionCode(action)).toBe(code);
  });

  it('does not care which of two cards was put away first', () => {
    const put = (cards: Pair): Action => ({ type: 'declare', contract: contract(GRAND), discard: cards });
    expect(actionCode(put(pair('C9 D7')))).toBe(actionCode(put(pair('D7 C9'))));
  });
});

describe('what the coach would do', () => {
  const listening = replayLog(fresh, [bid(20)]);
  const estimate = { contract: contract(GRAND), discard: pair('D7 D8'), value: 48, win: 0.9, expected: 40 };
  const doubling = { declarerWins: 0.4, even: 0.67, samples: 0 };
  const alone = replayLog(fresh, [
    pass,
    pass,
    bid(18),
    { type: 'declare', contract: contract(GRAND, { hand: true }) },
  ]);
  const against = replayLog(fresh, [
    bid(18),
    pass,
    pass,
    { type: 'declare', contract: contract(GRAND, { hand: true }) },
  ]);

  it.each<[string, Advice, Action | null]>([
    ['says yes up to the limit', { kind: 'bid', data: { limit: 20, games: [] } }, { type: 'hold' }],
    ['passes above it', { kind: 'bid', data: { limit: 18, games: [] } }, pass],
    [
      'picks up the skat',
      { kind: 'skat', data: { pickup: true, hand: estimate, pickupExpected: 20 } },
      { type: 'pickup' },
    ],
    [
      'plays from the hand if that is better',
      { kind: 'skat', data: { pickup: false, hand: estimate, pickupExpected: 20 } },
      { type: 'declare', contract: contract(GRAND) },
    ],
    [
      'picks up the skat if no game from the hand is good enough',
      { kind: 'skat', data: { pickup: false, hand: null, pickupExpected: 20 } },
      { type: 'pickup' },
    ],
    [
      'names the best game and puts two cards away',
      { kind: 'declare', data: { options: [estimate] } },
      { type: 'declare', contract: contract(GRAND), discard: pair('D7 D8') },
    ],
    [
      'names nothing without two cards to put away',
      { kind: 'declare', data: { options: [{ ...estimate, discard: null }] } },
      null,
    ],
    [
      'plays the best card',
      {
        kind: 'play',
        data: { samples: 0, options: [{ card: parseCard('CA'), win: 1, points: 80, score: 1 }] },
      },
      { type: 'play', card: parseCard('CA') },
    ],
    ['has nothing to say without a card', { kind: 'play', data: { samples: 0, options: [] } }, null],
    [
      'looks at the skat before a Ramsch',
      { kind: 'push', data: { look: true, options: [] } },
      { type: 'pickup' },
    ],
    ['or hands it on unseen', { kind: 'push', data: { look: false, options: [] } }, { type: 'shove' }],
    [
      'hands on the two cards that are best gone',
      { kind: 'push', data: { look: true, options: [{ cards: pair('CA SA'), win: 1, expected: 0 }] } },
      { type: 'push', cards: pair('CA SA') },
    ],
    ['keeps quiet if doubling does not pay', { kind: 'kontra', data: { ...doubling, say: false } }, null],
  ])('%s', (_, advice, action) => {
    expect(adviceAction(listening, advice)).toEqual(action);
  });

  it('is Re for a declarer and Kontra for a defender', () => {
    const say: Advice = { kind: 'kontra', data: { ...doubling, say: true } };
    expect(adviceAction(alone, say)).toEqual({ type: 're' });
    expect(adviceAction(against, say)).toEqual({ type: 'kontra', seat: 0 });
  });
});

describe('what stands in the bubbles during the auction', () => {
  const calls = (...log: Action[]) => {
    let n = 0;
    return callsOf(replayLog(fresh, log), () => ++n).map((b) => b?.call?.de ?? null);
  };

  it('is the last word of everybody, each in their own way', () => {
    expect(calls()).toEqual([null, null, null]);
    expect(calls(bid(18))).toEqual([null, 'Achtzehn', null]);
    expect(calls(bid(18), { type: 'hold' }, bid(22))).toEqual(['Ja', 'Zwo', null]);
    expect(calls(bid(18), { type: 'hold' }, pass, pass)).toEqual(['Ja', 'Passe', 'Weg']);
    expect(calls(bid(18), pass)).toEqual(['Weg', 'Achtzehn', null]);
  });

  it('is gone as soon as a game has been named', () => {
    const named: Action = { type: 'declare', contract: contract(GRAND, { hand: true }) };
    expect(calls(pass, pass, bid(18), named)).toEqual([null, null, null]);
  });
});

describe('the same cards once more', () => {
  it('begin with the first word, or with the first card of a Ramsch that was asked for', () => {
    expect(restarted(replayLog(fresh, [bid(18)]))).toEqual(fresh);
    const ramsch = passedOut(fresh);
    expect(ramsch.phase).toBe('play');
    expect(restarted(ramsch)).toEqual(ramsch);
  });

  it('can be played from another chair: everybody moves on, and the dealer with them', () => {
    const next = turned(fresh, 1);
    expect(next.hands).toEqual([fresh.hands[1], fresh.hands[2], fresh.hands[0]]);
    expect([next.dealer, next.skat, next.rules]).toEqual([1, fresh.skat, PUB]);
    expect(turned(turned(fresh, 1), 2)).toEqual(fresh);
  });
});

it('an auction is skipped behind closed doors until the game has been named', () => {
  const deal = { skip: true } as Parameters<typeof skipping>[0]['deal'];
  const named: Action = { type: 'declare', contract: contract(GRAND, { hand: true }) };
  expect(skipping({ deal, game: fresh })).toBe(true);
  expect(skipping({ deal, game: replayLog(fresh, [pass, pass, bid(18)]) })).toBe(true);
  expect(skipping({ deal, game: replayLog(fresh, [pass, pass, bid(18), { type: 'pickup' }]) })).toBe(true);
  expect(skipping({ deal, game: replayLog(fresh, [pass, pass, bid(18), named]) })).toBe(false);
  expect(skipping({ deal: null, game: fresh })).toBe(false);
});
