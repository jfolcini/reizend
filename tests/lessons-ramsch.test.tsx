/** Everything lesson 8 claims about cards, points and odds is recomputed here or compared with the measured data. */
import { renderToString } from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import kontra from '../data/lab/kontra.json' with { type: 'json' };
import hands from '../data/lab/ramsch-hands.json' with { type: 'json' };
import lab from '../data/lab/ramsch-lesson.json' with { type: 'json' };
import { adviseBid } from '../src/ai/bidding.ts';
import { adviseRamsch } from '../src/ai/ramschPlay.ts';
import { sureTrumpTricks } from '../src/coach/kontra.ts';
import { SAID, TABLE_QUESTIONS, TABLE_TALK } from '../src/content/house.ts';
import {
  apply,
  type Card,
  cardCode,
  cardText,
  contract,
  DECK,
  type GameState,
  HEARTS,
  isDud,
  isJack,
  isTrump,
  leadOf,
  newGame,
  PUB_RULES,
  parseCards,
  pointsOf,
  RAMSCH,
  rng,
  type Seat,
  settle,
  settleRamsch,
  shuffled,
  suitOf,
  trumpOrder,
  viewOf,
  whyNotKontra,
  winningIndex,
} from '../src/engine/index.ts';
import Ramsch, { BILL, MAXIMS, PUSH_WHY, QUESTIONS, SURE, WAY_OUT } from '../src/lessons/ramsch.tsx';
import { perDeal, verdict, WORDS } from '../src/ui/widgets/EvenPoint.tsx';
import { BY_TRUMPS, EVEN, holding } from '../src/ui/widgets/KontraOdds.tsx';
import { bestPush, CLOSE, PUSHES } from '../src/ui/widgets/PushPick.tsx';
import { AVERAGE, CARDS, DUDS, FORTY } from '../src/ui/widgets/RamschOdds.tsx';
import { rightAnswer } from '../src/ui/widgets/SayIt.tsx';

const H = parseCards;
const SEATS: readonly Seat[] = [0, 1, 2];
const html = renderToString(<Ramsch />);
const text = html
  .replace(/<span class="gl" lang="de">[^<]*<\/span>/g, '')
  .replace(/<[^>]+>/g, '')
  .replace(/\s+/g, ' ');

/** Deals the cards round one given hand. */
function around(cards: string, seat: Seat, seed = 1): GameState {
  const hand = H(cards);
  const rest = shuffled(
    DECK.filter((x) => !hand.includes(x)),
    rng(seed),
  );
  const [a, b, c] = SEATS.map((s) => (s === seat ? hand : rest.splice(0, 10)));
  return newGame(seed, 2, { hands: [a!, b!, c!], skat: [rest[0]!, rest[1]!] }, PUB_RULES);
}
const pairsOf = (cards: readonly Card[]): Card[][] =>
  cards.flatMap((a, i) => cards.slice(i + 1).map((b) => [a, b]));
/** Would somebody pass with these cards while two of them were still in the skat? */
function passesWithout(twelve: readonly Card[], skat: readonly Card[]): boolean {
  const ten = twelve.filter((c) => !skat.includes(c)).map(cardCode);
  return adviseBid(viewOf(around(ten.join(' '), 0), 0)).limit < 18;
}
const allPass = (g: GameState): GameState => SEATS.reduce((x) => apply(x, { type: 'pass' }), g);

