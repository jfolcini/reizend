/** Everything lesson 4 claims about cards, points and odds is recomputed here. */
import { describe, expect, it } from 'vitest';
import { openValues } from '../src/ai/direct.ts';
import { countSuitGame } from '../src/ai/handcount.ts';
import { advisePlay, type PlaySettings } from '../src/ai/play.ts';
import { load, movesReaching, moveValues, solve } from '../src/ai/solver.ts';
import { HELMSMAN_LINES, KREUZ_SPOTS, LIMIT_GAME, type Spot } from '../src/content/games/kreuz.ts';
import { goesRound, splits } from '../src/content/odds.ts';
import { saying } from '../src/content/sayings.ts';
import { parseActions, replay } from '../src/content/walkthrough.ts';
import {
  apply,
  type Card,
  CLUBS,
  cardCode,
  fromMask,
  type GameState,
  isTrump,
  knowledge,
  leadOf,
  legalCards,
  parseCard,
  parseCards,
  pointsBySide,
  rng,
  type Seat,
  shuffled,
  sumPoints,
  toAct,
  toMask,
  viewOf,
  winningIndex,
} from '../src/engine/index.ts';
import { LOST_GAMES, LOST_TRICKS, QUESTIONS, TAPES } from '../src/lessons/kreuz.tsx';
import { ACE_HOLDINGS, aceChance } from '../src/ui/widgets/AceOdds.tsx';
import { pointChoices, tapeFacts } from '../src/ui/widgets/CountDrill.tsx';
import { START_N, START_SIDE, START_SKAT, TRUMP_STARTS } from '../src/ui/widgets/FirstTrump.tsx';
import { labGroup, labTest, pct } from '../src/ui/widgets/LabPairs.tsx';
import { PLAN_HANDS, planNumbers } from '../src/ui/widgets/PlanFirst.tsx';
import { SEAT_HAND, SEAT_HAS, SEAT_OUT, SEAT_WINS } from '../src/ui/widgets/SeatSwitch.tsx';
import { playLine, spotGame } from '../src/ui/widgets/Spot.tsx';

const H = parseCards;
const SAMPLES: PlaySettings = { layouts: 40, budget: 20_000, atLeast: 40, deals: 600, exact: 0 };

/** Final declarer points after each legal card, everybody seeing everything. */
function openSpot(s: Spot, hands: readonly Card[][] = s.hands.map(H)): Map<string, number> {
  load({
    game: spotGame(s),
    declarer: s.declarer as Seat,
    hands: hands.map(toMask) as unknown as [number, number, number],
    leader: s.leader as Seat,
    trick: H(s.trick),
    points: s.declarerHas,
  });
  const out = new Int32Array(32).fill(-1);
  moveValues(out);
  const m = new Map<string, number>();
  out.forEach((v, c) => {
    if (v >= 0) m.set(cardCode(c), v);
  });
  return m;
}

/** All ways to pick `k` of the cards. */
function* subsets(cards: readonly Card[], k: number, from = 0): Generator<Card[]> {
  if (k === 0) {
    yield [];
    return;
  }
  for (let i = from; i <= cards.length - k; i++)
    for (const rest of subsets(cards, k - 1, i + 1)) yield [cards[i]!, ...rest];
}

/**
 * The declarer knows the skat, so all he does not know is how the other cards are split. Share of layouts (in per cent) in which each
 * of his cards still wins. With `every` > 1 only every n-th layout is looked at.
 */
function shares(
  s: Spot,
  every = 1,
  ok: (left: Card[], right: Card[]) => boolean = () => true,
): Map<string, number> {
  const mine = H(s.hands[0]);
  const left = H(s.hands[1]);
  const unseen = [...left, ...H(s.hands[2])];
  const wins = new Map<string, number>();
  let n = 0;
  let i = 0;
  for (const l of subsets(unseen, left.length)) {
    if (i++ % every) continue;
    const r = unseen.filter((c) => !l.includes(c));
    if (!ok(l, r)) continue;
    n++;
    for (const [c, v] of openSpot(s, [mine, l, r])) wins.set(c, (wins.get(c) ?? 0) + (v >= 61 ? 1 : 0));
  }
  return new Map([...wins].map(([c, w]) => [c, (100 * w) / n]));
}

const open = (g: GameState): Map<string, number> =>
  new Map(openValues(g).map((v) => [cardCode(v.card), v.declarerPoints]));

