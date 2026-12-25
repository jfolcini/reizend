/** Level 3: the counts, the odds, the discards and every card of the annotated game that a machine can check. */
import { h } from 'preact';
import renderToString from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import handcount from '../data/lab/handcount.json' with { type: 'json' };
import sayingsLab from '../data/lab/sayings.json' with { type: 'json' };
import seats from '../data/lab/seats.json' with { type: 'json' };
import worth from '../data/lab/worth.json' with { type: 'json' };
import { openValues } from '../src/ai/direct.ts';
import { countGrand, countSuitGame } from '../src/ai/handcount.ts';
import { load, reaches } from '../src/ai/solver.ts';
import { FORTY_FIVE, PIK_GAMES } from '../src/content/games/pik.ts';
import { skatHolds } from '../src/content/odds.ts';
import { saying } from '../src/content/sayings.ts';
import { parseActions, replay, startOf } from '../src/content/walkthrough.ts';
import {
  apply,
  type Card,
  CLUBS,
  contract,
  DECK,
  DIAMONDS,
  type Game,
  GRAND,
  gameValue,
  HEARTS,
  isTrump,
  matadors,
  parseCard,
  parseCards,
  pointsBySide,
  RA,
  rankOf,
  rng,
  SPADES,
  SUIT_LETTER,
  type Suit,
  shuffled,
  sumPoints,
  toMask,
} from '../src/engine/index.ts';
import Pik, {
  DISCARDS,
  HAND_OR_SKAT,
  HANDS,
  LOOK,
  MARK,
  ODDS_HAND,
  ODDS_WINS,
  ORDER,
  PRESETS,
  page,
  QUESTIONS,
  SUITS,
} from '../src/lessons/pik.tsx';
import {
  comment,
  discardFacts,
  losersIn,
  pairKey,
  ratePairs,
  whyNot,
} from '../src/ui/widgets/DiscardTable.tsx';
import { countOnCards, half } from '../src/ui/widgets/HandJudge.tsx';
import { COUNT_ROWS, cell, LINE } from '../src/ui/widgets/LabHands.tsx';
import { average } from '../src/ui/widgets/LookOrLeave.tsx';
import { inWords } from '../src/ui/widgets/SkatOdds.tsx';

const SUIT_GAMES = [DIAMONDS, HEARTS, SPADES, CLUBS] as const;
const total = (cards: string, game: Game, forehand = false): number =>
  countSuitGame(parseCards(cards), game, forehand).total;
const value = (cards: string, game: Game, extra = {}): number =>
  gameValue(parseCards(cards), contract(game, extra)).value;
/** Best suit by the club count, the dearer one if two are equal. */
const bestSuit = (hand: readonly Card[], forehand: boolean): { total: number; game: Suit } => {
  let best = { total: -1, game: DIAMONDS as Suit };
  for (const game of SUIT_GAMES) {
    const n = countSuitGame(hand, game, forehand).total;
    if (n >= best.total) best = { total: n, game };
  }
  return best;
};