describe('the page', () => {
  it('draws every number it has measured', () => {
    expect(text).not.toMatch(/NaN|undefined|null/);
  });
  it('explains Bock rounds in five sentences', () => {
    const bock = html.slice(html.indexOf('id="bock"'), html.indexOf('id="talk"'));
    const words = bock.replace(/<h2>.*?<\/h2>/, '').replace(/<[^>]+>/g, ' ');
    expect(words.match(/[.](?=\s|$)/g)).toHaveLength(5);
  });
  it('begins with two hands that nobody would bid with', () => {
    for (const { cards } of hands.passing)
      for (const seat of SEATS)
        expect(adviseBid(viewOf(around(cards, seat), seat)).limit, cards).toBeLessThan(18);
    const [bad, good] = hands.passing;
    expect(bad!.pays).toBeGreaterThan(0.5);
    expect(good!.pays).toBeLessThan(0.15);
    // "Kings and queens, no ace" and "three aces, seven small cards", a small card beside each ace.
    expect(H(bad!.cards).some((c) => cardCode(c).endsWith('A'))).toBe(false);
    const aces = H(good!.cards).filter((c) => cardCode(c).endsWith('A'));
    expect(aces).toHaveLength(3);
    expect(H(good!.cards).filter(isDud)).toHaveLength(7);
    for (const a of aces)
      expect(H(good!.cards).some((c) => isDud(c) && leadOf(c, RAMSCH) === leadOf(a, RAMSCH))).toBe(true);
  });
});

describe('questions before the first deal', () => {
  it('are seven, each with its answers in German', () => {
    expect(TABLE_QUESTIONS).toHaveLength(7);
    expect(text).toContain('The long version has seven');
    const said = [...TABLE_QUESTIONS.map((q) => q.de), ...TABLE_TALK.map(([de]) => de)];
    expect(new Set(said).size).toBe(said.length);
    for (const q of TABLE_QUESTIONS) {
      expect(q.de.endsWith('?') && q.en.endsWith('?'), q.de).toBe(true);
      expect(q.answers.length).toBeGreaterThan(1);
    }
  });
});

describe('Kontra and Re', () => {
  /** Clubs with one, 24. */
  const CLUBS = H('CJ CA CK C9 C8 HA H7 SK S9 D8 D7 H8');
  const score = (points: number, factor: number): number =>
    settle(CLUBS, contract(3), 18, { declarerPoints: points, declarerTricks: 6, defenderTricks: 4 }, factor)
      .score;

  it('cost what the table says', () => {
    BILL.forEach((b, i) => {
      const factor = WORDS[i]!.factor;
      expect([b.won, b.lost], b.said).toEqual([score(61, factor), score(60, factor)]);
    });
    expect(TABLE_QUESTIONS.at(-1)!.answers[1]!.means).toContain(String(-score(60, 4)));
  });

  it('break even when two of three games are won', () => {
    for (const { factor } of WORDS) {
      expect(perDeal(24, 200 / 3, factor)).toBeCloseTo(0);
      expect(perDeal(24, 100, factor)).toBe(score(61, factor));
      expect(perDeal(24, 0, factor)).toBe(score(60, factor));
    }
    for (let won = 40; won <= 95; won++) {
      const x = perDeal(24, won, 2);
      if (verdict(won).includes('About even')) expect(Math.abs(x)).toBeLessThan(1);
      else expect(verdict(won).includes('declarer wins'), String(won)).toBe(x > 0);
    }
  });

  it('move the line to four in five if only the lost games are doubled', () => {
    expect(text).toContain('four out of five');
    expect(0.8 * 24 - 0.2 * 2 * 2 * 24).toBeCloseTo(0);
  });

  it('need sure tricks: the table, and the rule above it for every holding of trumps', () => {
    for (const [cards, tricks] of SURE) expect(sureTrumpTricks(H(cards), HEARTS), cards).toBe(tricks);
    const all = trumpOrder(HEARTS);
    for (let mask = 1; mask < 1 << all.length; mask++) {
      const mine = all.filter((_, i) => (mask >> i) & 1);
      const covered = mine.some((c, i) => {
        const higher = all.indexOf(c) - i;
        return mine.length - i - 1 >= higher;
      });
      expect(sureTrumpTricks(mine, HEARTS) > 0, mine.map(cardCode).join(' ')).toBe(covered);
    }
  });
});

