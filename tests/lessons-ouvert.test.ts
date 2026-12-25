/** Everything lesson 7 claims about cards, points and odds is recomputed here. */
import { describe, expect, it } from 'vitest';
import breakeven from '../data/lab/breakeven.json' with { type: 'json' };
import { openValues } from '../src/ai/direct.ts';
import { countGrand, countSuitGame } from '../src/ai/handcount.ts';
import { winLogit } from '../src/ai/handEval.ts';
import { advisePlay, type PlaySettings } from '../src/ai/play.ts';
import { load, moveValues } from '../src/ai/solver.ts';
import { readings } from '../src/app/drills/gen/ouvert.ts';
import { INFO } from '../src/app/drills/info.ts';
import { SIX_TRICKS } from '../src/content/games/ouvert.ts';
import { BID_MEANS } from '../src/content/glossary.ts';
import { saying } from '../src/content/sayings.ts';
import { parseActions, replay } from '../src/content/walkthrough.ts';
import {
  apply,
  type Card,
  cardCode,
  contract,
  DECK,
  type Game,
  type GameState,
  GRAND,
  gameValue,
  isTrump,
  knowledge,
  type Lead,
  leadOf,
  legalCards,
  NULL,
  newGame,
  nextBid,
  parseCard,
  parseCards,
  pointsBySide,
  pointsOf,
  RA,
  rankOf,
  rng,
  type Seat,
  SUIT_SYMBOL,
  settle,
  shuffled,
  strength,
  sumPoints,
  toAct,
  toMask,
  viewOf,
  winningIndex,
} from '../src/engine/index.ts';
import { EXAM, HINTS, JACK_QUESTIONS, ONE_TRICK, page, WEEKS } from '../src/lessons/ouvert.tsx';
import { ASSUME, ASSUME_LINES } from '../src/ui/widgets/AssumeTable.tsx';
import { PASS_SHARE, TELLS } from '../src/ui/widgets/BidTells.tsx';
import { BOOK, MOMENTS } from '../src/ui/widgets/Playbook.tsx';
import { countGrid, PUZZLES, type RebuildPuzzle } from '../src/ui/widgets/RebuildGrid.tsx';
import { breakEven, range, SCORINGS, stakes } from '../src/ui/widgets/RiskDial.tsx';
import { CLUES, XRAY, xrayNow } from '../src/ui/widgets/XRay.tsx';

const C = parseCard;
const H = parseCards;
const SEATS: readonly Seat[] = [0, 1, 2];
const SAMPLES: PlaySettings = { layouts: 90, budget: 20_000, atLeast: 90, deals: 1200, exact: 0 };
const codes = (cs: readonly Card[]): string[] => cs.map(cardCode).sort();
const best = (hand: string, game: Game, fore = false): number => countSuitGame(H(hand), game, fore).total;
const highest = (hand: string, fore = false): number =>
  Math.max(...([0, 1, 2, 3] as Game[]).map((g) => best(hand, g, fore)));

/** Final points of the defenders after each card the next player may lead or play. */
function defendersGet(
  game: Game,
  declarer: Seat,
  hands: readonly (readonly Card[])[],
  leader: Seat,
  trick: readonly Card[],
  declarerHas: number,
): Map<string, number> {
  load({
    game,
    declarer,
    hands: hands.map(toMask) as [number, number, number],
    leader,
    trick,
    points: declarerHas,
  });
  const out = new Int32Array(32).fill(-1);
  moveValues(out);
  const m = new Map<string, number>();
  out.forEach((v, c) => {
    if (v >= 0) m.set(cardCode(c), 120 - v);
  });
  return m;
}

interface Table {
  game: Game;
  declarer: Seat;
  hands: readonly [string, string, string];
  tricks: readonly (readonly [Seat, string])[];
}
/** Plays the tricks card by card and refuses anything illegal. */
function playOut(t: Table) {
  const hands = t.hands.map(H) as [Card[], Card[], Card[]];
  const voids = SEATS.map(() => new Set<Lead>());
  const got = { declarer: 0, defenders: 0 };
  let next: Seat | null = null;
  for (const [leader, text] of t.tricks) {
    if (next !== null) expect(leader).toBe(next);
    const cards = H(text);
    cards.forEach((c, i) => {
      const s = ((leader + i) % 3) as Seat;
      expect(legalCards(hands[s], cards.slice(0, i), t.game)).toContain(c);
      if (leadOf(c, t.game) !== leadOf(cards[0]!, t.game)) voids[s]!.add(leadOf(cards[0]!, t.game));
      hands[s] = hands[s].filter((x) => x !== c);
    });
    next = ((leader + winningIndex(cards, t.game)) % 3) as Seat;
    got[next === t.declarer ? 'declarer' : 'defenders'] += sumPoints(cards);
  }
  return { hands, voids, got, next: next! };
}

/**
 * Every hand the declarer can have as far as a defender in seat 0 knows: nobody holds a suit they have shown out of,
 * and the two cards of the skat are neither trumps nor aces.
 */