describe('the annotated game', () => {
  const states = replay(LIMIT_GAME);
  const mine = (g: GameState): number => pointsBySide(g).declarer + sumPoints(g.skat);

  it('ends 65 to 55 with exactly five tricks lost', () => {
    const end = states.at(-1)!;
    expect(end.result).toMatchObject({ won: true, declarerPoints: 65, defenderPoints: 55, score: 24 });
    expect(end.tricks.filter((t) => t.winner !== 0)).toHaveLength(5);
    expect(sumPoints(end.skat)).toBe(14);
  });

  it('has the counts of the comments', () => {
    const at = (text: string): GameState => {
      const i = LIMIT_GAME.steps.findIndex((s) => s.do === text);
      expect(i, text).toBeGreaterThanOrEqual(0);
      return states[i + 1]!;
    };
    expect(mine(at('HK HA H7'))).toBe(29);
    expect(pointsBySide(at('S9 S10 S7')).defenders).toBe(10);
    expect(pointsBySide(at('SA DA SK')).defenders).toBe(36);
    expect(mine(at('C10'))).toBe(42);
    expect(pointsBySide(at('DJ CQ HJ')).defenders).toBe(43);
    expect(
      knowledge(viewOf(at('DJ CQ HJ'), 0))
        .trumpsOut.map(cardCode)
        .sort(),
    ).toEqual(['C7', 'CK', 'SJ']);
    expect(pointsBySide(at('H10 C8 SJ')).defenders).toBe(55);
    expect(mine(at('C9'))).toBe(45);
    expect(mine(at('CJ S8 C7'))).toBe(47);
    expect(countSuitGame(H(LIMIT_GAME.hands[0]), CLUBS, false).total).toBe(10);
  });

  it('asks four times, and each time the card played is the right answer', () => {
    const asks = LIMIT_GAME.steps.filter((s) => s.ask);
    expect(asks).toHaveLength(4);
    for (const s of asks) {
      const right = s.ask!.options.filter((o) => o.right);
      expect(right).toHaveLength(1);
      const card = parseCard(s.do!.split(' ')[0]!);
      expect(right[0]!.text).toContain(['♦', '♥', '♠', '♣'][card >> 3]! + cardCode(card).slice(1));
    }
    for (const s of LIMIT_GAME.steps) if (s.say) saying(s.say);
  });

  it('gives away points against open cards only where the comments say so', () => {
    const slips: Record<string, number> = {};
    let g = states[0]!;
    for (const step of LIMIT_GAME.steps)
      for (const a of parseActions(step.do ?? '')) {
        if (a.type === 'play') {
          const v = open(g);
          const best = (toAct(g) === 0 ? Math.max : Math.min)(...v.values());
          const loss = Math.abs(v.get(cardCode(a.card))! - best);
          if (loss) slips[`${g.tricks.length + 1} ${cardCode(a.card)}`] = loss;
        }
        g = apply(g, a);
      }
    // D7 and H8 are best on what the player can know; D9 is the small gift the comment mentions.
    expect(slips).toEqual({ '1 D7': 9, '1 D9': 9, '1 H8': 8, '6 DJ': 3, '7 C8': 5 });
  });

  it('is played the way the strong computer player would play it, in every question', () => {
    LIMIT_GAME.steps.forEach((s, i) => {
      if (!s.ask) return;
      const o = advisePlay(viewOf(states[i]!, 0), SAMPLES).options;
      const card = parseCard(s.do!.split(' ')[0]!);
      const mineIs = o.find((x) => x.card === card)!;
      expect(
        mineIs.win,
        `step ${i + 1}: ${o.map((x) => `${cardCode(x.card)} ${x.win.toFixed(2)}`).join(', ')}`,
      ).toBeGreaterThanOrEqual(o[0]!.win - 0.08);
    });
  });

  it('would end with 58 after the wrong trump in the eighth trick', () => {
    const i = LIMIT_GAME.steps.findIndex((s) => s.do === 'C9');
    const v = open(states[i]!);
    expect([v.get('CA'), v.get('CJ'), v.get('C9')]).toEqual([58, 58, 65]);
  });
});