describe('when a Kontra pays', () => {
  const [all] = kontra.suit.all;

  it('is decided by the number of trumps, and four are the line', () => {
    const won = BY_TRUMPS.map((r) => r.won);
    expect(BY_TRUMPS.map((r) => r.label)).toEqual(['none', '1', '2', '3', '4', '5 or more']);
    const average = all!.declarerWins * 100;
    for (const t of [2, 3]) expect(won[t]!).toBeGreaterThan(average + 2);
    expect(EVEN - won[4]!).toBeGreaterThan(2);
    expect(EVEN - won[4]!).toBeLessThan(10);
    expect(won[5]!).toBeLessThan(50);
    expect(won[0]!).toBeLessThan(EVEN);
  });

  it('is hardly changed by sure tricks and aces, but by an empty suit', () => {
    const gap = holding('4 trumps, 1 sure trick') - holding('4 trumps, 2 sure tricks');
    expect(gap).toBeLessThan(2);
    expect(holding('0 aces outside') - holding('2 aces outside')).toBeLessThan(5);
    expect(
      holding('4 trumps, no empty side suit') - holding('4 trumps and an empty side suit'),
    ).toBeGreaterThanOrEqual(8);
    // Against a Grand two jacks need aces beside them, and nothing else is enough.
    expect(holding('2 jacks, no ace')).toBeGreaterThan(EVEN);
    expect(Math.abs(holding('2 jacks and an ace') - EVEN)).toBeLessThan(5);
    expect(holding('2 jacks and two or more aces')).toBeLessThan(50);
    for (const r of [...kontra.grand.byJacks.slice(0, 2), ...kontra.grand.byAces])
      expect(r.declarerWins * 100, r.hand).toBeGreaterThan(EVEN + 10);
    expect(() => holding('nine trumps')).toThrow(/measured/);
  });

  it('asks about real hands, sorted into yes, close and no with a margin', () => {
    expect(rightAnswer({ word: 'Kontra', won: 59 })).toBe('say');
    expect(rightAnswer({ word: 'Kontra', won: 66 })).toBe('close');
    expect(rightAnswer({ word: 'Kontra', won: 74 })).toBe('quiet');
    expect(rightAnswer({ word: 'Re', won: 74 })).toBe('say');
    expect(rightAnswer({ word: 'Re', won: 59 })).toBe('quiet');
    for (const h of SAID) {
      expect(new Set(H(h.cards)).size, h.story).toBe(10);
      expect(h.won, h.story).toBeGreaterThan(0);
    }
    expect(new Set(SAID.map(rightAnswer))).toEqual(new Set(['say', 'close', 'quiet']));
    // Two hands with the same four trumps, once with a diamond and once without.
    const trumps = (i: number) =>
      H(SAID[i]!.cards)
        .filter((c) => isTrump(c, HEARTS))
        .map(cardCode)
        .join(' ');
    expect(trumps(3)).toBe(trumps(2));
    expect(H(SAID[3]!.cards).some((c) => suitOf(c) === 0)).toBe(false);
    expect(H(SAID[1]!.cards).filter((c) => isTrump(c, HEARTS))).toHaveLength(5);
  });
});