describe('the annotated game', () => {
  const states = replay(FORTY_FIVE);
  const end = states.at(-1)!;
  const step = (cards: string) => FORTY_FIVE.steps.find((s) => s.do === cards)!;

  it('ends 74 to 46 for 22', () => {
    expect(end.phase).toBe('done');
    expect(end.result).toMatchObject({ won: true, declarerPoints: 74, defenderPoints: 46, score: 22 });
    expect(PIK_GAMES).toContain(FORTY_FIVE);
  });

  it('says the right counts in its comments', () => {
    const counts: [string, number, number, RegExp?][] = [
      ['D7 DA S10', 34, 0, /21 points.*34 with the skat/],
      ['S9 S8 DJ', 34, 2, /Two points/],
      ['HA H7 CA', 34, 24, /22 points/],
      ['H10 H8 DK', 34, 38, /They have 38/],
      ['HK H9 D8', 34, 42, /They have 42, you have 34/],
      ['C10 SA C7', 55, 42, /21 points\. You have 55/],
      ['CJ SQ S7', 60, 42, /You have 60/],
      ['HJ C8 SJ', 60, 46, /Four points, 46 for them/],
      ['CK SK C9', 68, 46, /68/],
      ['HQ D9 DQ', 74, 46, /74 to 46/],
    ];
    expect(FORTY_FIVE.steps.filter((s) => s.do?.split(' ').length === 3)).toHaveLength(10);
    for (const [cards, mine, theirs, text] of counts) {
      const i = FORTY_FIVE.steps.findIndex((s) => s.do === cards);
      const g = states[i + 1]!;
      const { declarer, defenders } = pointsBySide(g);
      expect([declarer + sumPoints(g.skat), defenders], cards).toEqual([mine, theirs]);
      if (text) expect(FORTY_FIVE.steps[i]!.text, cards).toMatch(text);
    }
    expect(sumPoints(parseCards('CQ D10'))).toBe(13);
  });

  it('counts the hand and the losers as it says', () => {
    const [you] = FORTY_FIVE.hands;
    expect(total(you, SPADES)).toBe(9.5);
    expect(value(you, SPADES)).toBe(22);
    expect(countGrand(parseCards(you), false).total).toBe(4);
    // Three hearts for ace, ten and king, fifteen more thrown on them, and two small trump tricks.
    expect(sumPoints(parseCards('HA H10 HK'))).toBe(25);
    expect(sumPoints(parseCards('CA DK D8'))).toBe(15);
    expect(sumPoints(parseCards('S9 S8 DJ HJ C8 SJ'))).toBe(6);
    // When ♣10 is led, five clubs are still in play, so four more are out.
    const before = states[FORTY_FIVE.steps.findIndex((s) => s.do === 'C10 SA C7')]!;
    expect(before.hands[1]).toHaveLength(5);
    expect([...before.hands[1]!, ...before.hands[2]!].filter((c) => c >= 24 && c !== 31)).toHaveLength(5);
    // Right leads ♣10 from five cards. One of the other four is ♠J, so at most three of the missing clubs are there.
    expect(before.hands[2]).toHaveLength(5);
    expect(before.hands[2]).toEqual(expect.arrayContaining(parseCards('C10 SJ')));
    expect(step('C10 SA C7').ask!.options[0]!.why).toMatch(/Four clubs.*Right has four cards left.*♠J/);
  });

  it('has an auction that fits the cards', () => {
    const [you, left, right] = FORTY_FIVE.hands.map((x) => parseCards(x));
    expect(matadors(right!, HEARTS)).toEqual({ with: false, count: 1 });
    expect(gameValue(right!, contract(HEARTS)).value).toBe(20);
    expect(right).toContain(parseCard('SJ'));
    const r = bestSuit(right!, false);
    expect(r.game).toBe(HEARTS);
    expect(r.total).toBeGreaterThanOrEqual(8);
    expect(bestSuit(left!, true).total).toBeLessThan(7.5);
    expect(bestSuit(you!, false)).toEqual({ total: 9.5, game: SPADES });
  });

  it('asks questions with exactly one right answer and known sayings', () => {
    const asks = FORTY_FIVE.steps.filter((s) => s.ask);
    expect(asks).toHaveLength(4);
    for (const s of asks) expect(s.ask!.options.filter((o) => o.right)).toHaveLength(1);
    for (const s of FORTY_FIVE.steps) if (s.say) saying(s.say);
  });

  it('is played well by all three, as the solver sees it', () => {
    let g = startOf(FORTY_FIVE);
    let lost = 0;
    for (const a of FORTY_FIVE.steps.flatMap((s) => (s.do ? parseActions(s.do) : []))) {
      if (a.type === 'play') {
        const mine = (g.leader + g.trick.length) % 3 === g.declarer;
        const values = openValues(g);
        const all = values.map((v) => v.declarerPoints);
        const best = mine ? Math.max(...all) : Math.min(...all);
        const loss = Math.abs(values.find((v) => v.card === a.card)!.declarerPoints - best);
        // Three points: with open cards Left would trump the king of the partner with ♠Q, which gets pulled anyway.
        const allowed = g.tricks.length === 4 ? 3 : 1;
        expect(loss, `card ${a.card} in trick ${g.tricks.length + 1}`).toBeLessThanOrEqual(allowed);
        if (loss === 3) {
          const queen = values.find((v) => v.card === parseCard('SQ'))!;
          expect(queen.declarerPoints).toBe(best);
        }
        lost += loss;
      }
      g = apply(g, a);
    }
    expect(lost).toBeLessThanOrEqual(4);
  });

  it('puts two good cards away, given what the auction said', () => {
    // Deals that fit: Right has ♠J and hearts worth a careful 20, Left has nothing worth a bid.
    const twelve = [...parseCards(FORTY_FIVE.hands[0]), ...parseCards(FORTY_FIVE.skat)];
    const rest = DECK.filter((c) => !twelve.includes(c));
    const random = rng(2025);
    const wins: Record<string, number> = { 'CQ D10': 0, 'HQ D10': 0, 'H7 D10': 0, 'H9 H8': 0 };
    let deals = 0;
    while (deals < 100) {
      const d = shuffled(rest, random);
      const right = d.slice(0, 10);
      if (!right.includes(parseCard('SJ'))) continue;
      const his = bestSuit(right, false);
      if (his.game !== HEARTS || his.total < 7 || his.total > 10) continue;
      const left = d.slice(10);
      if (bestSuit(left, true).total > 7.5) continue;
      deals++;
      for (const pair of Object.keys(wins)) {
        const away = parseCards(pair);
        load({
          game: SPADES,
          declarer: 0,
          hands: [toMask(twelve.filter((c) => !away.includes(c))), toMask(left), toMask(right)],
          leader: 1,
          trick: [],
          points: sumPoints(away),
        });
        if (reaches(61)) wins[pair]!++;
      }
    }
    // Against perfect defense nothing comes close to ♣Q ♦10, as the text says.
    for (const pair of ['HQ D10', 'H7 D10', 'H9 H8'])
      expect(wins['CQ D10']! - wins[pair]!, pair).toBeGreaterThan(15);
  });
});