function possible(t: Table): Card[][] {
  const { hands, voids } = playOut(t);
  const gone = new Set([...t.tricks.flatMap(([, c]) => H(c)), ...hands[0]]);
  const unseen = DECK.filter((c) => !gone.has(c));
  const partner = (3 - t.declarer) as Seat;
  const n = hands[t.declarer].length;
  const m = hands[partner].length;
  const found = new Map<string, Card[]>();
  const add = (i: number, d: Card[], p: number, s: number): void => {
    if (d.length > n || p > m || s > 2) return;
    if (i === unseen.length) {
      found.set(d.join(), d);
      return;
    }
    const c = unseen[i]!;
    const l = leadOf(c, t.game);
    if (!voids[t.declarer]!.has(l)) add(i + 1, [...d, c], p, s);
    if (!voids[partner]!.has(l)) add(i + 1, d, p + 1, s);
    if (!isTrump(c, t.game) && rankOf(c) !== RA) add(i + 1, d, p, s + 1);
  };
  add(0, [], 0, 0);
  return [...found.values()];
}

/** Cards seat 0 does not see that the declarer can still have, going only by who did not follow. */
function mayHold(t: Table): Card[] {
  const { hands, voids } = playOut(t);
  const gone = new Set([...t.tricks.flatMap(([, c]) => H(c)), ...hands[0]]);
  return DECK.filter((c) => !gone.has(c) && !voids[t.declarer]!.has(leadOf(c, t.game)));
}

/** A deal in which seat 0 holds `hand` and `play` is what has happened. The hidden cards are random: only the view counts. */
function position(game: Game, declarer: Seat, dealer: Seat, hand: string, play = '', skat = ''): GameState {
  const mine = H(hand);
  const line = play ? H(play) : [];
  for (let seed = 1; seed < 3000; seed++) {
    const must: Card[][] = [mine, [], []];
    let leader = ((dealer + 1) % 3) as Seat;
    let trick: Card[] = [];
    for (const c of line) {
      const s = (leader + trick.length) % 3;
      expect(s === 0).toBe(mine.includes(c));
      if (s !== 0) must[s]!.push(c);
      trick.push(c);
      if (trick.length === 3) {
        leader = ((leader + winningIndex(trick, game)) % 3) as Seat;
        trick = [];
      }
    }
    const away = skat ? H(skat) : [];
    const free = shuffled(
      DECK.filter((c) => !must.some((h) => h.includes(c)) && !away.includes(c)),
      rng(seed),
    );
    while (away.length < 2) away.push(free.pop()!);
    for (const s of [1, 2]) while (must[s]!.length < 10) must[s]!.push(free.pop()!);
    let g: GameState = {
      ...newGame(0, dealer, { hands: must as [Card[], Card[], Card[]], skat: away as [Card, Card] }),
      phase: 'play',
      declarer,
      bid: 18,
      pickedUp: true,
      contract: contract(game),
    };
    let ok = true;
    for (const c of line) {
      ok &&= legalCards(g.hands[toAct(g)!], g.trick, game).includes(c);
      if (ok) g = apply(g, { type: 'play', card: c });
    }
    if (ok) return g;
  }
  throw new Error(`No legal deal for ${hand}`);
}
/** Win chance of every card over sampled layouts. More `deals` to choose from make the weights smoother. */
const sampled = (g: GameState, layouts = SAMPLES.layouts, deals = layouts * 13): Map<string, number> =>
  new Map(
    advisePlay(viewOf(g, 0), { ...SAMPLES, layouts, atLeast: layouts, deals }).options.map((o) => [
      cardCode(o.card),
      o.win,
    ]),
  );

