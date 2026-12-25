/**
 * Every generated question is checked against something that does not share its code: the engine playing the
 * real cards, or brute force over all possibilities.
 */
import { describe, expect, it } from 'vitest';
import { openValues } from '../src/ai/direct.ts';
import { load, moveValues } from '../src/ai/solver.ts';
import { climb, firstStep } from '../src/app/drills/climb.ts';
import { numberChoices, stream, sumChoices } from '../src/app/drills/gen/common.ts';
import { best, type Ending, linesOf, type PlayedTrick, tricksOf } from '../src/app/drills/gen/endgame.ts';
import { attack, isWatertight, nullSuit, waterQuestion } from '../src/app/drills/gen/grand.ts';
import * as herz from '../src/app/drills/gen/herz.ts';
import { addQuestion, blocksOf, legalQuestion } from '../src/app/drills/gen/karo.ts';
import * as kontra from '../src/app/drills/gen/kontra.ts';
import * as kreuz from '../src/app/drills/gen/kreuz.ts';
import { type LastQuestion, lastQuestion, storyOf, whyLast } from '../src/app/drills/gen/last.ts';
import * as ouvert from '../src/app/drills/gen/ouvert.ts';
import { nextDeal, playTricks, turned } from '../src/app/drills/gen/sim.ts';
import { trickToRead } from '../src/app/drills/gen/trick.ts';
import {
  apply,
  BIDS,
  beats,
  type Card,
  cardText,
  contract,
  DECK,
  type Deal,
  type Game,
  type GameState,
  GRAND,
  gameValue,
  isTrump,
  knowledge,
  type Lead,
  leadOf,
  NULL,
  newGame,
  nextBid,
  nullRank,
  parseCards,
  pointsOf,
  RA,
  rankOf,
  rng,
  type Seat,
  SUITS,
  settle,
  shuffled,
  spokenBid,
  strength,
  suitOf,
  sumPoints,
  toAct,
  toMask,
  trumpOrder,
  viewOf,
  winningIndex,
} from '../src/engine/index.ts';

const C = (t: string): Card[] => parseCards(t);
const seeds = (n: number, from = 0): number[] => Array.from({ length: n }, (_, i) => from + i);
const each = (steps: number, n: number, f: (seed: number, step: number) => void): void => {
  for (let step = 1; step <= steps; step++) for (const s of seeds(n)) f(s, step);
};
const sorted = (cs: readonly Card[]): Card[] => [...cs].sort((a, b) => a - b);

/** A game in which seat 0 is about to answer the given cards, built by hand so that the engine can judge. */
function tableWith(hand: readonly Card[], trick: readonly Card[], game: Game): GameState {
  const rest = DECK.filter((c) => !hand.includes(c) && !trick.includes(c));
  const fill = (cs: readonly Card[]): Card[] => [...cs, ...rest.splice(0, 10 - cs.length)];
  const leader = ((3 - trick.length) % 3) as Seat;
  const hands: Deal['hands'] = [fill(hand), [], []];
  trick.forEach((c, i) => {
    hands[(leader + i) % 3] = [c];
  });
  for (const s of [1, 2]) hands[s as Seat] = fill(hands[s as Seat]);
  const g = newGame(0, 0, { hands, skat: [rest[0]!, rest[1]!] });
  return {
    ...g,
    phase: 'play',
    declarer: 0,
    contract: contract(game),
    leader,
    trick: [...trick],
    hands: [
      [...hand],
      hands[1].filter((c) => !trick.includes(c)),
      hands[2].filter((c) => !trick.includes(c)),
    ],
  };
}

describe('the ladder of difficulty', () => {
  it('climbs after four right answers and steps down after two misses', () => {
    let c = { step: 1, run: 0, misses: 0 };
    for (let i = 0; i < 3; i++) c = climb(c, 'right', 3);
    expect(c.step).toBe(1);
    c = climb(c, 'close', 3);
    expect(c).toEqual({ step: 1, run: 3, misses: 0 });
    c = climb(c, 'right', 3);
    expect(c).toEqual({ step: 2, run: 0, misses: 0 });
    c = climb(climb(c, 'wrong', 3), 'right', 3);
    expect(c).toEqual({ step: 2, run: 1, misses: 0 });
    c = climb(climb(c, 'wrong', 3), 'wrong', 3);
    expect(c.step).toBe(1);
    c = climb(climb(c, 'wrong', 3), 'wrong', 3);
    expect(c.step).toBe(1);
    for (let i = 0; i < 40; i++) c = climb(c, 'right', 3);
    expect(c.step).toBe(3);
  });
  it('lets people come back one step below the highest they reached', () => {
    expect([0, 3, 4, 8, 12, 40].map((b) => firstStep(b, 3))).toEqual([1, 1, 1, 2, 2, 2]);
    expect(firstStep(12, 4)).toBe(3);
  });
});

describe('choices', () => {
  it('are different, in order, contain the right number and do not show where it is', () => {
    const place = [0, 0, 0, 0, 0, 0];
    for (const s of seeds(3000)) {
      const r = stream('choices', s);
      const right = 20 + Math.floor(r() * 60);
      const o = sumChoices(right, r, [right + 10, right + 20, right - 10, right - 20]);
      expect(new Set(o).size).toBe(6);
      expect(o).toEqual([...o].sort((a, b) => a - b));
      place[o.indexOf(right)]!++;
      const n = numberChoices(right, r, { n: 5, min: 0, max: 120 });
      expect(new Set(n).size).toBe(5);
      expect(n).toContain(right);
    }
    for (const n of place) expect(n).toBeGreaterThan(350);
  });
});