describe('the club count on the cards', () => {
  it('is the same as the one the computer players use', () => {
    const random = rng(11);
    for (let i = 0; i < 3000; i++) {
      const hand = shuffled(DECK, random).slice(0, 10);
      const forehand = i % 2 === 0;
      for (const game of SUIT_GAMES) {
        const c = countOnCards(hand, game, forehand);
        expect(c.total).toBe(countSuitGame(hand, game, forehand).total);
        const onCards = [...c.perCard.values()].reduce((a, b) => a + b, 0);
        expect(onCards + (forehand ? 0.5 : 0)).toBe(c.total);
      }
    }
    expect([0, 0.5, 1, 8.5, 12].map(half)).toEqual(['0', '½', '1', '8½', '12']);
  });

  it('agrees with the verdicts at the top of the page', () => {
    for (const x of HANDS) {
      const cards = parseCards(x.cards);
      expect(cards).toHaveLength(10);
      const n = countSuitGame(cards, x.game, x.forehand).total;
      expect(bestSuit(cards, x.forehand).total, x.cards).toBe(n);
      expect(x.play, x.cards).toBe(n >= 8.5);
      expect(x.play, x.cards).toBe(x.won / 100 >= LINE);
      if (!x.verdict.includes('grandmother')) expect(x.verdict).toContain(String(x.won));
    }
    expect(sumPoints(parseCards(HANDS[0]!.cards))).toBe(37);
    const trumps = (i: number): number =>
      parseCards(HANDS[i]!.cards).filter((c) => isTrump(c, HANDS[i]!.game)).length;
    expect([0, 1, 2, 3, 4].map(trumps)).toEqual([4, 7, 5, 5, 7]);
  });

  it('puts the example exactly on the mark', () => {
    expect(total(MARK, SPADES)).toBe(8.5);
    const { perCard } = countOnCards(parseCards(MARK), SPADES, false);
    expect(perCard.get(parseCard('CJ'))).toBe(2);
    expect(perCard.get(parseCard('SA'))).toBe(2);
    expect(perCard.get(parseCard('CA'))).toBe(1);
    expect(perCard.get(parseCard('H10'))).toBe(0.5);
  });
});