describe('the annotated game of level 7', () => {
  const states = replay(SIX_TRICKS);
  /** The state after step n, counted as on the page. */
  const at = (n: number): GameState => states[n]!;

  it('replays, asks questions with one right answer and uses known sayings', () => {
    expect(at(SIX_TRICKS.steps.length).phase).toBe('done');
    const asks = SIX_TRICKS.steps.filter((s) => s.ask);
    expect(asks.length).toBeGreaterThanOrEqual(2);
    expect(asks.length).toBeLessThanOrEqual(4);
    for (const s of SIX_TRICKS.steps) {
      if (s.say) saying(s.say);
      if (s.ask) expect(s.ask.options.filter((o) => o.right)).toHaveLength(1);
    }
  });

  it('counts points and trumps as the comments do', () => {
    // [step, defenders, declarer in tricks, trumps out]
    for (const [n, us, them, out] of [
      [3, 0, 0, 8],
      [4, 10, 0, 6],
      [5, 23, 0, 6],
      [6, 23, 2, 5],
      [7, 28, 2, 3],
      [9, 41, 2, 2],
      [10, 41, 7, 1],
      [12, 62, 7, 1],
      [13, 62, 22, 0],
      [14, 62, 44, 0],
    ] as const) {
      const p = pointsBySide(at(n));
      expect([n, p.defenders, p.declarer, knowledge(viewOf(at(n), 0)).trumpsOut.length]).toEqual([
        n,
        us,
        them,
        out,
      ]);
    }
    expect(at(14).result).toMatchObject({ won: false, declarerPoints: 58, defenderPoints: 62, score: -72 });
    expect(at(14).result!.value.value).toBe(36);
    expect(sumPoints(at(14).skat)).toBe(14);
  });

  it('has an auction that makes sense', () => {
    const [you, left, right] = SIX_TRICKS.hands;
    expect(highest(you)).toBe(6.5);
    expect(best(left, 1)).toBeGreaterThanOrEqual(8.5);
    expect(gameValue(H(left), contract(1)).value).toBe(20);
    expect(best(right, 3, true)).toBeGreaterThanOrEqual(8.5);
    expect(gameValue([...H(right), ...H(SIX_TRICKS.skat)], contract(3)).value).toBe(36);
  });

  it('gives nothing away: with best play the defenders win from the first card to the last', () => {
    let g = at(3);
    for (const s of SIX_TRICKS.steps.slice(3))
      for (const a of s.do ? parseActions(s.do) : []) {
        const v = new Map(openValues(g).map((x) => [x.card, x.declarerPoints]));
        expect(v.get((a as { card: Card }).card)!).toBeLessThanOrEqual(60);
        g = apply(g, a);
      }
  });

  it('is right that ♣A is a mistake, because ♠J can only be with the defender in the last seat', () => {
    const g = at(8);
    expect(toAct(g)).toBe(1);
    const mid = apply(g, { type: 'play', card: C('D9') });
    const v = new Map(openValues(mid).map((x) => [cardCode(x.card), x.declarerPoints]));
    for (const better of ['HJ', 'CK', 'SK', 'S9']) expect(v.get('CA')!).toBeLessThan(v.get(better)!);
    // ♣J was the only trump left in seat 1 when ♣Q already held the trick.
    expect(g.hands[1].some((c) => isTrump(c, 3 as Game))).toBe(false);
    expect(g.hands[0]).toContain(C('SJ'));
  });

  it('is right that three trumps, two voids and three spades are all the declarer can have', () => {
    const g = at(10);
    const table: Table = {
      game: 3 as Game,
      declarer: 2,
      hands: at(3).hands.map((h) => h.map(cardCode).join(' ')) as [string, string, string],
      tricks: g.tricks.map((t) => [t.leader, t.cards.map(cardCode).join(' ')] as const),
    };
    expect(possible(table).map(codes)).toEqual([codes(H('CK SA SK S9'))]);
  });

  it('wins with ♠10 in every layout, and after ♠Q only with ♥9', () => {
    const g = at(11);
    expect(cardCode(g.trick[0]!)).toBe('S9');
    const rest = knowledge(viewOf(g, 0)).unseen.filter((c) => !H('CK SA SK').includes(c));
    expect(codes(rest)).toEqual(codes(H('HA H10 HK H7 DA DK')));
    let layouts = 0;
    for (const a of rest)
      for (const b of rest) {
        if (a >= b) continue;
        layouts++;
        const partner = rest.filter((c) => c !== a && c !== b);
        const has = pointsBySide(g).declarer + sumPoints([a, b]);
        const hands = [g.hands[0], partner, H('CK SA SK')];
        expect(defendersGet(3 as Game, 2, hands, 2, g.trick, has).get('S10')!).toBeGreaterThanOrEqual(61);
        // ♠Q and the best card my partner can add
        const full = partner.reduce((x, y) => (pointsOf(y) > pointsOf(x) ? y : x));
        const have = 41 + 3 + pointsOf(full);
        expect(have).toBeLessThanOrEqual(55);
        const left = [H('S10 S8 H9'), partner.filter((c) => c !== full), H('CK SA SK')];
        const next = defendersGet(3 as Game, 2, left, 0, [], 120 - have - sumPoints(left.flat()));
        expect(next.get('H9')!).toBeGreaterThanOrEqual(60);
        expect(Math.max(next.get('S10')!, next.get('S8')!)).toBeLessThan(60);
      }
    expect(layouts).toBe(15);
  });
});