describe('level 1', () => {
  it('who takes it: the highest trump, or else the highest card of the suit led', () => {
    each(3, 300, (s, step) => {
      const { game, cards } = trickToRead(s, step);
      const inPlay = cards.some((c) => isTrump(c, game))
        ? cards.filter((c) => isTrump(c, game))
        : cards.filter((c) => suitOf(c) === suitOf(cards[0]));
      const top = [...inPlay].sort((a, b) => strength(b, game) - strength(a, game))[0]!;
      expect(cards[winningIndex(cards, game)]).toBe(top);
      const trumps = cards.filter((c) => isTrump(c, game)).length;
      if (step === 1) expect(trumps).toBeLessThanOrEqual(1);
      if (step === 3) expect(game === GRAND || trumps >= 2).toBe(true);
    });
  });

  it('legal cards: exactly those the engine lets you play', () => {
    const kinds = new Set<string>();
    each(3, 400, (s, step) => {
      const q = legalQuestion(s, step);
      kinds.add(q.kind);
      const g = tableWith(q.hand, q.trick, q.game);
      expect(toAct(g)).toBe(0);
      const allowed = q.hand.filter((card) => {
        try {
          apply(g, { type: 'play', card });
          return true;
        } catch {
          return false;
        }
      });
      expect(sorted(q.legal)).toEqual(sorted(allowed));
      expect(q.why.length).toBeGreaterThan(20);
    });
    expect([...kinds].sort()).toEqual(['follow', 'jack-alone', 'jack-apart', 'only-jacks', 'trump', 'void']);
  });

  it('add points: blocks are a partition and add up', () => {
    const worth: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 3, 4: 4, 5: 10, 6: 11, 7: 2 };
    each(4, 400, (s, step) => {
      const q = addQuestion(s, step);
      expect(q.cards).toHaveLength([3, 5, 7, 9][step - 1]!);
      const total = q.cards.reduce((n, c) => n + worth[c % 8]!, 0);
      expect(q.total).toBe(total);
      expect(sorted(q.blocks.flatMap((b) => b.cards))).toEqual(sorted(q.cards));
      expect(q.blocks.reduce((n, b) => n + b.sum, 0)).toBe(total);
      expect(q.options.filter((x) => x === total)).toHaveLength(1);
      expect(new Set(q.options).size).toBe(6);
    });
    expect(blocksOf(C('CA H10 SK DQ CJ S7')).map((b) => b.sum)).toEqual([25, 5, 0]);
    expect(blocksOf(C('CA HA S10 D10 SK')).map((b) => b.sum)).toEqual([25, 21]);
    expect(blocksOf(C('C10 H10 SK DQ')).map((b) => b.sum)).toEqual([20, 7]);
    expect(blocksOf(C('CA SK DQ')).map((b) => b.sum)).toEqual([18]);
    expect(blocksOf(C('C10 SK DQ')).map((b) => b.sum)).toEqual([17]);
  });
});