describe('positions', () => {
  it('account for all 32 cards and 120 points', () => {
    for (const [id, s] of Object.entries(KREUZ_SPOTS) as [string, Spot][]) {
      const all = [...s.hands.flatMap(H), ...H(s.trick), ...H(s.skat)];
      expect(new Set(all).size, id).toBe(all.length);
      const played = 32 - all.length;
      expect(played % 3, id).toBe(0);
      const theirs = 120 - s.declarerHas - sumPoints([...s.hands.flatMap(H), ...H(s.trick)]);
      expect(theirs, id).toBeGreaterThanOrEqual(0);
      expect(s.declarerHas, id).toBeGreaterThanOrEqual(sumPoints(H(s.skat)));
      const trumpsOut = [...H(s.hands[1]), ...H(s.hands[2])].filter((c) => isTrump(c, CLUBS)).length;
      expect(trumpsOut, id).toBe({ loser: 2, thin: 0, fat: 0, fulls: 3, low: 0, helmsman: 0 }[id]);
    }
  });

  it('thin trick: throwing the heart always wins, trumping rarely', () => {
    const p = shares(KREUZ_SPOTS.thin);
    expect(p.get('H8')).toBe(100);
    expect(Math.round(p.get('C8')!)).toBe(37);
    expect(p.get('C9')).toBe(p.get('C8'));
  });

  it('fat trick: trumping is right', () => {
    const p = shares(KREUZ_SPOTS.fat);
    expect(Math.round(p.get('C8')!)).toBe(81);
    expect(Math.round(p.get('H8')!)).toBe(29);
  });

  it('low from ace-king-small', () => {
    const p = shares(KREUZ_SPOTS.low);
    expect(['H7', 'HK', 'HA', 'C8'].map((c) => Math.round(p.get(c)!))).toEqual([97, 97, 73, 82]);
  });

  it('the loser goes first, if left is out of diamonds', () => {
    const p = shares(KREUZ_SPOTS.loser, 1, (left) => left.every((c) => leadOf(c, CLUBS) !== 0));
    expect(['H8', 'C8', 'C9', 'C10', 'CA'].map((c) => Math.round(p.get(c)!))).toEqual([95, 71, 71, 5, 0]);
  });

  it('in last seat the trump ten comes home', () => {
    const p = shares(KREUZ_SPOTS.fulls, 9);
    expect(Math.abs(p.get('C10')! - 97)).toBeLessThan(5);
    expect(Math.abs(p.get('C8')! - 43)).toBeLessThan(10);
    expect(p.get('CJ')!).toBeLessThan(12);
    for (const [c, v] of p) if (c !== 'C10') expect(v).toBeLessThan(p.get('C10')! - 30);
  });

  it('last seat against the middle', () => {
    const skat = 'D10 D8';
    const out = SEAT_OUT.split(' ');
    const base = { game: 'C', declarer: 0, skat, declarerHas: SEAT_HAS } as const;
    const last = shares(
      {
        ...base,
        leader: 1,
        trick: 'S7 S8',
        hands: [SEAT_HAND, out.slice(0, 6).join(' '), out.slice(6).join(' ')],
      },
      9,
    );
    const middle = shares(
      {
        ...base,
        leader: 2,
        trick: 'S7',
        hands: [SEAT_HAND, [...out.slice(0, 6), 'S8'].join(' '), out.slice(6).join(' ')],
      },
      17,
    );
    for (const c of ['SK', 'SA'] as const) {
      expect(Math.abs(last.get(c)! - SEAT_WINS.last[c]), `last ${c}`).toBeLessThan(9);
      expect(Math.abs(middle.get(c)! - SEAT_WINS.middle[c]), `middle ${c}`).toBeLessThan(11);
    }
  });

  it('the jack of clubs is worth 21 points more when it waits', () => {
    const s = KREUZ_SPOTS.helmsman;
    const v = openSpot(s);
    const ends = HELMSMAN_LINES.map((l) => playLine(s, l.cards));
    expect(ends.map((e) => [e.declarer, e.defenders])).toEqual([
      [44, 76],
      [65, 55],
    ]);
    HELMSMAN_LINES.forEach((l, i) => {
      expect(v.get(l.cards.split(' ')[0]!)).toBe(ends[i]!.declarer);
    });
  });
});

describe('the plan', () => {
  it('shows real hands with the numbers of the rule', () => {
    for (const h of PLAN_HANDS) {
      const all = [...H(h.hand), ...H(h.skat)];
      expect(new Set(all).size).toBe(12);
      expect(H(h.lose)).toHaveLength(h.losers);
      for (const c of H(h.lose)) expect(H(h.hand)).toContain(c);
      const [trumps, points, losers, cost] = planNumbers(h);
      expect(points).toBe(sumPoints(H(h.skat)));
      expect(cost).toBe(losers * 10);
      const named = (h.whyTrumps.match(/[♦♥♠♣](?:10|[789QKAJ])/g) ?? []).map(parseCard);
      expect(named).toHaveLength(trumps);
      for (const c of named) {
        expect(isTrump(c, CLUBS)).toBe(true);
        expect(all).not.toContain(c);
      }
    }
    expect(PLAN_HANDS.map((h) => 120 - planNumbers(h)[3])).toEqual([90, 70, 60]);
    // The second hand is the one of the annotated game.
    expect(H(PLAN_HANDS[1]!.hand).sort()).toEqual(replay(LIMIT_GAME)[4]!.hands[0].slice().sort());
  });

  it('keeps the table of lost tricks consistent', () => {
    let before = 2;
    for (const [, n, won] of LOST_TRICKS) {
      expect(won / n).toBeLessThanOrEqual(before);
      before = won / n;
    }
    expect(LOST_TRICKS.reduce((n, t) => n + t[1], 0)).toBeLessThanOrEqual(LOST_GAMES);
  });
});