describe('what the lab says', () => {
  it('puts the edge at eight and a half', () => {
    const win = (count: number): number => handcount.suit.find((r) => r.count === count)!.win;
    expect(win(8.5)).toBeLessThan(LINE);
    expect(win(9)).toBeGreaterThan(LINE);
    for (const from of [7.5, 8, 8.5]) {
      const step = win(from + 1) - win(from);
      expect(step, String(from)).toBeGreaterThan(0.15);
      expect(step, String(from)).toBeLessThan(0.27);
    }
    expect(COUNT_ROWS.every((r) => r.se < 0.055 && r.se > 0.015)).toBe(true);
    expect(worth.shortCount.exactly7half.win).toBeGreaterThan(LINE);
    expect(worth.shortCount.exactly7.win).toBeLessThan(LINE);
    expect(Math.abs(worth.shortCount.ranking.clubCount - worth.shortCount.ranking.shortCount)).toBeLessThan(
      0.02,
    );
  });

  it('prefers one more trump to one more ace, everywhere in the table', () => {
    for (const t of [4, 5, 6])
      for (const a of [0, 1, 2]) {
        const [trump, ace] = [cell(t + 1, a).win, cell(t, a + 1).win];
        expect(trump, `${t} trumps, ${a} aces`).toBeGreaterThan(ace);
      }
    expect(cell(6, 0).win).toBeGreaterThan(LINE);
    expect(cell(5, 0).win).toBeLessThan(LINE);
    expect(Math.round(100 * cell(5, 1).win)).toBe(66);
    expect(Math.round(100 * cell(6, 0).win)).toBe(81);
    expect(cell(5, 2).win).toBeGreaterThan(LINE);
    expect([0, 1, 2].every((a) => cell(4, a).win < LINE) && cell(4, 3).win > LINE).toBe(true);
    // Pictures: king, queen and a small card were not worth anything measurable, a king next to a ten was.
    const item = (start: string) => worth.items.find((x) => x.item.startsWith(start))!;
    expect(item('king, queen').fitted).toBeLessThan(item('king, queen').se!);
    expect(item('ten with king').fitted).toBeGreaterThan(item('ten without').fitted);
  });

  it('finds no curse on middlehand, and a use for the lonely ten', () => {
    const m = seats.seats.find((s) => s.seat === 'middlehand')!;
    expect(Math.abs(m.shareOfLosses - m.shareOfGames)).toBeLessThan(0.03);
    expect(m.shareOfLosses).toBeLessThan(0.4);
    const played = (id: string) =>
      sayingsLab.tests.find((x) => x.id === id)!.played as { diff: number; se: number };
    expect(played('ten').diff).toBeGreaterThan(2 * played('ten').se);
    expect(played('void').diff).toBeLessThan(2 * played('void').se);
  });
});

describe('the skat', () => {
  it('quotes exact odds', () => {
    const useful = PRESETS.map((p) => parseCards(p.cards));
    const mine = parseCards(ODDS_HAND);
    expect(mine).toHaveLength(10);
    expect(total(ODDS_HAND, SPADES)).toBe(8);
    for (const cards of useful) expect(cards.some((c) => mine.includes(c))).toBe(false);
    expect(useful.map((c) => c.length)).toEqual([9, 3, 1]);
    // Every trump and every ace that is not in the hand, and nothing else.
    expect(new Set(useful[0])).toEqual(
      new Set(DECK.filter((c) => !mine.includes(c) && (isTrump(c, SPADES) || rankOf(c) === RA))),
    );
    expect(skatHolds(9, 1)).toBeCloseTo(0.662, 3);
    expect(skatHolds(9, 2)).toBeCloseTo(0.156, 3);
    expect(1 / skatHolds(9, 2)).toBeCloseTo(6.4, 1);
    expect(skatHolds(4, 1)).toBeCloseTo(0.338, 3);
    expect(skatHolds(7, 1)).toBeGreaterThan(0.5);
    expect([inWords(0.662), inWords(0.338), inWords(0.545)]).toEqual([
      'two times in three',
      'one time in three',
      'every other time',
    ]);
    // Two are needed: with one of them the hand stays below the line.
    expect(ODDS_WINS[1]! / 100).toBeLessThan(LINE);
    expect(ODDS_WINS[2]! / 100).toBeGreaterThan(LINE);
  });

  it('says from which count on a hand game pays', () => {
    const { rows, hands, perCount } = HAND_OR_SKAT;
    expect(rows.length * perCount).toBe(hands);
    // "Up to ten points picking up brought more on average, from eleven on the hand game did."
    for (const {
      count,
      average: [pick, hand],
    } of rows) {
      if (count <= 10) expect(pick, String(count)).toBeGreaterThan(hand);
      if (count >= 11) expect(hand, String(count)).toBeGreaterThan(pick);
    }
    const nine = rows.find((r) => r.count === 9.5)!;
    expect(QUESTIONS.at(-1)!.why).toContain(
      `picking up won ${nine.wins[0]} of 100 games, the hand game ${nine.wins[1]}`,
    );
  });

  it('compares picking up and leaving it by the right values', () => {
    const rows = LOOK.map((x) => {
      const [pick, hand] = [value(x.cards, x.game), value(x.cards, x.game, { hand: true })];
      return { pick, hand, better: average(hand, x.hand) > average(pick, x.pickup) ? 'hand' : 'pickup' };
    });
    expect(rows).toEqual([
      { pick: 22, hand: 33, better: 'pickup' },
      { pick: 48, hand: 60, better: 'hand' },
    ]);
    expect(average(20, 1)).toBe(20);
    expect(average(20, 0)).toBe(-40);
    expect(average(20, 2 / 3)).toBeCloseTo(0, 9);
  });
});