describe('the x-ray at the top', () => {
  it('is a real deal with legal tricks and a sensible auction', () => {
    expect(codes([...XRAY.hands.flatMap(H), ...H(XRAY.skat)])).toEqual(codes(DECK));
    const [, left, right] = XRAY.hands;
    playOut({ ...XRAY, game: XRAY.game as Game });
    // Left can go to 33 with spades, Right to 20 with hearts.
    expect(gameValue([...H(left), ...H(XRAY.skat)], contract(2)).value).toBe(33);
    expect(gameValue(H(right), contract(1)).value).toBe(20);
    expect(highest(XRAY.hands[0], true)).toBeLessThan(8);
  });

  it('counts what the clues say, and nothing else is possible', () => {
    const t = { ...XRAY, game: XRAY.game as Game };
    const { voids } = playOut(t);
    expect([...voids[XRAY.declarer]!].sort()).toEqual([0, 1]);
    const now = xrayNow(XRAY.declarer);
    expect(codes(CLUES.flatMap((c) => (c.missing ? H(c.missing) : [])))).toEqual(codes(now));
    expect(possible(t).map(codes)).toEqual([codes(now)]);
    // Certain, not just likely: six cards that can be there, six places.
    expect(codes(mayHold(t))).toEqual(codes(now));
    const played = XRAY.tricks.flatMap(([, c]) => H(c));
    const mine = xrayNow(0);
    const trumps = (cs: readonly Card[]) => cs.filter((c) => isTrump(c, 2 as Game)).length;
    const clubs = (cs: readonly Card[]) => cs.filter((c) => leadOf(c, 2 as Game) === 3).length;
    expect([trumps(played), trumps(mine), trumps(now)]).toEqual([5, 2, 4]);
    expect([clubs(played), clubs(mine), clubs(now)]).toEqual([3, 2, 2]);
  });
});

describe('rebuild a hand', () => {
  const asTable = (p: RebuildPuzzle): Table => ({ ...p, game: p.game as Game });
  const results = (p: RebuildPuzzle): Map<string, number> => {
    const { hands, got, next } = playOut(asTable(p));
    expect(next).toBe(0);
    return defendersGet(p.game as Game, p.declarer, hands, 0, [], got.declarer + sumPoints(H(p.skat)));
  };

  it.each(PUZZLES.map((p) => [p.title, p] as const))('%s: legal, countable, one solution', (_, p) => {
    expect(codes([...p.hands.flatMap(H), ...H(p.skat)])).toEqual(codes(DECK));
    const g = countGrid(p);
    for (const s of p.steps) {
      expect([s.q, s.answer]).toEqual([s.q, g[s.col][s.row]]);
      if (s.mark) H(s.mark);
    }
    expect(possible(asTable(p)).map(codes)).toEqual([codes(g.theirs)]);
    expect(H(p.skat).some((c) => isTrump(c, p.game as Game) || rankOf(c) === RA)).toBe(false);
  });

  it('marks the leads that win, and only those', () => {
    for (const p of PUZZLES) {
      const v = results(p);
      expect(codes(Object.keys(p.answers).map(C))).toEqual(codes(countGrid(p).mine));
      for (const [card, a] of Object.entries(p.answers)) {
        if (a.best) expect([p.id, card, v.get(card)! >= 60]).toEqual([p.id, card, true]);
        // ♣K in the second position wins as well, one trick later.
        else expect([p.id, card, v.get(card)! < 60]).toEqual([p.id, card, !a.fine]);
      }
    }
  });

  it('has the points the texts mention', () => {
    const [one, two, three] = PUZZLES.map((p) => playOut(asTable(p)));
    expect(one!.got.defenders).toBe(41);
    expect(two!.got.defenders).toBe(37);
    expect(three!.got.defenders).toBe(49);
    // ♦A, ♥A and at least ♦K
    expect(sumPoints(H('DA HA DK'))).toBe(26);
    expect(PUZZLES[1]!.done).toContain('37 points and need 23 more');
    expect(PUZZLES[1]!.answers['DA']!.text).toContain(`${37 + 26} together`);
    // The third hand is certain without a rule of thumb: four cards that can be there, four places.
    expect(codes(mayHold(asTable(PUZZLES[2]!)))).toEqual(codes(countGrid(PUZZLES[2]!).theirs));
    expect(two!.hands[2]).toContain(C('HA'));
    // ♥Q drags out ♥A, and the declarer trumps with ♦10
    expect(sumPoints(H('HQ HA D10'))).toBe(24);
    expect(results(PUZZLES[1]!).get('CK')!).toBeGreaterThanOrEqual(60);
    const last = results(PUZZLES[2]!);
    expect(last.get('S7')).toBe(60);
    expect(last.get('C8')).toBe(59);
    expect(three!.hands[1]).toContain(C('DA'));
    expect(three!.hands[1]).toContain(C('C10'));
  });
});

describe('assume what you need', () => {
  it('has the right numbers for both worlds', () => {
    for (const w of [0, 1] as const) {
      const partner = H(`${ASSUME.partnerHas} ${ASSUME.open[w]}`);
      const declarer = H(`${ASSUME.declarerHas} ${ASSUME.open[1 - w]}`);
      const hands = [H(ASSUME.you), declarer, partner];
      const v = defendersGet(1 as Game, 1, hands, 0, [], 120 - ASSUME.have - sumPoints(hands.flat()));
      for (const l of ASSUME_LINES) expect([l.card, w, l.points[w]]).toEqual([l.card, w, v.get(l.card)]);
    }
  });
});