describe('trumps and odds', () => {
  it('shows complete hands for every jack holding, the best card first', () => {
    for (const t of TRUMP_STARTS) {
      const hand = [...H(t.trumps), ...H(START_SIDE)];
      expect(new Set([...hand, ...H(START_SKAT)]).size).toBe(12);
      expect(H(t.trumps).every((c) => isTrump(c, CLUBS))).toBe(true);
      expect(H(t.trumps).filter((c) => (c & 7) === 7)).toHaveLength(t.jacks.length);
      expect(t.lost[0]![0]).toBe(t.lead);
      expect(t.lost.every(([c, n]) => hand.includes(parseCard(c)) && n <= START_N)).toBe(true);
      expect(Math.min(...t.lost.map((x) => x[1]))).toBe(t.lost[0]![1]);
    }
  });

  it('quotes exact odds', () => {
    const three = splits(4);
    expect(three.map((s) => s.more)).toEqual([3, 2, 4]);
    expect(splits(5)[0]).toMatchObject({ more: 3, fewer: 2 });
    expect(splits(5).find((s) => s.more === 4)!.chance).toBeGreaterThan(0.25);
    expect(ACE_HOLDINGS.map((h) => Math.round(1000 * aceChance(h)) / 10)).toEqual([
      98.9, 96.7, 91.3, 78.9, 52.6, 69.7, 41.8,
    ]);
    expect(Math.round(100 * goesRound(2, 1))).toBe(97);
    expect(Math.round(100 * goesRound(4, 1))).toBe(79);
  });

  it('gives up the bare nine when all three missing trumps sit on the left', () => {
    // Seven trumps, ♣J has been led: ♣Q from the left, ♦7 from the right. In the skat ♦10 ♦Q.
    const me = H('DJ CA C10 C9 C8 C7 HA H8 S9');
    const rest = H('HK H10 HQ H9 H7 SK S10 SQ SA S8 S7 DA DK D9 D8');
    const random = rng(5);
    const wins = new Map<string, number>();
    const N = 150;
    for (let i = 0; i < N; i++) {
      const d = shuffled(rest, random);
      const left = [...H('SJ HJ CK'), ...d.slice(0, 6)];
      load({
        game: CLUBS,
        declarer: 0,
        hands: [toMask(me), toMask(left), toMask(d.slice(6))],
        leader: 0,
        trick: [],
        points: 18,
      });
      for (const c of fromMask(movesReaching(61))) wins.set(cardCode(c), (wins.get(cardCode(c)) ?? 0) + 1);
    }
    const share = (c: string): number => (100 * (wins.get(c) ?? 0)) / N;
    expect(Math.abs(share('S9') - 89)).toBeLessThan(8);
    expect(Math.abs(share('C8') - 74)).toBeLessThan(11);
    expect(Math.abs(share('HA') - 55)).toBeLessThan(12);
  });

  it('says about aces first what the lab found', () => {
    const t = labTest('draw-trumps');
    for (const g of ['5 trumps', '6 trumps', '7 or more']) {
      const x = labGroup(t.played, g);
      expect(x.first).toBeGreaterThan(x.second);
      expect(Math.round(100 * x.se)).toBeGreaterThanOrEqual(4);
      expect(Math.round(100 * x.se)).toBeLessThanOrEqual(5);
    }
    // "no measurable difference" with two or three side aces, "four deals out of five" unchanged
    const aces = labGroup(t.played, 'two or three');
    expect(Math.abs(aces.diff)).toBeLessThan(2 * aces.se);
    expect(Math.abs(t.played.decided - 0.2)).toBeLessThan(0.03);
    expect(t.openCards.diff).toBeGreaterThan(3 * t.openCards.se);
    expect(pct(t.openCards.diff)).toBeGreaterThan(1);
  });
});