describe('Ramsch', () => {
  it('is never paid with 40 points or fewer and always with 60 or more', () => {
    for (let a = 0; a <= 120; a++)
      for (let b = 0; a + b <= 120; b++) {
        const c = 120 - a - b;
        const most = Math.max(a, b, c);
        const pays = a === most && !(a === b && b === c);
        if (a <= 40) expect(pays, `${a} ${b} ${c}`).toBe(false);
        if (a >= 60) expect(pays, `${a} ${b} ${c}`).toBe(true);
      }
    const measured = lab.course.byOwnPoints;
    expect(measured[0]).toMatchObject({ from: 0, pays: 0 });
    expect(measured.at(-1)).toMatchObject({ from: 60, pays: 1 });
    expect(FORTY.map((r) => r.pays)).toEqual([...FORTY.map((r) => r.pays)].sort((x, y) => x - y));
  });

  it('is easier with sevens and with many duds, and hardest with jacks', () => {
    expect(CARDS).toHaveLength(8);
    const off = CARDS.map((c) => c.pays - AVERAGE);
    const [seven, eight, nine, queen, , ten, , jack] = off;
    expect(seven!).toBeLessThan(-4);
    expect(Math.min(...off)).toBe(seven);
    // The two longest bars to the right. By the number of cards a jack costs about twice as much as a ten.
    for (const x of [ten!, jack!]) expect(x).toBeGreaterThan(2);
    const from0to2 = (kind: 'jacks' | 'tens'): number => {
      const pays = (count: number) => lab.hands[kind].find((r) => r.count === count)!.pays;
      expect(pays(0) < pays(1) && pays(1) < pays(2), kind).toBe(true);
      return pays(2) - pays(0);
    };
    expect(from0to2('jacks') / from0to2('tens')).toBeGreaterThan(1.5);
    expect(from0to2('jacks') / from0to2('tens')).toBeLessThan(2.7);
    // "An eight or a nine alone is hardly better than a queen."
    for (const x of [eight!, nine!]) {
      expect(x).toBeLessThan(0);
      expect(queen! - x).toBeLessThan(3);
    }
    for (let i = 1; i < DUDS.length; i++) expect(DUDS[i]!.pays).toBeLessThan(DUDS[i - 1]!.pays);
  });

  it('costs more and more to be on lead: hardly anything at first, very much at the end', () => {
    const lead = lab.course.leaderPays;
    expect(lead).toHaveLength(10);
    expect(Math.max(...lead.slice(0, 5)) - Math.min(...lead.slice(0, 5))).toBeLessThan(0.1);
    expect(lead[9]!).toBeGreaterThan(0.65);
    expect(lead[7]! < lead[8]! && lead[8]! < lead[9]!).toBe(true);
    // "About ten points, the first as well as the eighth", and the last one the fattest.
    for (const x of lab.course.trickPoints.slice(0, 8)) expect(Math.abs(x - 10)).toBeLessThan(1.3);
    expect(lab.course.trickPoints[9]!).toBeGreaterThan(15);
    // Nobody marches after a plain deal.
    expect(lab.course.march).toBe(0);
  });

  it('makes a stopped march dear: one trick of 30 for me, the other nine for somebody else', () => {
    const trick = (winner: Seat, points: number) => ({ leader: winner, winner, points, cards: [] });
    const nine = Array.from({ length: 9 }, () => trick(1, 10));
    expect(settleRamsch([...nine, trick(1, 30)], [], 0).scores).toEqual([0, 120, 0]);
    expect(settleRamsch([trick(0, 30), ...nine], [], 0).scores).toEqual([0, -180, 0]);
    expect(text).toContain('from plus 120 to minus 180');
  });

  it('has one way out that is certain, however the hidden cards lie', () => {
    const mine = H(WAY_OUT.hand);
    const out = H(WAY_OUT.out);
    expect(out).toHaveLength(8);
    expect(out.some((c) => mine.includes(c) || isJack(c))).toBe(false);
    /** Can I be left with the trick, and can I get rid of it, over all layouts and all answers? */
    const outcomes = (lead: Card): Set<boolean> => {
      const seen = new Set<boolean>();
      const follow = (hand: readonly Card[]): readonly Card[] => {
        const same = hand.filter((c) => leadOf(c, RAMSCH) === leadOf(lead, RAMSCH));
        return same.length ? same : hand;
      };
      for (let left = 0; left < 256; left++)
        for (let right = 0; right < 256; right++) {
          if (left & right) continue;
          const a = out.filter((_, i) => (left >> i) & 1);
          const b = out.filter((_, i) => (right >> i) & 1);
          if (a.length !== 3 || b.length !== 3) continue;
          for (const x of follow(a))
            for (const y of follow(b)) seen.add(winningIndex([lead, x, y], RAMSCH) === 0);
        }
      return seen;
    };
    const [eight, king, nine] = [H('H8')[0]!, H('SK')[0]!, H('D9')[0]!];
    expect([...outcomes(eight)]).toEqual([false]);
    expect([...outcomes(king)]).toEqual([true]);
    expect([...outcomes(nine)]).toEqual([true]);
  });
});