describe('level 2', () => {
  /** Matadors by the definition, without the engine's loop. */
  const run = (cards: readonly Card[], game: Game): [boolean, number] => {
    const has = trumpOrder(game).map((c) => cards.includes(c));
    const other = has.indexOf(!has[0]);
    return [has[0]!, other < 0 ? has.length : other];
  };

  it('matadors: the hand really has that run', () => {
    each(3, 400, (s, step) => {
      const q = herz.matadorQuestion(s, step);
      expect(new Set(q.hand).size).toBe(10);
      expect(run(q.hand, q.game)).toEqual([q.with, q.count]);
      expect(q.count).toBeLessThanOrEqual(herz.MAX_RUN);
      expect(herz.whyMatadors(q).length).toBeGreaterThan(20);
    });
  });

  it('game value: agrees with a complete settlement of the deal', () => {
    let lost = 0;
    let nulls = 0;
    each(3, 400, (s, step) => {
      const q = herz.valueQuestion(s, step);
      const twelve = [...q.hand, ...q.skat];
      expect(new Set(twelve).size).toBe(12);
      const isNull = q.contract.game === NULL;
      const result = settle(twelve, q.contract, 18, {
        declarerPoints: q.points,
        declarerTricks: isNull ? (q.won ? 0 : 1) : 7,
        defenderTricks: q.schwarz ? 0 : 3,
      });
      expect(result.won).toBe(q.won);
      expect(result.score).toBe(q.answer);
      expect(result.value.spoken).toBe(q.value.spoken);
      expect(q.options.filter((x) => x === q.answer)).toHaveLength(1);
      expect(new Set(q.options).size).toBe(q.options.length);
      expect(q.options.length).toBe(isNull ? 4 : 6);
      if (!q.won) lost++;
      if (isNull) nulls++;
      if (step === 1) expect(q.won && !q.contract.hand && !isNull).toBe(true);
    });
    expect(lost).toBeGreaterThan(50);
    expect(nulls).toBeGreaterThan(20);
  });

  it('spoken numbers: the word fits, and only one number on offer fits', () => {
    each(3, 400, (s, step) => {
      const q = herz.numberQuestion(s, step);
      expect(BIDS).toContain(q.value);
      expect(q.options).toContain(q.value);
      if (q.after !== null) expect(nextBid(q.after)).toBe(q.value);
      else
        for (const o of q.options) if (o !== q.value) expect([spokenBid(o), String(o)]).not.toContain(q.word);
      if (step === 1) expect(q.behind).toBeNull();
      else expect(q.behind!.length).toBeGreaterThan(0);
    });
  });

  it('what a number stands for: the table of the knowledge base, and every game that has this value', () => {
    const names = (v: number): string =>
      herz
        .gamesWorth(v)
        .map((w) => `${'DHSCGN'[w.game]}${w.run}${w.hand ? 'h' : ''}${w.ouvert ? 'o' : ''}`)
        .sort()
        .join(' ');
    // "One step" = with or without 1, and so on.
    const table: Record<number, string> = {
      18: 'D1', 20: 'H1', 22: 'S1', 23: 'N0', 24: 'C1', 27: 'D2', 30: 'H2', 33: 'S2', 35: 'N0h',
      36: 'C2 D3', 40: 'H3', 44: 'S3', 46: 'N0o', 48: 'C3 G1', 59: 'N0ho',
    }; // biome-ignore format: compact table
    for (const [v, t] of Object.entries(table)) expect(names(Number(v)), v).toBe(t);
    for (const v of BIDS.filter((b) => b <= 60))
      for (const w of herz.gamesWorth(v)) {
        if (w.game === NULL) continue;
        // Build a hand "with run" and one "without run" and let the engine value them.
        const order = trumpOrder(w.game);
        expect(gameValue(order.slice(0, w.run), contract(w.game)).value).toBe(v);
        expect(gameValue(order.slice(w.run), contract(w.game)).value).toBe(v);
      }
  });

  it('how high: the last bid the engine still covers, before and after the skat', () => {
    let shrunk = 0;
    let grown = 0;
    each(3, 300, (s, step) => {
      const q = herz.howHighQuestion(s, step);
      const cards = q.skat ? [...q.hand, ...q.skat] : q.hand;
      expect(new Set(cards).size).toBe(q.skat ? 12 : 10);
      const covered = (cs: readonly Card[]): number =>
        Math.max(
          ...BIDS.filter(
            (b) =>
              !settle(cs, q.contract, b, {
                declarerPoints: 70,
                declarerTricks: q.contract.game === NULL ? 0 : 6,
                defenderTricks: 4,
              }).overbid && b <= gameValue(cs, q.contract).value,
          ),
        );
      expect(covered(q.hand)).toBe(q.limit.value);
      expect(covered(cards)).toBe(q.answer);
      expect(q.options).toContain(q.answer);
      if (q.now.value < q.limit.value) shrunk++;
      if (q.now.value > q.limit.value) grown++;
      expect(herz.whyHowHigh(q)).toContain(String(q.answer));
      // "With" never shrinks, "without 1" never shrinks.
      const [w, n] = run(q.hand, q.contract.game === NULL ? 0 : q.contract.game);
      if (q.contract.game !== NULL && !q.skat) {
        const p = herz.shrinkChance(q.hand, q.contract);
        if (w || n === 1) expect(p).toBe(0);
        // Without 2: exactly one of the two missing jacks in the skat, 2 × 20 of 231 skats.
        if (!w && n === 2) expect(p).toBeCloseTo(40 / 231, 10);
      }
    });
    expect(shrunk).toBeGreaterThan(40);
    expect(grown).toBeGreaterThan(20);
  });
});

/** Replays the tricks of a question with all cards known and returns who holds what at the end. */
function follow(
  q: { hand: readonly Card[]; tricks: readonly { leader: Seat; cards: readonly Card[]; winner: Seat }[] },
  game: Game,
): void {
  const mine = q.tricks.flatMap((t) => t.cards.filter((_, i) => (t.leader + i) % 3 === 0));
  for (const c of mine) expect(q.hand).toContain(c);
  let leader: Seat | null = null;
  const seen = new Set<Card>();
  for (const t of q.tricks) {
    if (leader !== null) expect(t.leader).toBe(leader);
    expect((t.leader + winningIndex(t.cards, game)) % 3).toBe(t.winner);
    leader = t.winner;
    for (const c of t.cards) {
      expect(seen.has(c)).toBe(false);
      seen.add(c);
    }
  }
}

describe('simulated deals', () => {
  it('turning the table changes nothing but the seats', () => {
    const r = stream('turn', 1);
    for (let i = 0; i < 60; i++) {
      const g = nextDeal(r, { declarer: [0, 1, 2] });
      for (const by of [1, 2]) {
        const t = turned(g, by);
        const a = playTricks(g, 10).at(-1)!;
        const b = playTricks(t, 10).at(-1)!;
        expect(t.declarer).toBe((g.declarer! + by) % 3);
        expect(b.result?.declarerPoints).toBe(a.result?.declarerPoints);
        expect(b.tricks.map((x) => x.cards)).toEqual(a.tricks.map((x) => x.cards));
        for (const s of [0, 1, 2])
          expect(t.dealt.hands[((s + by) % 3) as Seat]).toEqual(g.dealt.hands[s as Seat]);
      }
    }
  });
});

