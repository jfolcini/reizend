import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  applyBid,
  BIDS,
  type BidAction,
  type BidState,
  forehand,
  highestBidOf,
  legalBidActions,
  middlehand,
  minimumCall,
  nextSeat,
  positionOf,
  prevSeat,
  rearhand,
  type Seat,
  startBidding,
} from '../../src/engine/index.ts';
import { complaint, frozen, SEATS, seats } from './arbitraries.ts';
import { forAll, forEvery, shown } from './property.ts';

interface Auction {
  dealer: Seat;
  /** `states[i]` is the auction after `i` words; the last one is over, unless it was cut short. */
  states: readonly BidState[];
  end: BidState;
}

/** Everybody says something that is allowed: a pass, the next number, sometimes a much higher one. */
const auctions = (): fc.Arbitrary<Auction> =>
  fc
    .tuple(seats(), fc.array(fc.nat({ max: 999 }), { maxLength: 40, size: 'max' }))
    .map(([dealer, choices]) => {
      const states = [startBidding(dealer)];
      for (const n of choices) {
        const b = states.at(-1)!;
        if (b.stage === 'done') break;
        const all = everyWord(b, dealer).filter((a) => a.type !== 'pass');
        const [next] = all;
        // 0 is a pass, most other numbers are the next bid or a yes, and one in eight is any bid at all.
        states.push(
          applyBid(b, n % 3 === 0 || !next ? PASS : n % 8 === 7 ? all[n % all.length]! : next, dealer),
        );
      }
      return shown(
        { dealer, states, end: states.at(-1)! },
        (a) => `dealer ${dealer}: ${a.end.history.map((e) => `${e.seat} ${e.kind} ${e.value}`).join(', ')}`,
      );
    });
const over = (): fc.Arbitrary<Auction> => auctions().filter((a) => a.end.stage === 'done');

const PASS: BidAction = { type: 'pass' };
const HOLD: BidAction = { type: 'hold' };
/** Every number somebody might come up with, the impossible ones included, and the two other words. */
const WORDS: readonly BidAction[] = [
  ...[-18, 0, 17.5, Number.NaN, ...Array.from({ length: 270 }, (_, i) => i + 1)].map(
    (value): BidAction => ({ type: 'bid', value }),
  ),
  HOLD,
  PASS,
];

/** The rules of the auction as they are explained to a beginner. */
function may(b: BidState, a: BidAction, dealer: Seat): boolean {
  if (b.stage === 'done') return false;
  if (a.type === 'pass') return true;
  const listening = b.stage !== 'fore-alone' && b.turn === b.listener;
  if (a.type === 'hold') return listening;
  // Both others have passed without a number: forehand may have the game, for 18 and nothing else.
  if (b.stage === 'fore-alone') return b.turn === forehand(dealer) && a.value === 18;
  return !listening && BIDS.includes(a.value) && a.value > b.value;
}
const everyWord = (b: BidState, dealer: Seat): BidAction[] => WORDS.filter((a) => may(b, a, dealer));

describe('the seats', () => {
  forEvery('go round the table: forehand, middlehand, rearhand', SEATS, (dealer) => {
    expect(
      [forehand(dealer), middlehand(dealer), rearhand(dealer)].map((s) => positionOf(s, dealer)),
    ).toEqual(['forehand', 'middlehand', 'rearhand']);
    expect(nextSeat(rearhand(dealer))).toBe(forehand(dealer));
    expect(nextSeat(forehand(dealer))).toBe(middlehand(dealer));
    expect(prevSeat(nextSeat(dealer))).toBe(dealer);
  });
});