describe('what bids say', () => {
  it('agrees with the table of the course', () => {
    for (const r of TELLS) {
      expect(BID_MEANS[r.bid]).toBe(r.means);
      const suit = ['diamonds', 'hearts', 'spades', 'clubs'].indexOf(r.parts[0]!.label);
      if (suit >= 0) expect(r.means).toContain(SUIT_SYMBOL[suit]);
      else expect(r.means.slice(0, 4)).toBe(r.parts[0]!.label.slice(0, 4));
    }
    expect(TELLS.map((r) => r.parts[0]!.pct)).toEqual([84, 78, 72, 74, 72, 76, 78, 76, 58, 75, 95]);
    expect(PASS_SHARE).toBe(47);
  });

  it('answers the jack questions like the drill does', () => {
    const of = (stop: number, mine: string) => readings(stop, H(mine));
    const jacks = (x: { holds: Card[] }) => codes(x.holds.filter((c) => c === C('CJ') || c === C('SJ')));
    expect(of(22, 'SJ').map(jacks)).toEqual([['CJ']]);
    expect(of(30, 'HJ').map(jacks)).toEqual([['CJ', 'SJ']]);
    const last = of(36, 'CJ');
    expect(last.length).toBe(2);
    for (const x of last) expect([jacks(x), x.lacks.includes(C('SJ'))]).toEqual([[], true]);
    expect(JACK_QUESTIONS.map((q) => q.options[q.answer])).toEqual([
      'Left, in all likelihood',
      'Both black jacks',
      'None',
    ]);
  });
});

