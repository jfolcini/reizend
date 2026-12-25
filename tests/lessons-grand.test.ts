import { describe, expect, it } from 'vitest';
import { openValues } from '../src/ai/direct.ts';
import { countGrand } from '../src/ai/handcount.ts';
import { advisePlay, type PlaySettings } from '../src/ai/play.ts';
import { GRAND_GAMES, LAST_JACK, SEVEN_OF_SPADES } from '../src/content/games/grand.ts';
import { saying } from '../src/content/sayings.ts';
import { parseActions, replay } from '../src/content/walkthrough.ts';
import {
  apply,
  type Card,
  cardCode,
  contract,
  type Game,
  type GameState,
  GRAND,
  gameValue,
  legalCards,
  NULL,
  nullHoles,
  nullRank,
  nullValue,
  parseCard,
  parseCards,
  pointsBySide,
  type Seat,
  type Suit,
  settle,
  sumPoints,
  toAct,
  viewOf,
  winningIndex,
} from '../src/engine/index.ts';
import { KEEP_JACK, QUESTIONS } from '../src/lessons/grand.tsx';
import { counterSuit, SIGNAL_ROUNDS, signalAnswer } from '../src/ui/widgets/CounterSuit.tsx';
import {
  ACE_LEAD,
  COUNT_ROWS,
  FIVE_PARTS,
  grandWin,
  LEAD_IN_GRAND,
  per100,
} from '../src/ui/widgets/GrandOdds.tsx';
import { HOLE_ROWS, HOLE_SKAT, holeCards } from '../src/ui/widgets/HoleCost.tsx';
import { count, playLine } from '../src/ui/widgets/LineViewer.tsx';
import { bestOf, judgeDiscard, NULL_HANDS } from '../src/ui/widgets/NullDiscard.tsx';
import { FIVE_HANDS } from '../src/ui/widgets/RuleOfFive.tsx';
import { RACE_DEAL, RACE_LINES } from '../src/ui/widgets/SeatRace.tsx';
import { checkNullSuit } from '../src/ui/widgets/SuitTester.tsx';
import { READINGS, readHand } from '../src/ui/widgets/ThreeReadings.tsx';

const C = parseCard;
const H = parseCards;
const SAMPLES: PlaySettings = { layouts: 40, budget: 20_000, atLeast: 40, deals: 600, exact: 0 };

const have = (g: GameState): number => pointsBySide(g).declarer + sumPoints(g.skat);
const open = (g: GameState): Map<string, number> =>
  new Map(openValues(g).map((v) => [cardCode(v.card), v.declarerPoints]));
const sampled = (g: GameState, settings = SAMPLES): Map<string, number> =>
  new Map(advisePlay(viewOf(g, toAct(g)!), settings).options.map((o) => [cardCode(o.card), o.win]));
/** The position before step n (1-based, as shown on the page), after the first `cards` cards of that step. */
function positionAt(w: typeof LAST_JACK, n: number, cards = 0): GameState {
  let g = replay(w)[n - 1]!;
  for (const a of parseActions(w.steps[n - 1]!.do ?? '').slice(0, cards)) g = apply(g, a);
  return g;
}