describe('level 4', () => {
  it('trump countdown: eleven minus what you held minus what the others played', () => {
    each(3, 60, (s, step) => {
      const q = kreuz.countdownQuestion(s, step);
      const { game } = q.contract;
      follow(q, game);
      const own = [...q.hand, ...(q.skat ?? [])].filter((c) => isTrump(c, game)).length;
      const theirs = q.tricks.flatMap((t) =>
        t.cards.filter((c, i) => (t.leader + i) % 3 !== 0 && isTrump(c, game)),
      );
      expect(q.answer).toBe(11 - own - theirs.length);
      expect(q.left).toHaveLength(q.answer);
      for (const c of q.left) {
        expect(isTrump(c, game)).toBe(true);
        expect([...q.hand, ...theirs]).not.toContain(c);
      }
      expect(q.counts).toHaveLength(q.tricks.length + 1);
      expect(kreuz.whyCountdown(q).length).toBeGreaterThan(20);
    });
  });

  it('running points: the tricks of your side, plus the skat if you play alone', () => {
    each(3, 60, (s, step) => {
      const q = kreuz.pointsQuestion(s, step);
      follow(q, q.contract.game);
      const alone = q.declarer === 0;
      const mine = q.tricks.filter((t) => (alone ? t.winner === 0 : t.winner !== q.declarer));
      const sum = mine.reduce((n, t) => n + sumPoints(t.cards), 0) + (alone ? sumPoints(q.skat!) : 0);
      expect(q.answer).toBe(sum);
      expect(mine.length).toBeLessThan(q.tricks.length);
      expect(q.options.filter((x) => x === sum)).toHaveLength(1);
      expect(kreuz.pointsSlip(q, q.answer)).toBeNull();
    });
  });

  it('plan for 61: losers and tricks agree with brute force', () => {
    /** Most tricks a suit can cost if every round they win with one card: try every way to answer. */
    const most = (mine: readonly Card[], theirs: readonly Card[], game: Game): number => {
      if (!mine.length) return 0;
      const [c, ...rest] = mine;
      let top = most(rest, theirs, game);
      for (const t of theirs)
        if (strength(t, game) > strength(c!, game))
          top = Math.max(
            top,
            1 +
              most(
                rest,
                theirs.filter((x) => x !== t),
                game,
              ),
          );
      return top;
    };
    each(3, 80, (s, step) => {
      const q = kreuz.planQuestion(s, step);
      const known = [...q.hand, ...q.skat];
      expect(new Set(known).size).toBe(12);
      const theirs = DECK.filter((c) => !known.includes(c));
      expect(sorted(q.out)).toEqual(sorted(theirs.filter((c) => isTrump(c, q.game))));
      expect(q.safe).toBe(sumPoints(q.skat));
      for (const suit of SUITS) {
        if (suit === q.game) continue;
        const inSuit = (c: Card): boolean => leadOf(c, q.game) === suit;
        const lost = most(q.hand.filter(inSuit), theirs.filter(inSuit), q.game);
        expect(q.losers.filter(inSuit)).toHaveLength(lost);
      }
      // The richest 2n side cards: no other choice of that many cards is worth more.
      const side = theirs
        .filter((c) => !isTrump(c, q.game))
        .map(pointsOf)
        .sort((a, b) => b - a);
      const rich = side.slice(0, 2 * q.losers.length).reduce((a, b) => a + b, 0);
      expect(q.cost).toBe(rich + sumPoints(q.losers));
      for (const [n, o] of [
        [q.out.length, q.outOptions],
        [q.safe, q.safeOptions],
        [q.losers.length, q.loserOptions],
        [q.cost, q.costOptions],
      ] as const)
        expect(o.filter((x) => x === n)).toHaveLength(1);
      expect(kreuz.planVerdict(q).length).toBeGreaterThan(20);
    });
  });

  it('trump tricks lost: the best answer to an even split, by trying every pairing', () => {
    const r = rng(5);
    for (let i = 0; i < 300; i++) {
      const game = (i % 4) as Game;
      const trumps = shuffled(trumpOrder(game), r);
      const n = 5 + Math.floor(r() * 4);
      const mine = trumps.slice(0, n);
      const out = trumps.slice(n);
      const long = [...out]
        .sort((a, b) => strength(b, game) - strength(a, game))
        .slice(0, Math.ceil(out.length / 2));
      const pairs = (l: readonly Card[], m: readonly Card[]): number => {
        if (!l.length) return 0;
        const [c, ...rest] = l;
        let top = pairs(rest, m);
        for (const x of m)
          if (strength(x, game) > strength(c!, game))
            top = Math.max(
              top,
              1 +
                pairs(
                  rest,
                  m.filter((y) => y !== x),
                ),
            );
        return top;
      };
      expect(kreuz.trumpTricksLost(mine, out, game)).toBe(long.length - pairs(long, mine));
    }
  });
});