describe('the maxims', () => {
  const measured = (id: string) => lab.maxims.find((m) => m.id === id)!;

  it('are called true, half true or wrong as they were measured', () => {
    for (const m of MAXIMS) {
      const { sheet, better, same, n } = measured(m.id);
      expect(n, m.id).toBeGreaterThanOrEqual(700);
      const worse = 1 - better - same;
      if (m.verdict === 'true') expect(sheet >= 2 && better >= 0.6, m.id).toBe(true);
      else if (m.verdict === 'wrong') expect(sheet <= -2 && worse >= 0.6, m.id).toBe(true);
      else expect(Math.abs(sheet), m.id).toBeLessThan(2.5);
    }
  });

  it('are explained with facts from the same measurement', () => {
    expect(measured('duck-thin-middle').sheet).toBeGreaterThan(2);
    expect(measured('duck-fat').better).toBeGreaterThan(0.9);
    expect(measured('jack-diamonds-early').sheet).toBeLessThan(measured('jack-early').sheet);
    const [most, less] = [measured('full-on-most').sheet, measured('full-on-less').sheet];
    expect(less).toBeGreaterThan(3);
    expect(Math.abs(most - less)).toBeLessThan(2.5);
    expect(measured('must-take-last').sheet).toBeGreaterThan(0);
    expect(measured('must-take-second').sheet).toBeLessThanOrEqual(0.5);
    const jackIn = measured('jack-in');
    expect(1 - jackIn.better - jackIn.same).toBeGreaterThan(0.6);
    expect(1 - jackIn.better - jackIn.same).toBeLessThan(0.75);
  });
});

describe('the price of passing', () => {
  it('is right about a thin game for 18', () => {
    // Four wins in ten: 18 each, against six losses at 36.
    expect(0.4 * 18 - 0.6 * 36).toBeCloseTo(-14.4);
    const few = hands.price.byDuds.filter((r) => r.duds <= 2);
    const many = hands.price.byDuds.filter((r) => r.duds >= 4);
    for (const r of few) expect(r.gameIsBetter, `${r.duds} duds`).toBeGreaterThan(0.4);
    for (const r of many) expect(r.gameIsBetter, `${r.duds} duds`).toBeLessThan(0.25);
  });
  it('cannot be doubled when both others have refused 18', () => {
    const start = newGame(3, 2, undefined, PUB_RULES);
    let g = apply(apply(start, { type: 'pass' }), { type: 'pass' });
    g = apply(apply(g, { type: 'bid', value: 18 }), { type: 'pickup' });
    const [a, b] = g.hands[0].filter((c) => !isJack(c));
    g = apply(g, { type: 'declare', contract: contract(HEARTS), discard: [a!, b!] });
    for (const s of [1, 2] as Seat[]) expect(whyNotKontra(viewOf(g, s))).toMatch(/passed at 18/);
  });
});