describe('annotated games of level 6', () => {
  it('replays both games, with one right answer per question and known sayings', () => {
    for (const w of GRAND_GAMES) {
      const states = replay(w);
      expect(states.at(-1)!.phase).toBe('done');
      for (const s of w.steps) {
        if (s.say) saying(s.say);
        if (s.ask) expect(s.ask.options.filter((o) => o.right)).toHaveLength(1);
      }
    }
  });

  it('counts the Grand as the comments do', () => {
    const states = replay(LAST_JACK);
    // [step, declarer with skat, defenders]
    for (const [n, us, them] of [
      [5, 10, 0],
      [7, 25, 0],
      [8, 25, 15],
      [10, 25, 18],
      [11, 25, 39],
      [13, 38, 39],
      [14, 45, 39],
      [15, 49, 39],
      [16, 67, 39],
      [17, 67, 53],
    ] as const) {
      expect([have(states[n]!), pointsBySide(states[n]!).defenders]).toEqual([us, them]);
    }
    expect(states.at(-1)!.result).toMatchObject({ won: true, score: 48, declarerPoints: 67 });
    expect(countGrand(H(LAST_JACK.hands[0]), true).total).toBe(6);
    // Spades are worth 22, or 33 with Schneider; the Grand 48.
    const ten = H(LAST_JACK.hands[0]);
    expect(gameValue(ten, contract(2)).value).toBe(22);
    expect(gameValue(ten, contract(2), { schneider: true }).value).toBe(33);
    expect(gameValue(ten, contract(GRAND)).value).toBe(48);
  });

  it('is right about the last jack, with open cards and by samples', () => {
    const trick2 = positionAt(LAST_JACK, 7);
    const v = open(trick2);
    expect(v.get('SA')).toBeGreaterThanOrEqual(61);
    expect(v.get('DJ')).toBe(14);
    const lost = settle(H('CJ DJ SA S10 SK S9 HA H8 H7 C9 D10 D9'), contract(GRAND), 24, {
      declarerPoints: 14,
      declarerTricks: 1,
      defenderTricks: 9,
    });
    expect(lost).toMatchObject({ won: false, schneider: true, score: -144 });
    const s = sampled(trick2);
    expect(s.get('SA')! - s.get('DJ')!).toBeGreaterThan(0.5);
  });

  it('is right about the thin trick and the fat one', () => {
    const thin = sampled(positionAt(LAST_JACK, 10));
    expect(thin.get('H7')!).toBeGreaterThan(thin.get('DJ')! + 0.3);
    expect(thin.get('H7')!).toBeGreaterThan(thin.get('S9')! + 0.1);
    const g = positionAt(LAST_JACK, 13);
    const fat = sampled(g);
    expect(fat.get('DJ')!).toBeGreaterThan(fat.get('H8')!);
    // The worst case: ♥10 falls on ♦A. 39 + 21 = 60. After trumping, the last trick is worth 14 at most.
    expect(pointsBySide(g).defenders + sumPoints(H('DA H10'))).toBe(60);
    expect(sumPoints(H('H10 HK H8'))).toBe(14);
  });

  it('lets nobody in the Grand give the game away', () => {
    let g = replay(LAST_JACK)[5]!;
    for (const step of LAST_JACK.steps.slice(5))
      for (const a of parseActions(step.do ?? '')) {
        const v = open(g);
        const best = toAct(g) === 0 ? Math.max(...v.values()) : Math.min(...v.values());
        const played = v.get(cardCode((a as { card: Card }).card))!;
        expect(best >= 61).toBe(played >= 61);
        expect(Math.abs(best - played)).toBeLessThanOrEqual(10);
        g = apply(g, a);
      }
  });

  it('knows every card in the Null game when it says so', () => {
    const states = replay(SEVEN_OF_SPADES);
    expect(states.at(-1)!.result).toMatchObject({ won: false, score: -46 });
    // Step 9: five cards, all spades; six spades are out.
    const at9 = states[9]!;
    expect(at9.hands[2].map((c) => c >> 3)).toEqual([2, 2, 2, 2, 2]);
    const seen = [...at9.hands[0], ...at9.tricks.flatMap((t) => t.cards)];
    expect(H('SA SK SQ SJ S10 S9 S8 S7').filter((c) => !seen.includes(c))).toHaveLength(6);
    expect(at9.tricks.flatMap((t) => t.cards).filter((c) => c >> 3 === 1)).toHaveLength(7);
    // ♠7 now lets the declarer off, ♥J first does not; one trick later ♠7 is deadly.
    const now = open(at9);
    expect(now.get('S7')).toBe(0);
    expect(now.get('HJ')).toBe(1);
    expect(now.get('DQ')).toBe(1);
    expect(open(states[10]!).get('S7')).toBe(1);
    // The lead: ♠7 gives the game away, ♦9 does not.
    const lead = open(positionAt(SEVEN_OF_SPADES, 4));
    expect(lead.get('S7')).toBe(0);
    expect(lead.get('D9')).toBe(1);
  });

  it('lets no defender in the Null let the declarer off', () => {
    let g = replay(SEVEN_OF_SPADES)[3]!;
    for (const step of SEVEN_OF_SPADES.steps.slice(3))
      for (const a of parseActions(step.do ?? '')) {
        if (toAct(g) !== 2) expect(open(g).get(cardCode((a as { card: Card }).card))).toBe(1);
        g = apply(g, a);
      }
  });
});