describe('level 5', () => {
  it('first lead: you are a defender on lead with ten cards', () => {
    each(3, 40, (s, step) => {
      const q = kontra.leadQuestion(s, step);
      expect(q.state.phase).toBe('play');
      expect(toAct(q.state)).toBe(0);
      expect(q.state.declarer).not.toBe(0);
      expect(q.state.tricks).toHaveLength(0);
      expect(q.state.contract!.ouvert && q.view.open === null).toBe(false);
      expect(sorted(q.hand)).toEqual(sorted(q.legal));
      if (step === 1) expect(q.state.contract!.game).toBeLessThan(4);
    });
  });

  it('partner’s trick: partner is winning, you can give points or keep them, and the game hangs on it', () => {
    each(3, 30, (s, step) => {
      const q = kontra.smearQuestion(s, step);
      const { view, state } = q;
      expect(toAct(state)).toBe(0);
      expect(state.declarer).not.toBe(0);
      const w = (view.leader + winningIndex(view.trick, state.contract!.game)) % 3;
      expect(w).not.toBe(0);
      expect(w).not.toBe(state.declarer);
      expect(q.legal.some((c) => pointsOf(c) >= 10) && q.legal.some((c) => pointsOf(c) < 5)).toBe(true);
      // With all cards open, one of them wins the game for the defenders and another one loses it.
      const points = openValues(state).map((v) => v.declarerPoints);
      expect(points).toHaveLength(q.legal.length);
      expect(Math.max(...points) >= 61 && Math.min(...points) < 61).toBe(true);
      if (step === 1) expect(view.trick).toHaveLength(2);
      if (step === 3) expect(view.trick).toHaveLength(1);
    });
  });

  it('who is out of it: never says so of a player who still has a card of it', () => {
    const answers: Record<string, number> = {};
    each(3, 80, (s, step) => {
      const q = kontra.voidQuestion(s, step);
      follow(q, q.game);
      const shown = (seat: 1 | 2, l: Lead): boolean =>
        q.tricks.some(
          (t) =>
            leadOf(t.cards[0]!, q.game) === l &&
            t.cards.some((c, i) => i > 0 && (t.leader + i) % 3 === seat && leadOf(c, q.game) !== l),
        );
      if (q.player !== null) {
        for (const l of kontra.leadsOf(q.game)) expect(q.out.includes(l)).toBe(shown(q.player, l));
      } else {
        const l = shown(1, q.lead);
        const rr = shown(2, q.lead);
        expect(q.answer).toBe(l && rr ? 'both' : l ? 'left' : rr ? 'right' : 'nobody');
        answers[q.answer] = (answers[q.answer] ?? 0) + 1;
      }
      // After showing out nobody plays a card of that suit again: the tricks are honest.
      for (const m of q.misses)
        for (const t of q.tricks.slice(m.trick))
          t.cards.forEach((c, i) => {
            if ((t.leader + i) % 3 === m.seat) expect(leadOf(c, q.game)).not.toBe(m.lead);
          });
      expect(kontra.whyVoid(q).length).toBeGreaterThan(20);
    });
    for (const a of ['left', 'right', 'both', 'nobody']) expect(answers[a], a).toBeGreaterThan(5);
  });
});

describe('level 6', () => {
  /**
   * The truth about a Null suit: can two defenders who see everything, hold the rest in any way, and are always on
   * lead, make you take a trick? Every lead, every second card, every answer is tried.
   */
  function breakable(mine: readonly number[], theirs: readonly number[]): boolean {
    if (!mine.length || !theirs.length) return false;
    for (const led of theirs) {
      // The other defender adds a higher or lower card of the suit, or nothing.
      for (const second of [-1, ...theirs.filter((x) => x !== led)]) {
        const high = Math.max(led, second);
        const left = theirs.filter((x) => x !== led && x !== second);
        const saves = mine.some(
          (m) =>
            m < high &&
            !breakable(
              mine.filter((x) => x !== m),
              left,
            ),
        );
        if (!saves) return true;
      }
    }
    return false;
  }

  it('watertight: the rule of thumb is the truth for all 255 holdings', () => {
    let safe = 0;
    for (let m = 1; m < 256; m++) {
      const ranks = seeds(8).filter((i) => (m >> i) & 1);
      const cards = nullSuit(2).filter((c) => ranks.includes(nullRank(c)));
      const holds = isWatertight(cards);
      expect(holds, ranks.join('')).toBe(
        !breakable(
          ranks,
          seeds(8).filter((i) => !ranks.includes(i)),
        ),
      );
      if (holds) safe++;
      // The attack that is shown must work exactly when the suit leaks.
      const line = attack(cards);
      expect(line.some((d) => !d.under)).toBe(!holds);
      const used = new Set<Card>();
      for (const d of line) {
        expect(cards).toContain(d.mine);
        expect(cards).not.toContain(d.led);
        expect(nullRank(d.mine) < nullRank(d.led)).toBe(d.under);
        expect(used.has(d.mine) || used.has(d.led)).toBe(false);
        used.add(d.mine).add(d.led);
      }
    }
    expect(safe).toBeGreaterThan(20);
  });

  it('the attack on a lone eight is one lead long', () => {
    expect(attack(C('S8'))).toEqual([{ led: C('S7')[0], mine: C('S8')[0], under: false }]);
  });

  it('watertight questions: the leak is where it is said to be', () => {
    let none = 0;
    each(3, 300, (s, step) => {
      const q = waterQuestion(s, step);
      if (step === 3) expect(q.hand).toHaveLength(10);
      expect(new Set(q.hand).size).toBe(q.hand.length);
      for (const suit of q.suits) {
        const ranks = q.hand.filter((c) => suitOf(c) === suit).map(nullRank);
        const theirs = seeds(8).filter((i) => !ranks.includes(i));
        expect(breakable(ranks, theirs)).toBe(suit === q.leak);
      }
      if (q.leak === null) none++;
    });
    expect(none).toBeGreaterThan(200);
  });
});