describe('the two cards that go', () => {
  const playable = (cards: readonly Card[], game: Suit): Card[] =>
    cards.filter((c) => !isTrump(c, game) && rankOf(c) !== RA);

  it('has a played result for every pair somebody might think of', () => {
    expect(DISCARDS.length).toBeGreaterThanOrEqual(5);
    for (const d of DISCARDS) {
      const cards = parseCards(d.cards);
      expect(new Set(cards).size, d.id).toBe(12);
      const rated = ratePairs(d);
      const keys = rated.map((r) => `${r.game} ${r.key}`);
      expect(new Set(keys).size, d.id).toBe(keys.length);
      for (const game of d.games) {
        const free = playable(cards, game);
        for (let i = 0; i < free.length; i++)
          for (let j = i + 1; j < free.length; j++)
            expect(keys, `${d.id} ${SUIT_LETTER[game]}`).toContain(`${game} ${pairKey(free[i]!, free[j]!)}`);
      }
      for (const r of rated) {
        expect(parseCards(r.key).every((c) => cards.includes(c))).toBe(true);
        expect(r.win).toBeGreaterThan(0);
        expect(r.win).toBeLessThanOrEqual(100);
      }
      for (const note of Object.keys(d.notes)) {
        const [a, b, c] = note.split(' ');
        const pair = parseCards(c ? `${b} ${c}` : `${a} ${b}`);
        const key = pairKey(pair[0]!, pair[1]!);
        expect(c ? `${a} ${key}` : key, `${d.id}: spelled like the key`).toBe(note);
        expect(
          rated.some((r) => r.key === key && (!c || SUIT_LETTER[r.game] === a)),
          note,
        ).toBe(true);
      }
    }
  });

  it('recommends what won most often', () => {
    const best = Object.fromEntries(DISCARDS.map((d) => [d.id, ratePairs(d)[0]!]));
    expect(best['two-tens']!.key).toBe('H10 D10');
    expect(best['twenty-one']!.key).toContain('S10');
    expect(best['king-and-ten']!.key).toBe('CK S10');
    // Closing hearts and saving both queens came out level: no automatic answer.
    const weak = ratePairs(DISCARDS.find((d) => d.id === 'weak-pairs')!);
    expect(weak.slice(0, 2).map((x) => x.key)).toEqual(expect.arrayContaining(['HQ DQ', 'HQ H8']));
    expect(weak[0]!.win - weak[1]!.win).toBeLessThanOrEqual(4);
    expect(weak.at(-1)!.key).toBe('CA C7');
    expect(best['which-suit']!.game).toBe(CLUBS);
    // No discard repairs the wrong suit.
    const suit = ratePairs(DISCARDS.find((d) => d.id === 'which-suit')!);
    const wins = (g: Suit): number[] => suit.filter((x) => x.game === g).map((x) => x.win);
    expect(Math.max(...wins(DIAMONDS))).toBeLessThan(Math.min(...wins(CLUBS)) - 20);
    // Two trumps in the skat are the worst idea of all.
    const seven = ratePairs(DISCARDS.find((d) => d.id === 'seven-trumps')!);
    expect(parseCards(seven.at(-1)!.key).every((c) => isTrump(c, SPADES))).toBe(true);
    expect(seven[0]!.win / 100).toBeGreaterThan(LINE);
    expect(seven.at(-1)!.win).toBeLessThan(50);
  });

  it('states facts about a pair that are true', () => {
    const d = DISCARDS.find((x) => x.id === 'two-tens')!;
    const cards = parseCards(d.cards);
    expect(discardFacts(cards, parseCards('H10 D10'), SPADES)).toEqual([
      '20 points in the skat',
      'no diamonds left, so you can trump',
      'outside losers: ♣9, ♥9 ♥7',
    ]);
    // Ace and king are as good as ace and ten once the ten is put away.
    expect(losersIn(parseCards('CA CK C7'), parseCards('C10'), CLUBS)).toEqual(parseCards('C7'));
    expect(losersIn(parseCards('CA CK C7'), [], CLUBS)).toEqual(parseCards('CK C7'));
    expect(whyNot(parseCards('S8 S7'), SPADES)).toMatch(/are trumps/);
    expect(whyNot(parseCards('SJ D7'), HEARTS)).toMatch(/♠J is a trump/);
    expect(whyNot(parseCards('CA D7'), SPADES)).toMatch(/♣A would win a trick/);
    // Every played pair with an ace, and every pair in the wrong suit, says what is wrong with it.
    for (const x of DISCARDS) {
      const all = ratePairs(x);
      for (const mine of all) {
        const text = comment(x, all, mine);
        if (mine.game !== all[0]!.game) expect(text).toMatch(/The suit was the mistake.*72/);
        else if (parseCards(mine.key).some((c) => rankOf(c) === RA)) expect(text, mine.key).toBeTruthy();
      }
    }
    for (const x of ORDER) {
      const [held, away] = [parseCards(x.cards), parseCards(x.away)];
      expect(away.every((c) => held.includes(c))).toBe(true);
    }
  });
});