describe('an auction', () => {
  it('ends even if nobody ever wants to pass', () => {
    let b = startBidding(0);
    let words = 0;
    while (b.stage !== 'done') {
      b = applyBid(b, everyWord(b, 0)[0]!, 0);
      words++;
    }
    // Every number is said and held once, then there is none left for the caller, nor for rearhand.
    expect(words).toBe(2 * BIDS.length + 2);
    expect(b).toMatchObject({ winner: forehand(0), value: 264 });
  });

  forAll(
    'accepts exactly the words that the rules allow, and is not changed by any other',
    [auctions()],
    ({ dealer, states }) => {
      for (const b of states) {
        frozen(b);
        for (const a of WORDS) {
          const refused = complaint(() => applyBid(b, a, dealer)) !== null;
          expect({ ...a, refused }).toEqual({ ...a, refused: !may(b, a, dealer) });
        }
      }
    },
  );

  forAll('offers the lowest number, or yes, and always a way out', [auctions()], ({ dealer, states }) => {
    for (const b of states) {
      const all = legalBidActions(b);
      if (b.stage === 'done') expect(all).toEqual([]);
      else expect(all).toEqual([everyWord(b, dealer).find((a) => a.type !== 'pass'), PASS].filter(Boolean));
    }
  });

  forAll('is about rising numbers, each of them held or refused before the next', [auctions()], ({ end }) => {
    const bids = end.history.filter((e) => e.kind === 'bid').map((e) => e.value);
    expect(bids).toEqual([...new Set(bids)].sort((a, b) => a - b));
    end.history.forEach((e, i) => {
      const last = end.history.slice(0, i).findLast((x) => x.kind === 'bid');
      if (e.kind === 'hold') expect(e.value).toBe(last?.value);
      if (e.kind === 'pass') expect(e.value).toBe(last?.value ?? 0);
    });
  });

  forAll('never hears again from somebody who has passed', [auctions()], ({ end }) => {
    end.history.forEach((e, i) => {
      if (e.kind === 'pass') expect(end.history.slice(i + 1).map((x) => x.seat)).not.toContain(e.seat);
    });
  });

  forAll('goes to the player who has gone highest, for that number', [over()], ({ end }) => {
    const { winner, value } = end;
    if (winner === null) {
      expect(end.history.every((e) => e.kind === 'pass')).toBe(true);
      expect(new Set(end.history.map((e) => e.seat)).size).toBe(3);
      return;
    }
    expect(highestBidOf(end, winner)).toBe(value);
    for (const s of SEATS) if (s !== winner) expect(highestBidOf(end, s)).toBeLessThanOrEqual(value);
    // The others have passed, both of them.
    expect(new Set(end.history.filter((e) => e.kind === 'pass').map((e) => e.seat))).toEqual(
      new Set(SEATS.filter((s) => s !== winner)),
    );
  });

  forAll('gives forehand the last word if nobody has said a number', [auctions()], ({ dealer, states }) => {
    for (const b of states) {
      const silent = b.history.length === 2 && b.history.every((e) => e.kind === 'pass') && b.value === 0;
      expect(b.stage === 'fore-alone').toBe(silent);
      if (silent) expect(b.turn).toBe(forehand(dealer));
    }
  });

  forAll(
    'starts between middlehand and forehand, and rearhand waits for the survivor',
    [auctions()],
    ({ dealer, states }) => {
      for (const b of states) {
        const first = b.history.findIndex((e) => e.kind === 'pass');
        const duel = b.history.slice(0, first < 0 ? undefined : first + 1);
        expect(duel.map((e) => e.seat)).not.toContain(rearhand(dealer));
        if (b.stage === 'middle-vs-fore')
          expect([b.caller, b.listener]).toEqual([middlehand(dealer), forehand(dealer)]);
        if (b.stage === 'rear-vs-survivor') {
          expect(b.caller).toBe(rearhand(dealer));
          expect(b.listener).not.toBe(b.history[first]!.seat);
        }
      }
    },
  );

  forAll('knows the next number until there is none', [auctions()], ({ states }) => {
    for (const b of states) expect(minimumCall(b)).toBe(BIDS.find((x) => x > b.value) ?? null);
  });
});