describe('Schieberamsch', () => {
  const rule = (name: string): number => {
    const rows = hands.rules.bySeat.filter((r) => r.rule === name);
    return rows.reduce((sum, r) => sum + r.pays, 0) / rows.length;
  };
  it('pays off when somebody looks and hands on what is expensive', () => {
    expect(rule('computer')).toBeLessThan(rule('expensive'));
    expect(rule('expensive')).toBeLessThan(rule('unseen') - 0.03);
    // The simple rule is the best of those that were tried.
    for (const other of ['uncovered', 'short'])
      expect(rule('expensive'), other).toBeLessThan(rule(other) + 0.01);
    // The later the turn, the better.
    const pays = SEATS.map(
      (seat) => hands.rules.bySeat.find((r) => r.seat === seat && r.rule === 'computer')!.pays,
    );
    expect(pays[0]! > pays[1]! && pays[1]! > pays[2]!).toBe(true);
  });
  it('is worth a look as soon as one card takes tricks, and the more the more of them there are', () => {
    const row = (danger: number) => hands.rules.byDanger.find((r) => r.danger === danger)!;
    expect(Math.abs(row(0).lookIsAhead)).toBeLessThan(2 * row(0).se);
    for (const n of [1, 2, 3]) {
      expect(row(n).lookIsAhead, String(n)).toBeGreaterThan(2 * row(n).se);
      expect(row(n).lookIsAhead, String(n)).toBeGreaterThan(row(n - 1).lookIsAhead);
    }
  });
  it('asks about hands of twelve that can come up, with one reason for each', () => {
    expect(PUSH_WHY).toHaveLength(PUSHES.length);
    PUSHES.forEach((h, i) => {
      const twelve = H(h.cards);
      expect(new Set(twelve).size).toBe(12);
      expect(
        pairsOf(twelve).some((skat) => passesWithout(twelve, skat)),
        h.cards,
      ).toBe(true);
      expect(h.choices).toHaveLength(4);
      for (const c of h.choices)
        expect(
          H(c.pair).every((x) => twelve.includes(x) && !isJack(x)),
          c.pair,
        ).toBe(true);
      // Something has to be clearly right and something clearly wrong.
      const best = bestPush(h.choices);
      expect(
        h.choices.some((c) => c.pays > best + 2 * CLOSE),
        h.cards,
      ).toBe(true);
      // The reason speaks of a card that the best pair hands on.
      const right = h.choices.find((c) => c.pays === best)!;
      expect(H(right.pair).some((c) => PUSH_WHY[i]!.includes(cardText(c)))).toBe(true);
    });
  });
});

describe('the quiz', () => {
  const q = (start: string) => QUESTIONS.find((x) => x.q.startsWith(start))!;
  const SETTINGS = { layouts: 300, budget: 60_000, atLeast: 300 };

  it('has one right answer and a reason for each question', () => {
    for (const x of QUESTIONS) {
      expect(x.options[x.answer], x.q).toBeTruthy();
      expect(x.why.length).toBeGreaterThan(20);
    }
  });
  it('asks for a first lead that the computer players like best', () => {
    const v = viewOf(allPass(around(q('Ramsch, first trick').cards!, 0)), 0);
    const options = adviseRamsch(v, SETTINGS).options;
    const score = (card: string): number => options.find((o) => o.card === H(card)[0])!.score;
    expect(score('HQ')).toBeGreaterThan(score('HJ') + 2);
    expect(score('HQ')).toBeGreaterThan(score('D7') + 2);
  });
  it('counts 24 points as harmless when somebody else has all other tricks', () => {
    // Eight tricks, then one of 24 for me: whatever the last one brings, the other has more.
    const rest = 120 - 24;
    const fattest = 3 * 11 + 2 * 11;
    expect(24 + fattest).toBeLessThan(120 - 24);
    expect(rest).toBeGreaterThan(60);
  });
  it('is right about the minus of a lost spade game', () => {
    const spades = H('CJ SA S10 SK S9 S8 HA H7 DK D9 C8 C7');
    expect(
      settle(spades, contract(2), 18, { declarerPoints: 55, declarerTricks: 5, defenderTricks: 5 }, 2).score,
    ).toBe(-88);
  });
  it('throws ten points and keeps the way out', () => {
    expect(pointsOf(H('S10')[0]!)).toBe(10);
  });
});