describe('the Grand page', () => {
  it('plays the seat race as told', () => {
    const [mine, theirs] = RACE_LINES.map((l) => playLine(RACE_DEAL, l));
    for (const [i, s] of [mine!, theirs!].entries()) {
      expect(s).toHaveLength(11);
      expect(RACE_LINES[i]!.notes).toHaveLength(11);
    }
    expect(count(mine![7]!)).toEqual({ declarer: 62, defenders: 0 });
    expect(count(mine![9]!).declarer - count(mine![8]!).declarer).toBe(23);
    expect(count(mine![10]!)).toEqual({ declarer: 85, defenders: 35 });
    expect(count(theirs![4]!).defenders).toBe(47);
    expect(count(theirs![7]!).defenders).toBe(65);
    expect(count(theirs![10]!)).toEqual({ declarer: 55, defenders: 65 });
    // Best play after the first card, for both sides, to within one card point.
    for (const [i, start, end] of [
      [0, 1, 85],
      [1, 1, 55],
    ] as const) {
      let g = playLine(RACE_DEAL, RACE_LINES[i]!)[0]!;
      const cards = H(RACE_LINES[i]!.play);
      cards.forEach((c, k) => {
        if (k >= start) expect(Math.abs(open(g).get(cardCode(c))! - end)).toBeLessThanOrEqual(1);
        g = apply(g, { type: 'play', card: c });
      });
    }
  });

  it('sorts the three hands of the hero correctly', () => {
    const groups = (i: number, game: Game): string[] =>
      readHand(H(READINGS[i]!.cards), game).map((g) => g.cards.map(cardCode).join(' '));
    expect(groups(0, GRAND)).toEqual(['CJ HJ', 'SA S10 SK S9 S7 HA', 'H8 D8']);
    expect(groups(0, NULL)).toEqual(['SA SK S10 S9 S7', 'CJ HA HJ H8 D8']);
    expect(groups(1, NULL)[1]).toBe('C9');
    expect(groups(1, 1)[1]).toBe('');
    // The suit game pays best on hand 3, the Null on hand 2, the Grand on hand 1.
    const best = READINGS.map((r) => r.results.map((x) => x.average)).map((a) => a.indexOf(Math.max(...a)));
    expect(best).toEqual([1, 2, 0]);
    for (const r of READINGS)
      for (const [k, game] of ([r.suit, GRAND, NULL] as const).entries()) {
        const v = gameValue(H(r.cards), contract(game)).value;
        const { win, average } = r.results[k]!;
        // The average follows from value and win rate; a jack in the skat moves the value a little.
        expect(Math.abs(average - (v * (3 * win - 200)) / 100)).toBeLessThan(0.2 * v);
      }
  });

  it('counts the hands for the rule of five as the texts say', () => {
    expect(FIVE_HANDS.map((h) => countGrand(H(h.cards), h.forehand).total)).toEqual([6, 5, 6, 4]);
    for (const h of FIVE_HANDS) expect(H(h.cards)).toHaveLength(10);
  });

  it('reads the lab the way the text does', () => {
    expect(grandWin(2, 3, true)!).toBeGreaterThan(grandWin(4, 0, true)! + 0.05);
    expect(grandWin(1, 4, true)!).toBeGreaterThan(grandWin(1, 4, false)! + 0.03);
    // Every hand with three jacks and aces or more has been played, and nobody would try the others.
    for (const lead of [true, false])
      for (let j = 1; j <= 4; j++)
        for (let a = 0; a <= 4; a++) expect(grandWin(j, a, lead) !== undefined, `${j} ${a}`).toBe(j + a >= 3);
    for (const [j, a] of [
      [3, 1],
      [3, 2],
      [4, 1],
    ] as const)
      expect(Math.abs(per100(grandWin(j, a, true)) - per100(grandWin(j, a, false)))).toBeLessThanOrEqual(5);
  });

  it('still has lab results that fit the sentences around them', () => {
    // "Six is a game, seven a very good one." "Hardly better than a coin toss."
    const win = (n: number): number => COUNT_ROWS.find((r) => r.count === n)!.win;
    expect(win(6)).toBeGreaterThan(0.75);
    expect(win(7)).toBeGreaterThan(0.9);
    expect(FIVE_PARTS).toHaveLength(2);
    expect(FIVE_PARTS[0]).toBeGreaterThan(70);
    expect(FIVE_PARTS[1]).toBeLessThan(62);
    // "No measurable difference."
    expect(Math.abs(ACE_LEAD.first! - ACE_LEAD.second!)).toBeLessThan(2 * ACE_LEAD.se!);
    expect(LEAD_IN_GRAND).toBeGreaterThan(5);
  });

  it('keeps the last jack: the split is as frequent as it should be', () => {
    // Two jacks out, both in one hand: 2 * C(18,8) / C(20,10) = 47.4 %.
    expect(Math.abs(KEEP_JACK.split / KEEP_JACK.deals - 9 / 19)).toBeLessThan(0.05);
    expect(KEEP_JACK.keep / KEEP_JACK.split).toBeGreaterThan(0.75);
    expect(KEEP_JACK.force / KEEP_JACK.split).toBeLessThan(0.1);
  });

  it('asks for the other suit of the same color', () => {
    expect([0, 1, 2, 3].map((s) => counterSuit(s as Suit))).toEqual([1, 0, 3, 2]);
    expect(SIGNAL_ROUNDS.map(signalAnswer)).toEqual([1, 3, 0, 2]);
  });
});