describe('level 7', () => {
  const known = new Map<string, LastQuestion>();
  /** These take a moment to find, so the tests share them. */
  const ending = (seed: number, step: number): LastQuestion => {
    const key = `${step}/${seed}`;
    const q = known.get(key) ?? lastQuestion(seed, step);
    known.set(key, q);
    return q;
  };

  it('a stop: the readings are exactly the hands whose value is the number', () => {
    // Every combination of the eleven top trumps, for every game: value it with the engine and compare.
    for (const stop of [18, 20, 22, 24, 27, 30, 33, 36, 40, 44, 45, 48, 50]) {
      const found = new Set<string>();
      for (const game of [0, 1, 2, 3, GRAND] as Game[]) {
        const order = trumpOrder(game);
        for (let m = 0; m < 1 << order.length; m++) {
          const held = order.filter((_, i) => (m >> i) & 1);
          if (gameValue(held, contract(game)).value !== stop) continue;
          const readings = ouvert.readings(stop).filter((x) => x.game === game);
          const fits = readings.filter(
            (x) => x.holds.every((c) => held.includes(c)) && x.lacks.every((c) => !held.includes(c)),
          );
          expect(fits).toHaveLength(1);
          found.add(`${game}${fits[0]!.with}`);
        }
      }
      const suits = ouvert.readings(stop).filter((x) => x.game !== NULL);
      expect(found.size).toBe(suits.length);
    }
  });

  it('stop questions: no hand that fits the auction and your cards contradicts the answer', () => {
    const kinds: Record<string, number> = {};
    each(3, 200, (s, step) => {
      const q = ouvert.stopQuestion(s, step);
      kinds[`${step}${q.kind}`] = (kinds[`${step}${q.kind}`] ?? 0) + 1;
      // The auction is a real one: this player agreed to `stop` and then passed at the next number.
      const mine = q.bidding.history.filter((e) => e.seat === q.who);
      expect(mine.at(-1)!.kind).toBe('pass');
      expect(mine.at(-2)!.value).toBe(q.stop);
      expect(nextBid(q.stop)).toBe(q.next);
      const r = stream('check', s);
      const rest = DECK.filter((c) => !q.hand.includes(c));
      let checked = 0;
      for (let i = 0; i < 400 && checked < 12; i++) {
        const theirs = shuffled(rest, r).slice(0, 10);
        for (const game of [0, 1, 2, 3, GRAND] as Game[]) {
          if (gameValue(theirs, contract(game)).value !== q.stop) continue;
          checked++;
          expect(q.games).toContain(game);
          if (q.jacks) {
            const [cj, sj] = [31, 23].map((c) => theirs.includes(c));
            expect(cj && sj ? 'both' : cj ? 'clubs' : sj ? 'spades' : 'neither').toBe(q.jacks);
          }
        }
      }
      if (q.games[0] !== NULL) expect(checked).toBeGreaterThan(0);
      expect(ouvert.whyStop(q).length).toBeGreaterThan(20);
    });
    expect(kinds['2jacks']! > 40 && kinds['2game']! > 40).toBe(true);
  });

  it('stop questions: nobody has bid on fewer than five trumps, or on a Grand with one jack', () => {
    each(3, 400, (s, step) => {
      const q = ouvert.stopQuestion(s, step);
      for (const x of q.readings) {
        if (x.game === NULL) continue;
        const could = trumpOrder(x.game).filter((c) => !q.hand.includes(c) && !x.lacks.includes(c));
        expect(could.length, `${step}/${s}`).toBeGreaterThanOrEqual(x.game === GRAND ? 2 : 5);
      }
    });
    // The question that a learner did not believe: 33 in spades with ♠J ♦J ♠10 ♠K ♠Q ♠7 in his own hand.
    const mine = parseCards('SJ DJ S10 SK SQ S7 HA H9 D8 D7');
    const spades = ouvert.readings(33, mine).filter((x) => x.game === 2);
    expect(spades.map((x) => ouvert.believable(x, mine))).toEqual([false]);
  });

  it('rebuild: a card is certain if and only if it is his in every layout', () => {
    each(3, 25, (s, step) => {
      const q = ouvert.rebuildQuestion(s, step);
      const n = q.unseen.length;
      const h = q.cardsLeft;
      const theirs = n - 2 - h;
      let common = (1 << n) - 1;
      let count = 0;
      const bad = (c: Card, voids: readonly Lead[]): boolean => voids.includes(leadOf(c, q.game));
      for (let i = 0; i < n; i++)
        for (let j = i + 1; j < n; j++) {
          if ([i, j].some((x) => isTrump(q.unseen[x]!, q.game) || rankOf(q.unseen[x]!) === RA)) continue;
          for (let m = 0; m < 1 << n; m++) {
            if ((m >> i) & 1 || (m >> j) & 1) continue;
            const his = q.unseen.filter((_, x) => (m >> x) & 1);
            if (his.length !== h || his.some((c) => bad(c, q.voids.declarer))) continue;
            const partner = q.unseen.filter((_, x) => x !== i && x !== j && !((m >> x) & 1));
            if (partner.length !== theirs || partner.some((c) => bad(c, q.voids.partner))) continue;
            common &= m;
            count++;
          }
        }
      expect(count).toBeGreaterThan(0);
      expect(sorted(q.must)).toEqual(sorted(q.unseen.filter((_, x) => (common >> x) & 1)));
      for (const c of q.must) expect(q.truth).toContain(c);
      for (const [c, at] of ouvert.placesOf(q))
        expect(at.length > 0 && !(at.length === 1 && at[0] === 'declarer')).toBe(!q.must.includes(c));
      if (step === 1) expect(q.trumps).toBe(q.truth.filter((c) => isTrump(c, q.game)).length);
    });
  });

  it('rebuild: a wrong answer hears about its own cards first, and only what is possible', () => {
    let partner = 0;
    each(3, 60, (s, step) => {
      const q = ouvert.rebuildQuestion(s, step);
      const places = ouvert.placesOf(q);
      const name = ['You', 'Left', 'Right'][q.partner]!;
      for (const c of q.unseen) {
        const text = ouvert.aboutRebuilt(q, [...q.must, c]);
        expect(text).not.toMatch(/undefined|NaN|\bnull\b|\[object| {2}|\.\./);
        if (q.must.includes(c)) expect(text).toMatch(/^(Left|Right) has shown out of trumps/);
        else if (places.get(c)!.includes('partner')) {
          partner++;
          expect(text.startsWith(`${cardText(c)} may be with ${name}, who has not run out of `)).toBe(true);
        } else expect(text).toMatch(new RegExp(`^[^.]*${cardText(c)}[^.]* may just as well lie in the skat`));
      }
      const [first, ...rest] = q.must;
      if (rest.length === 1)
        expect(ouvert.aboutRebuilt(q, [first!])).toContain(`${cardText(rest[0]!)} is missing.`);
      // The skat is spoken of once at most.
      expect(ouvert.aboutRebuilt(q, q.unseen).split('lie in the skat').length).toBeLessThanOrEqual(2);
    });
    expect(partner).toBeGreaterThan(100);
  });

  /** A second, naive minimax that only knows the engine: plays every line to the end with real game states. */
  function naive(e: Ending): number {
    const seat = ((e.leader + e.trick.length) % 3) as Seat;
    const hand = e.hands[seat];
    if (!hand.length) return 0;
    const lead = e.trick.length ? leadOf(e.trick[0]!, e.game) : null;
    const same = hand.filter((c) => lead === null || leadOf(c, e.game) === lead);
    const values = (same.length ? same : hand).map((c) => {
      const hands = e.hands.map((h, i) =>
        i === seat ? h.filter((x) => x !== c) : h,
      ) as unknown as Ending['hands'];
      const trick = [...e.trick, c];
      if (trick.length < 3) return naive({ ...e, hands, trick });
      const w = trick.reduce((b, x, i) => (beats(x, trick[b]!, e.game) ? i : b), 0);
      const winner = ((e.leader + w) % 3) as Seat;
      return (
        (winner === e.declarer ? sumPoints(trick) : 0) + naive({ ...e, hands, trick: [], leader: winner })
      );
    });
    return seat === e.declarer ? Math.max(...values) : Math.min(...values);
  }

  it('last three: exactly one card reaches the target, and closed hands can be placed', () => {
    each(3, 40, (s, step) => {
      const q = ending(s, step);
      const all = [...q.ending.hands.flat(), ...q.ending.trick];
      expect(new Set(all).size).toBe(9);
      expect(sumPoints(all)).toBe(q.left);
      const enough = q.legal.filter((c) => {
        const hands = [
          q.ending.hands[0].filter((x) => x !== c),
          q.ending.hands[1],
          q.ending.hands[2],
        ] as unknown as Ending['hands'];
        const trick = [...q.ending.trick, c];
        let points: number;
        if (trick.length < 3) points = naive({ ...q.ending, hands, trick });
        else {
          const winner = ((q.ending.leader + winningIndex(trick, q.game)) % 3) as Seat;
          points =
            (winner === q.declarer ? sumPoints(trick) : 0) +
            naive({ ...q.ending, hands, trick: [], leader: winner });
        }
        const mine = q.declarer === 0 ? points : q.left - points;
        expect(q.lines.get(c)!.points).toBe(mine);
        return mine >= q.need;
      });
      // The big solver of the computer player has the last word.
      const { game, declarer, hands: h, leader, trick } = q.ending;
      load({ game, declarer, hands: [toMask(h[0]), toMask(h[1]), toMask(h[2])], leader, trick, points: 0 });
      const exact = new Int32Array(32).fill(-1);
      moveValues(exact);
      for (const c of q.legal) {
        const mine = q.lines.get(c)!.points;
        expect(exact[c]).toBe(q.declarer === 0 ? mine : q.left - mine);
      }
      expect(enough).toEqual([q.answer]);
      if (step === 1) expect(q.closed).toBeNull();
      else {
        expect(q.declarer).toBe(0);
        const { unseen, facts } = q.closed!;
        // Only one way to deal the unseen cards agrees with the facts, and it is the real one.
        const ways: Card[][] = [];
        for (let m = 0; m < 1 << unseen.length; m++) {
          const left = unseen.filter((_, i) => (m >> i) & 1);
          const right = unseen.filter((_, i) => !((m >> i) & 1));
          if (left.length !== q.ending.hands[1].length) continue;
          if (facts.some((f) => (f.seat === 1 ? left : right).some((c) => leadOf(c, q.game) === f.lead)))
            continue;
          ways.push(left);
        }
        expect(ways).toHaveLength(1);
        expect(sorted(ways[0]!)).toEqual(sorted(q.ending.hands[1]));
      }
    });
  });

  it('last three: no habit gets far, neither the smallest card nor the biggest one', () => {
    const n = 100;
    for (const step of [1, 2, 3]) {
      const hits: Record<string, number> = {};
      for (const s of seeds(n)) {
        const { legal, game, answer } = ending(s, step);
        const trump = legal
          .filter((c) => isTrump(c, game))
          .sort((a, b) => strength(b, game) - strength(a, game));
        const side = legal
          .filter((c) => !isTrump(c, game))
          .sort((a, b) => strength(b, game) - strength(a, game));
        const worth = [...legal].sort((a, b) => pointsOf(b) - pointsOf(a));
        const habits = {
          'smallest side card': side.at(-1) ?? trump.at(-1),
          'biggest side card': side[0] ?? trump[0],
          'highest trump': trump[0] ?? side[0],
          'lowest trump': trump.at(-1) ?? side.at(-1),
          'most points': worth[0],
          'fewest points': worth.at(-1),
        };
        for (const [habit, c] of Object.entries(habits))
          hits[habit] = (hits[habit] ?? 0) + (c === answer ? 1 : 0);
      }
      const rates = Object.entries(hits).map(([habit, x]) => `${habit} ${Math.round((100 * x) / n)}%`);
      console.log(`last three, step ${step}: ${rates.join(', ')}`);
      // With three cards in hand a blind guess is right one time in three, with two every other time.
      for (const [habit, x] of Object.entries(hits))
        expect(x / n, `${habit}, step ${step}`).toBeLessThan(0.48);
    }
  }, 180_000);

  it('last three: the reason tells what happens in the tricks on the sheet', () => {
    const seen = { spends: 0, partner: 0, once: 0, none: 0, cheaper: 0 };
    each(3, 40, (s, step) => {
      const q = ending(s, step);
      const { declarer, game } = q;
      const ours = (seat: Seat): boolean => (seat === declarer) === (declarer === 0);
      const taker = (t: PlayedTrick): string => cardText(t.cards[(t.winner - t.leader + 3) % 3]!);
      for (const c of q.legal) {
        const text = storyOf(q, c);
        const tricks = tricksOf(q.ending, q.lines.get(c)!.cards);
        const [first, ...rest] = tricks as [PlayedTrick, ...PlayedTrick[]];
        // The points named in the text are the points of your side, trick by trick.
        const mine = tricks.filter((t) => ours(t.winner));
        const named = [...text.matchAll(/([♣♠♥♦](?:10|[789QKAJ])) (?:takes )?(\d+|no points)/g)].map(
          (m) => m[1],
        );
        const later = rest.filter((t) => ours(t.winner));
        for (const t of later)
          expect(text, `${step}/${s}`).toMatch(new RegExp(`${taker(t)} (takes )?${t.points}\\b`));
        expect(named).toHaveLength(later.length);
        if (ours(first.winner))
          expect(text).toContain(
            first.points === 0 ? 'no points' : first.points === 1 ? '1 point' : `${first.points} points`,
          );
        expect(mine.reduce((n, t) => n + t.points, 0)).toBe(q.lines.get(c)!.points);
        const held = (seat: Seat, gone: readonly Card[]): number =>
          q.ending.hands[seat].filter((x) => isTrump(x, game) && !gone.includes(x)).length;
        const against = ([1, 2] as Seat[]).filter((x) => !ours(x));
        if (/the last trump against you|nobody has a trump against you/.test(text)) {
          seen.spends++;
          expect(against.some((x) => held(x, []) > 0)).toBe(true);
          expect(against.every((x) => held(x, first.cards) === 0)).toBe(true);
        }
        if (text.includes('your partner')) {
          seen.partner++;
          expect(declarer).not.toBe(0);
        }
        if (text.includes('at once')) {
          seen.once++;
          expect(first.winner).toBe(0);
        }
        if (text.endsWith(' get nothing.')) {
          seen.none++;
          expect(mine).toHaveLength(0);
        }
        expect(text).not.toMatch(/undefined|NaN| {2}|\.\./);
      }
      expect(whyLast(q, q.answer)).toContain(storyOf(q, q.answer));
      for (const wrong of q.legal.filter((c) => c !== q.answer)) {
        const text = whyLast(q, wrong);
        const either =
          /^(\S+) gets .*?\. (Left|Right) takes this trick with (\S+) either way: (\d+|1) points? with \1, only (\d+) with (\S+)\.$/.exec(
            text,
          );
        if (!either) {
          expect(text).toContain(storyOf(q, wrong));
          continue;
        }
        seen.cheaper++;
        for (const [c, points] of [
          [wrong, either[4]],
          [q.answer, either[5]],
        ] as const) {
          const t = tricksOf(q.ending, q.lines.get(c)!.cards)[0]!;
          expect([['You', 'Left', 'Right'][t.winner], taker(t), String(t.points)]).toEqual([
            either[2],
            either[3],
            points,
          ]);
          expect(ours(t.winner)).toBe(false);
        }
      }
    });
    for (const [what, n] of Object.entries(seen)) expect(n, what).toBeGreaterThan(10);
  });

  it('the small minimax agrees with itself: following its line gives its value', () => {
    for (const s of seeds(40)) {
      const q = ending(s, 1);
      const line = best(q.ending);
      const lines = linesOf(q.ending);
      const values = [...lines.values()].map((l) => l.points);
      expect(line.points).toBe(q.declarer === 0 ? Math.max(...values) : Math.min(...values));
      expect(line.cards).toHaveLength(q.ending.hands.flat().length);
    }
  });

  it('knowledge used by the questions never contradicts the real cards', () => {
    const r = stream('truth', 3);
    for (let i = 0; i < 80; i++) {
      const g = nextDeal(r, { declarer: [0, 1, 2] });
      for (const st of playTricks(g, 9)) {
        if (st.phase !== 'play') continue;
        const k = knowledge(viewOf(st, 0));
        for (const s of [1, 2] as Seat[])
          for (const c of st.hands[s]) expect((k.voids[s] >> leadOf(c, k.game)) & 1).toBe(0);
      }
    }
  });
});