describe('the decision chart', () => {
  it('has hands, cards and sayings that exist, and something for every place', () => {
    for (const e of BOOK) {
      const hand = H(e.hand);
      const table = e.table ? H(e.table) : [];
      expect(new Set([...hand, ...table]).size).toBe(hand.length + table.length);
      expect(hand.length).toBeLessThanOrEqual(e.id === 'discard' ? 12 : 10);
      if (e.say) saying(e.say);
      if (e.pick && e.id !== 'discard')
        for (const c of H(e.pick))
          expect([e.id, legalCards(hand, table, e.game)]).toEqual([e.id, expect.arrayContaining([c])]);
    }
    expect(new Set(BOOK.map((e) => e.id)).size).toBe(BOOK.length);
    for (const role of ['alone', 'defend'] as const)
      for (const m of MOMENTS[role]) expect(BOOK.some((e) => e.role === role && e.at === m.id)).toBe(true);
  });

  /**
   * With hidden answers a card counts as right if it is in `pick`. So `pick` has to hold every legal card that does what
   * the words say, and nothing else. Here the words are written down once more as rules.
   */
  const suit = (s: number) => (c: Card) => c < 32 && c >> 3 === s && rankOf(c) !== 7;
  const [D, HE, S, CL] = [suit(0), suit(1), suit(2), suit(3)];
  const only = (text: string) => (c: Card) => H(text).includes(c);
  const full = (c: Card) => pointsOf(c) >= 10;
  const FOLLOWS: Record<string, (c: Card) => boolean> = {
    discard: D, // the badly guarded ten and the only short suit without its ace
    top: only('CJ SJ'),
    below: (c) => CL(c) && rankOf(c) <= 2,
    villages: only('HA'), // the ace with its ten
    'king-ten': only('SK'),
    develop: (c) => S(c) && rankOf(c) <= 2,
    enough: only('CJ'),
    'high-enough': (c) => S(c) && strength(c, 2 as Game) >= strength(C('SQ'), 2 as Game), // no jacks, none that ♠9 beats
    'middle-king': only('SA SK'),
    'fulls-home': (c) => HE(c) && full(c),
    thin: (c) => !isTrump(c, 1 as Game) && rankOf(c) <= 2,
    finesse: only('SK'),
    long: S,
    short: CL,
    'under-ace': (c) => !isTrump(c, 3 as Game) && !D(c),
    grand: (c) => rankOf(c) === RA,
    null: D,
    back: CL,
    'partner-void': CL,
    'third-suit': (c) => CL(c) || (D(c) && !full(c)),
    dead: (c) => CL(c) && full(c),
    'only-trumps': (c) => !isTrump(c, 2 as Game),
    'best-trump': only('DA'),
    'second-high': only('SK'),
    'partner-takes': full,
    'not-yet': (c) => pointsOf(c) === 0,
    lift: only('SA'),
    'trump-in': (c) => isTrump(c, 1 as Game),
    'keep-jack': (c) => !isTrump(c, 1 as Game),
    smear: only('S10'),
    take: (c) => CL(c) && strength(c, 1 as Game) > strength(C('CQ'), 1 as Game),
    lost: only('S8'),
    throw: only('S7'),
  };

  it('counts every card as right that does what the advice says, and no other', () => {
    const asked = BOOK.filter((e) => e.pick);
    expect(asked.map((e) => e.id).sort()).toEqual(Object.keys(FOLLOWS).sort());
    for (const e of asked) {
      const may = e.id === 'discard' ? H(e.hand) : legalCards(H(e.hand), e.table ? H(e.table) : [], e.game);
      expect([e.id, codes(H(e.pick!))]).toEqual([e.id, codes(may.filter(FOLLOWS[e.id]!))]);
    }
  });

  /** How the first tricks went, for hands in the middle of a deal: dealer, declarer, everything played before. */
  const SETUP: Record<string, { dealer: Seat; declarer: Seat; play?: string; ten?: string; skat?: string }> =
    {
      top: { dealer: 2, declarer: 0, skat: 'D10 DQ' },
      below: { dealer: 2, declarer: 0, skat: 'D10 DK' },
      villages: { dealer: 2, declarer: 0, skat: 'D10 DK' },
      'high-enough': { dealer: 1, declarer: 0, play: 'DA', skat: 'D10 D7' },
      'fulls-home': { dealer: 0, declarer: 0, play: 'DA DK', skat: 'DQ D7' },
      thin: { dealer: 0, declarer: 0, play: 'D8 D9', skat: 'D10 D7' },
      finesse: { dealer: 0, declarer: 0, play: 'S9 S7', skat: 'D10 D7' },
      long: { dealer: 2, declarer: 1 },
      short: { dealer: 2, declarer: 2 },
      'under-ace': { dealer: 2, declarer: 1 },
      grand: { dealer: 2, declarer: 1 },
      null: { dealer: 2, declarer: 1 },
      back: { dealer: 1, declarer: 1, play: 'C8 CA C9', ten: 'H9 H8 CA CQ C7 SK S9 S8 DQ D9' },
      'partner-void': {
        dealer: 1,
        declarer: 1,
        play: 'C9 CA C7 CK C10 H7 D9 DA D7',
        ten: 'H8 CA CK CQ C8 SK S9 DA DQ D8',
      },
      'third-suit': {
        dealer: 1,
        declarer: 1,
        play: 'DK D8 C8 C7 CA C9',
        ten: 'H8 CA CQ SQ S9 S7 D10 D9 D8 D7',
      },
      dead: {
        dealer: 1,
        declarer: 1,
        play: 'SA S8 S9 S10 SQ H7 D9 DQ DA',
        ten: 'H9 H8 CA C10 C7 SK SQ S8 DA D7',
      },
      'second-high': { dealer: 1, declarer: 2, play: 'S9' },
      'partner-takes': { dealer: 1, declarer: 2, play: 'S8' },
      'not-yet': { dealer: 1, declarer: 1, play: 'CQ' },
      lift: { dealer: 1, declarer: 1, play: 'SK' },
      'trump-in': { dealer: 1, declarer: 2, play: 'S10' },
      'keep-jack': { dealer: 1, declarer: 2, play: 'S7' },
      smear: { dealer: 0, declarer: 1, play: 'DJ SJ' },
      take: { dealer: 0, declarer: 1, play: 'CQ C7' },
      lost: { dealer: 0, declarer: 1, play: 'SA S7' },
      throw: { dealer: 0, declarer: 1, play: 'CJ H7' },
    };

  it.each(Object.keys(SETUP))(
    '%s: the computer player finds every expected card about as good as any',
    (id) => {
      const e = BOOK.find((x) => x.id === id)!;
      const s = SETUP[id]!;
      const g = position(e.game, s.declarer, s.dealer, s.ten ?? e.hand, s.play, s.skat);
      expect(codes(g.hands[0])).toEqual(codes(H(e.hand)));
      const v = sampled(g, 150);
      const top = Math.max(...v.values());
      // 150 layouts have a standard error of about 4 in 100.
      for (const c of H(e.pick!))
        expect([id, cardCode(c), v.get(cardCode(c))! >= top - 0.1]).toEqual([id, cardCode(c), true]);
    },
  );

  it('finds the expected card best in the late positions, over every split of the hidden cards', () => {
    const splits = (cards: Card[], n: number): Card[][] =>
      n === 0
        ? [[]]
        : cards.length < n
          ? []
          : [...splits(cards.slice(1), n - 1).map((x) => [cards[0]!, ...x]), ...splits(cards.slice(1), n)];
    for (const [id, have, theirs] of [
      ['king-ten', 40, 'SA SQ S9 CA CK C9 DA DK D9 D8'],
      ['develop', 30, 'SA SK SQ S9 CA CK C9 DA D9 D8'],
    ] as const) {
      const e = BOOK.find((x) => x.id === id)!;
      expect(e.when).toContain(String(have));
      const mine = H(e.hand);
      const won = new Map<string, number>();
      for (const left of splits(H(theirs), 5)) {
        const right = H(theirs).filter((c) => !left.includes(c));
        for (const [c, v] of defendersGet(e.game, 0, [mine, left, right], 0, [], have))
          if (120 - v >= 61) won.set(c, (won.get(c) ?? 0) + 1);
      }
      const others = mine.map(cardCode).filter((c) => c !== e.pick);
      for (const c of others) expect([id, c, won.get(e.pick!)! > (won.get(c) ?? 0)]).toEqual([id, c, true]);
    }
  });

  it('trumps a ten and not a queen, and spends no jack on an empty trick', { timeout: 60_000 }, () => {
    const e = (id: string) => BOOK.find((x) => x.id === id)!;
    const second = (id: string, table: string, hand = e(id).hand): Map<string, number> =>
      sampled(position(1 as Game, 2, 1, hand, table), 150);
    const ten = second('trump-in', 'S10');
    expect(ten.get('H9')! - ten.get('C9')!).toBeGreaterThan(0.12);
    const queen = second('trump-in', 'SQ', 'HQ H8 CA CK C9 D10 DQ D9 D8 D7');
    expect(Math.abs(queen.get('HQ')! - queen.get('D10')!)).toBeLessThan(0.12);
    const small = second('keep-jack', 'S7');
    expect(small.get('D9')! - small.get('SJ')!).toBeGreaterThan(0.08);
  });

  it('is right where it compares two cards', { timeout: 120_000 }, () => {
    const e = (id: string) => BOOK.find((x) => x.id === id)!;
    // ace or king in the middle: over 10,000 layouts the king is 2.6 games in 100 ahead
    const m = sampled(position(1 as Game, 0, 1, e('middle-king').hand, 'S9', 'D10 D7'), 600);
    expect(m.get('SK')! - m.get('SA')!).toBeGreaterThan(0);
    expect(m.get('SK')! - m.get('SA')!).toBeLessThan(0.055);
    // last to play: the king does better than the ace
    const t = sampled(position(1 as Game, 1, 0, e('take').hand, 'CQ C7'), 600, 30_000);
    expect(t.get('CK')!).toBeGreaterThan(t.get('CA')! + 0.02);
    // weak trumps, three aces: ♥A, then a small trump, then ♣A
    const w = sampled(position(2 as Game, 0, 2, e('villages').hand, '', 'D10 DK'), 250);
    expect(w.get('HA')!).toBeGreaterThan(w.get('S7')! + 0.05);
    expect(w.get('S7')!).toBeGreaterThan(w.get('CA')! + 0.03);
    // two losers, one of them the last card of its suit
    const l = sampled(position(1 as Game, 0, 0, e('thin').hand, 'D8 D9', 'D10 D7'), 250);
    expect(l.get('C8')!).toBeGreaterThan(l.get('S8')!);
    // four spades, one as good as the other
    const k = sampled(position(1 as Game, 1, 2, e('long').hand), 250);
    const four = H(e('long').pick!).map((c) => k.get(cardCode(c))!);
    expect(Math.max(...four) - Math.min(...four)).toBeLessThan(0.03);
  });

  it('is right about the finer points', () => {
    const e = (id: string) => BOOK.find((x) => x.id === id)!;
    // bidding
    expect(best(e('bid').hand, 3)).toBe(10);
    expect(countGrand(H(e('bid').hand), true).total).toBeLessThan(5);
    expect(gameValue(H(e('bid').hand), contract(3)).value).toBe(24);
    expect(best(e('two-bidders').hand, 3)).toBe(8.5);
    expect(gameValue(H(e('two-bidders').hand), contract(3)).value).toBe(24);
    expect(nextBid(22)).toBe(23);
    expect(nextBid(23)).toBe(24);
    // ♦10 ♦8 is the best pair to put away
    const twelve = H(e('discard').hand);
    const chance = (away: Card[]): number =>
      winLogit(
        toMask(twelve.filter((c) => !away.includes(c))),
        toMask(away),
        1 as Game,
        true,
        sumPoints(away),
      );
    const mine = chance(H(e('discard').pick!));
    for (const a of twelve)
      for (const b of twelve) if (a < b) expect(chance([a, b])).toBeLessThanOrEqual(mine);
    // only three cards beat ♠10, ♠K or ♠Q
    for (const played of H(e('high-enough').pick!)) {
      const over = DECK.filter(
        (c) =>
          !H(e('high-enough').hand).includes(c) &&
          isTrump(c, 2 as Game) &&
          strength(c, 2 as Game) > strength(played, 2 as Game),
      );
      expect(codes(over)).toEqual(['DJ', 'SA', 'SJ']);
    }
    // 47, then at least 51, then at least 62
    expect(47 + sumPoints(H('CJ HJ'))).toBe(51);
    expect(51 + pointsOf(C('SA'))).toBe(62);
    // two hands come from the positions further up
    expect(codes(H(e('only-trumps').hand))).toEqual(codes(countGrid(PUZZLES[0]!).mine));
    expect(codes(H(e('best-trump').hand))).toEqual(codes(countGrid(PUZZLES[1]!).mine));
  });
});