describe('suits and quiz', () => {
  it('compares two suits fairly', () => {
    const length = (cards: string, g: Suit): number => parseCards(cards).filter((c) => isTrump(c, g)).length;
    expect([length(SUITS[0]!.cards!, CLUBS), length(SUITS[0]!.cards!, DIAMONDS)]).toEqual([7, 5]);
    expect([length(SUITS[1]!.cards!, CLUBS), length(SUITS[1]!.cards!, DIAMONDS)]).toEqual([5, 5]);
    for (const q of SUITS) {
      expect(parseCards(q.cards!)).toHaveLength(10);
      expect(q.options[q.answer]).toMatch(/clubs/);
      expect(q.won[1]).toBeGreaterThan(q.won[0]);
    }
  });

  it('has quiz answers that can be recomputed', () => {
    expect(QUESTIONS.length).toBeGreaterThanOrEqual(8);
    expect(QUESTIONS.length).toBeLessThanOrEqual(10);
    const [middle, hearts, , equal] = QUESTIONS;
    expect(bestSuit(parseCards(middle!.cards!), false).total).toBeLessThan(7);
    expect(countOnCards(parseCards(middle!.cards!), DIAMONDS, false).steps[0]!.points).toBe(4);
    expect(hearts!.options[hearts!.answer]).toBe(half(total(hearts!.cards!, HEARTS)));
    const trumps = (g: Suit): number => parseCards(equal!.cards!).filter((c) => isTrump(c, g)).length;
    expect([trumps(CLUBS), trumps(SPADES)]).toEqual([5, 5]);
    expect(sumPoints(parseCards('C10 CK'))).toBe(14);
    for (const q of [...SUITS, ...QUESTIONS]) {
      expect(new Set(q.options).size).toBe(q.options.length);
      expect(q.options[q.answer]).toBeTruthy();
      if (q.cards) expect(parseCards(q.cards)).toHaveLength(10);
    }
  });
});

describe('the page', () => {
  it('renders, with unique anchors and a short description', () => {
    const html = renderToString(h(Pik, {}));
    const ids = [...html.matchAll(/<(?:section|div) class="[^"]*" id="([^"]+)"/g)].map((m) => m[1]);
    expect(ids).toContain('discard');
    expect(new Set(ids).size).toBe(ids.length);
    for (const [, anchor] of html.matchAll(/<a href="#([a-z]+)"/g)) expect(ids).toContain(anchor);
    expect(page.description.length).toBeLessThan(500);
    expect(GRAND).toBe(4);
  });
});