describe('the counting drill', () => {
  it('has legal tricks and one right answer each', () => {
    for (const t of TAPES) {
      const f = tapeFacts(t);
      const all = [...H(t.hand), ...H(t.skat)];
      expect(new Set(all).size).toBe(12);
      const theirs = f.tricks.flatMap((x) => x.cards.filter((_, i) => (x.leader + i) % 3 !== 0));
      expect(new Set([...all, ...theirs]).size).toBe(12 + theirs.length);
      expect(f.trumpsOut).toBeGreaterThanOrEqual(0);
      expect(pointChoices(f).filter((n) => n === f.points)).toHaveLength(1);
      expect(new Set(pointChoices(f)).size).toBe(4);
      const taken = f.tricks.filter((x) => winningIndex(x.cards, t.game) === (3 - x.leader) % 3);
      expect(taken.reduce((n, x) => n + x.points, sumPoints(H(t.skat)))).toBe(f.points);
      // Nobody follows suit after having shown out of it.
      const out = [0, 0, 0];
      for (const x of f.tricks) {
        const lead = leadOf(x.cards[0]!, t.game);
        x.cards.forEach((c, i) => {
          const seat = (x.leader + i) % 3;
          expect((out[seat]! >> leadOf(c, t.game)) & 1, `${cardCode(c)}`).toBe(0);
          if (leadOf(c, t.game) !== lead) out[seat]! |= 1 << lead;
        });
      }
    }
  });
});

describe('the quiz', () => {
  it('has one right option per question', () => {
    expect(QUESTIONS.length).toBeGreaterThanOrEqual(8);
    expect(QUESTIONS.length).toBeLessThanOrEqual(10);
    for (const q of QUESTIONS) {
      expect(q.options[q.answer]).toBeTruthy();
      expect(new Set(q.options).size).toBe(q.options.length);
      if (q.cards) expect(H(q.cards).length).toBeGreaterThan(0);
    }
  });

  it('trumps the fat trick with the ace', () => {
    const p = shares({
      game: 'C',
      declarer: 0,
      hands: ['CJ CA C8 H9', 'SJ HA DK', 'HJ H10 DQ'],
      skat: 'D10 D8',
      leader: 1,
      trick: 'SA S10',
      declarerHas: 20,
    });
    expect(Math.max(...p.values())).toBe(p.get('CA'));
    expect(p.get('CA')!).toBeGreaterThan(p.get('C8')!);
  });

  it('throws the last loser on an empty trick', () => {
    const p = shares({
      game: 'C',
      declarer: 0,
      hands: ['C8 SA H7', 'HA S10', 'H10 DQ'],
      skat: 'DK D8',
      leader: 1,
      trick: 'D9 D7',
      declarerHas: 32,
    });
    expect(Math.max(...p.values())).toBe(p.get('H7'));
    expect(p.get('H7')!).toBeGreaterThan(p.get('C8')!);
  });
});

it('reproduces the first-trump table roughly (slow, set SLOW=1)', { skip: !process.env['SLOW'] }, () => {
  for (const t of TRUMP_STARTS) {
    const hand = [...H(t.trumps), ...H(START_SIDE)];
    const skat = H(START_SKAT);
    const rest = Array.from({ length: 32 }, (_, c) => c).filter(
      (c) => !hand.includes(c) && !skat.includes(c),
    );
    const lost = new Map<string, number>(t.lost.map(([c]) => [c, 0]));
    const N = 60;
    let seed = 7;
    for (let i = 0; i < N; i++) {
      const deck = [...rest];
      for (let k = deck.length - 1; k > 0; k--) {
        seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
        const j = seed % (k + 1);
        [deck[k], deck[j]] = [deck[j]!, deck[k]!];
      }
      for (const [c] of t.lost) {
        const first = parseCard(c);
        load({
          game: CLUBS,
          declarer: 0,
          hands: [toMask(hand.filter((x) => x !== first)), toMask(deck.slice(0, 10)), toMask(deck.slice(10))],
          leader: 0,
          trick: [first],
          points: sumPoints(skat),
        });
        if (solve() < 61) lost.set(c, lost.get(c)! + 1);
      }
    }
    for (const [c, n] of t.lost)
      expect(Math.abs((100 * lost.get(c)!) / N - (100 * n) / START_N), `${t.trumps} ${c}`).toBeLessThan(14);
  }
});

it('knows the legal cards of every position', () => {
  for (const s of Object.values(KREUZ_SPOTS) as Spot[]) {
    const legal = legalCards(H(s.hands[0]), H(s.trick), CLUBS).map(cardCode).sort();
    expect([...openSpot(s).keys()].sort()).toEqual(legal);
  }
});