/** Can two defenders make the declarer win a trick in this suit? Cards are ranks 0..7 in Null order. */
function breakable(mine: number[], a: number[], b: number[]): boolean {
  if (mine.length === 0) return false;
  for (const [lead, other] of [
    [a, b],
    [b, a],
  ] as const)
    for (const x of lead) {
      const rest = lead.filter((y) => y !== x);
      // The declarer sits second or last; second is the harder seat, because the third card is still unknown.
      const replies = other.length ? other : [-1];
      const survives = mine.some((d) =>
        replies.every((o) => {
          const left = mine.filter((y) => y !== d);
          if (d > Math.max(x, o)) return false;
          const o2 = other.filter((y) => y !== o);
          return !(lead === a ? breakable(left, rest, o2) : breakable(left, o2, rest));
        }),
      );
      if (!survives) return true;
    }
  return false;
}

describe('Null', () => {
  it('calls a suit watertight exactly when no layout and no play can break it', () => {
    const rank = (c: Card): number => nullRank(c);
    for (let set = 1; set < 256; set++) {
      const held = Array.from({ length: 8 }, (_, r) => 16 + r).filter((c) => (set >> (c - 16)) & 1);
      const mine = held.map(rank);
      const missing = [0, 1, 2, 3, 4, 5, 6, 7].filter((r) => !mine.includes(r));
      const check = checkNullSuit(held, 2);
      expect(check.safe).toBe(nullHoles(held).length === 0);
      let broken = false;
      for (let split = 0; split < 1 << missing.length && !broken; split++)
        broken = breakable(
          mine,
          missing.filter((_, i) => (split >> i) & 1),
          missing.filter((_, i) => !((split >> i) & 1)),
        );
      expect(broken).toBe(!check.safe);
    }
  });

  it('states the rule of the wall: 7, at most 9, at most jack, at most king, anything', () => {
    const limit = [0, 2, 4, 6, 7];
    for (let set = 1; set < 256; set++) {
      const held = Array.from({ length: 8 }, (_, r) => 16 + r).filter((c) => (set >> (c - 16)) & 1);
      const byRule = held
        .map(nullRank)
        .sort((a, b) => a - b)
        .every((r, i) => r <= (limit[i] ?? 7));
      expect(checkNullSuit(held, 2).safe).toBe(byRule);
    }
  });

  it('gives the exact risk of leading a lone eight', () => {
    const choose = (n: number, k: number): number => (k === 0 ? 1 : (choose(n - 1, k - 1) * n) / k);
    expect(Math.round((2 * choose(13, 3) * 1000) / choose(20, 10))).toBe(3);
  });

  it('tests hands with exactly one hole', () => {
    for (const r of HOLE_ROWS) {
      const cards = holeCards(r);
      expect(cards).toHaveLength(10);
      expect(new Set([...cards, ...H(HOLE_SKAT)]).size).toBe(12);
      expect(nullHoles(cards)).toHaveLength(1);
      expect(r.open).toBeGreaterThan(r.played);
    }
  });

  it('knows what every sensible discard costs, and says so only for those', () => {
    const [first, ...others] = NULL_HANDS;
    for (const h of NULL_HANDS) {
      const cards = H(h.cards);
      const pairs = cards.flatMap((a, i) => cards.slice(i + 1).map((b) => [a, b]));
      const best = bestOf(h);
      expect(judgeDiscard(h, best.away)).toMatchObject({ good: true, lost: best.lost });
      const fewest = Math.min(...pairs.map((p) => judgeDiscard(h, p).holes.length));
      expect(judgeDiscard(h, best.away).holes.length).toBe(fewest);
      for (const p of pairs) {
        const { holes, lost, good } = judgeDiscard(h, p);
        if (good) expect(lost! - best.lost).toBeLessThanOrEqual(3);
        // The order in which the two were tapped does not matter.
        expect(judgeDiscard(h, [p[1]!, p[0]!])).toEqual(judgeDiscard(h, p));
        if (lost !== undefined) expect(holes.length).toBeLessThan(2);
      }
    }
    // The first hand can be made watertight, and by one pair only. In the others one hole stays, and there are three ways to choose it.
    expect(judgeDiscard(first!, bestOf(first!).away).holes).toEqual([]);
    for (const h of others) {
      const cards = H(h.cards);
      const oneHole = cards.flatMap((a, i) =>
        cards.slice(i + 1).filter((b) => judgeDiscard(h, [a, b]).holes.length === 1),
      );
      expect(oneHole).toHaveLength(Object.keys(h.lost).length);
    }
  });

  it('charges the same for a hole in the chart and in the exercise', () => {
    const sevenTen = HOLE_ROWS.find((r) => r.label === '7 10')!.played;
    expect(Math.abs(bestOf(NULL_HANDS[2]!).lost - sevenTen)).toBeLessThanOrEqual(3);
  });

  it('has exactly one lead that breaks the open Null', () => {
    const hands = [H('SA HQ D10 D7'), H('CK CQ HA DK'), H('C9 C8 S7 DJ')];
    const survives = (h: Card[][], leader: number, trick: Card[]): boolean => {
      if (trick.length === 0 && h[2]!.length === 0) return true;
      const seat = (leader + trick.length) % 3;
      const next = (c: Card): boolean => {
        const h2 = h.map((x, i) => (i === seat ? x.filter((y) => y !== c) : x));
        const t = [...trick, c];
        if (t.length < 3) return survives(h2, leader, t);
        const w = (leader + winningIndex(t, NULL)) % 3;
        return w !== 2 && survives(h2, w, []);
      };
      const options = legalCards(h[seat]!, trick, NULL);
      return seat === 2 ? options.some(next) : options.every(next);
    };
    const breaks = hands[0]!.filter(
      (c) =>
        !survives(
          hands.map((x, i) => (i === 0 ? x.filter((y) => y !== c) : x)),
          0,
          [c],
        ),
    );
    expect(breaks.map(cardCode)).toEqual(['SA']);
  });
});