describe('risk', () => {
  it('computes the same break-even as the lab', () => {
    for (const r of breakeven.rows)
      for (const s of SCORINGS) {
        const k = stakes(r.value, s.id);
        expect(k.lose / (k.win + k.lose)).toBeCloseTo(breakEven(r.value, s.id), 2);
      }
    expect([range('pub'), range('tournament3'), range('tournament4'), range('listOnly')]).toEqual([
      [67, 67],
      [65, 66],
      [63, 65],
      [56, 61],
    ]);
  });

  it('is right about the 50 points in a tournament', () => {
    const extra = (s: 'tournament3' | 'tournament4') => {
      const k = stakes(24, s);
      return [2 * (k.win - 24), k.lose - 48];
    };
    expect([extra('tournament3'), extra('tournament4')]).toEqual([
      [100, 90],
      [100, 80],
    ]);
  });

  it('is right about Schneider and Kontra', () => {
    const twelve = H('CJ HJ CA C10 C9 C7 SA S9 H9 D8 D10 DK');
    const plain = gameValue(twelve, contract(3)).value;
    const more = gameValue(twelve, contract(3), { schneider: true }).value - plain;
    const loss = settle(twelve, contract(3), 18, {
      declarerPoints: 55,
      declarerTricks: 5,
      defenderTricks: 5,
    }).score;
    expect([plain, more, plain - loss]).toEqual([24, 12, 72]);
    expect(72 / (72 + 12)).toBeCloseTo(6 / 7, 10);
    // win v, lose 2 × 2v
    expect(4 / (1 + 4)).toBe(0.8);
  });
});