describe('the pick-a-card questions, by samples', () => {
  const start = (
    hands: [string, string, string],
    skat: string,
    declarer: Seat,
    leader: Seat,
    game: 4 | 5,
  ) => {
    const g = replay({ ...LAST_JACK, hands, skat, steps: [] })[0]!;
    return {
      ...g,
      dealer: ((leader + 2) % 3) as Seat,
      leader,
      phase: 'play' as const,
      declarer,
      bid: 18,
      pickedUp: true,
      contract: contract(game),
    };
  };

  it('leads the ace from ace-ten against a Grand', () => {
    // Only seat 0 matters: the advice sees nothing but its own ten cards.
    const g = start(
      ['DJ HA H10 HQ S10 S8 C9 C8 D9 D7', 'SK S9 CK CQ C7 HK H8 DK DQ D8', 'CJ SJ HJ CA C10 SA SQ S7 H9 H7'],
      'DA D10',
      2,
      0,
      4,
    );
    const v = sampled(g);
    for (const c of ['S8', 'DJ', 'HQ', 'C9', 'D9']) expect(v.get('HA')!).toBeGreaterThan(v.get(c)! - 0.05);
  });

  it('calls playable what does nearly as well against a Null', () => {
    const g = start(
      ['CK CQ C9 SA SJ S9 HK H10 H8 D8', 'CJ C8 C7 S10 S8 S7 HJ H9 H7 D7', 'CA C10 SK SQ HA HQ DA DK DQ DJ'],
      'D10 D9',
      1,
      0,
      5,
    );
    const v = sampled(g, { ...SAMPLES, layouts: 400, atLeast: 400, deals: 8000 });
    for (const c of ['C9', 'S9', 'H8']) expect(Math.abs(v.get('D8')! - v.get(c)!)).toBeLessThan(0.08);
    expect(v.get('D8')!).toBeGreaterThan(v.get('HK')! + 0.05);
  });

  it('keeps the guard of the ten', () => {
    let g: GameState = start(
      ['CA CQ C7 SJ S8 S7 H10 H8 DJ D10', 'CJ C8 SA SQ HJ H7 DA DQ D8 D7', 'C10 CK C9 S10 SK S9 HA HK DK D9'],
      'HQ H9',
      1,
      1,
      4,
    );
    for (const c of H('CJ D9 DJ DA DK D10 D7 SK S7 D8 HK')) g = apply(g, { type: 'play', card: c });
    expect(toAct(g)).toBe(0);
    const v = sampled(g, { ...SAMPLES, layouts: 1000, atLeast: 1000, deals: 60_000 });
    expect(v.get('S8')!).toBe(Math.max(...v.values()));
    // "About half as often", and ♣7 is "close".
    expect(v.get('H8')!).toBeGreaterThan(0.35 * v.get('S8')!);
    expect(v.get('H8')!).toBeLessThan(0.65 * v.get('S8')!);
    expect(v.get('C7')!).toBeGreaterThan(0.6 * v.get('S8')!);
    expect(v.get('CA')!).toBeLessThan(0.1 * v.get('S8')!);
  });

  it('keeps ♦9 against a Null', () => {
    let g: GameState = start(
      ['C10 C9 SA SQ HQ DA DK DQ DJ D9', 'CJ CA CQ SJ SK S9 H10 HK H8 D8', 'C8 C7 S10 S8 S7 HJ H9 H7 D10 D7'],
      'CK HA',
      2,
      1,
      5,
    );
    for (const c of ['D8', 'D7']) g = apply(g, { type: 'play', card: C(c) });
    expect(toAct(g)).toBe(0);
    const v = open(g);
    expect(v.get('D9')).toBe(0);
    for (const c of ['DA', 'DK', 'DQ', 'DJ']) expect(v.get(c)).toBe(1);
  });
});

describe('the quiz', () => {
  it('has the right answers', () => {
    for (const q of QUESTIONS) expect(q.options[q.answer]).toBeTruthy();
    expect(countGrand(H(QUESTIONS[1]!.cards!), true).total).toBe(6);
    expect(QUESTIONS[1]!.options[QUESTIONS[1]!.answer]).toMatch(/^6/);
    expect([
      nullValue(false, false),
      nullValue(true, false),
      nullValue(false, true),
      nullValue(true, true),
    ]).toEqual([23, 35, 46, 59]);
    const tight = (s: string): boolean => checkNullSuit(H(s), 2).safe;
    expect([tight('S8 S9 S10'), tight('S7 S9 SJ'), tight('S7 S10 SJ'), tight('S9')]).toEqual([
      false,
      true,
      false,
      false,
    ]);
  });
});