describe('shared wording', () => {
  it('never calls a value with or without one "one step"', () => {
    const texts = JSON.stringify([BOOK, PUZZLES, SIX_TRICKS, EXAM, ONE_TRICK, JACK_QUESTIONS, TELLS, HINTS]);
    expect(texts).not.toMatch(/one step|two steps|120 points/);
  });
});

describe('final exam and the small questions', () => {
  const q = (n: number) => EXAM[n - 1]!;
  const right = (n: number): string => q(n).options[q(n).answer]!;

  it('has twelve questions, each with cards that exist', () => {
    expect(EXAM).toHaveLength(12);
    for (const x of [...EXAM, ...ONE_TRICK, ...JACK_QUESTIONS]) {
      expect(x.options[x.answer]).toBeTruthy();
      if (x.cards) H(x.cards);
    }
  });

  it('gives the answers the engine gives', () => {
    expect(codes(legalCards(H('DJ D7 S9'), H('DK'), 2 as Game))).toEqual(['D7']);
    expect(right(1)).toBe('Only ♦7');
    expect(String(gameValue(H(q(2).cards!), contract(1, { hand: true })).value)).toBe(right(2));
    // 75 points are no Schneider, and with ♦J in the skat it would have been another game.
    expect(q(2).q).toMatch(/75 points.*none in the skat/);
    expect(gameValue([...H(q(2).cards!), C('DJ')], contract(1, { hand: true })).value).toBe(70);
    const without = H('HJ SA S10 SK S9 S8 CA C9 H8 D7');
    expect(gameValue(without, contract(2)).value).toBe(33);
    expect(gameValue([...without, C('SJ')], contract(2)).value).toBe(22);
    expect(gameValue([...without, C('SJ')], contract(2), { schneider: true }).value).toBe(33);
    expect(best(q(4).cards!, 1)).toBe(10);
    expect(gameValue(H(q(4).cards!), contract(1)).value).toBe(20);
    expect(countGrand(H(q(4).cards!), true).total).toBeLessThan(5);
    expect(countGrand(H(q(9).cards!), true).total).toBe(7);
  });

  it('puts the right two cards away', () => {
    const twelve = H(q(5).cards!);
    const chance = (away: Card[]): number =>
      winLogit(
        toMask(twelve.filter((c) => !away.includes(c))),
        toMask(away),
        3 as Game,
        true,
        sumPoints(away),
      );
    const all = twelve.flatMap((a, i) =>
      twelve.slice(i + 1).map((b) => ({ away: [a, b], x: chance([a, b]) })),
    );
    all.sort((a, b) => b.x - a.x);
    expect(codes(all[0]!.away)).toEqual(codes(H('H10 DK')));
    expect(sumPoints(H('H10 DK'))).toBe(14);
  });

  it('leads the right cards', () => {
    const lead = sampled(position(3 as Game, 2, 2, q(7).cards!));
    expect(lead.get('S8')!).toBeGreaterThanOrEqual(Math.max(...lead.values()) - 0.1);
    const nul = sampled(position(NULL, 1, 2, q(10).cards!));
    expect(nul.get('D8')!).toBeGreaterThanOrEqual(Math.max(...nul.values()) - 0.1);
    const suits = [0, 1, 2, 3].map((s) => H(q(10).cards!).filter((c) => leadOf(c, NULL) === s).length);
    expect(suits[0]).toBe(Math.min(...suits));
  });

  it('knows its own page and drills', () => {
    expect(page.description.length).toBeLessThan(500);
    const known = new Map<string, string>(INFO.map((d) => [d.id, d.title]));
    for (const w of WEEKS) for (const [id, title] of w.drills) expect(known.get(id)).toBe(title);
    expect(GRAND).toBe(4);
  });
});
