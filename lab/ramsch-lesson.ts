/**
 * The numbers about Ramsch that lesson 8 prints (src/lessons/ramsch.tsx and its widgets), written to data/lab/ramsch-lesson.json.
 *
 *   node lab/ramsch-lesson.ts               everything, about ten minutes on one core
 *   node lab/ramsch-lesson.ts --deals=300   a quick look, printed and not saved (with --save it is)
 *
 * Deals on which all three computer players pass are played by three sampling players who see only their own cards. Three questions
 * are asked of them: how such a deal runs, which hands end up paying, and what the maxims of the table are worth. For a maxim every
 * position is used in which somebody could follow it or do the opposite; both cards are judged on the same imagined deals.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { adviseBid } from '../src/ai/bidding.ts';
import { adviseRamsch, type RamschSettings } from '../src/ai/ramschPlay.ts';
import type { PlayOption } from '../src/ai/types.ts';
import {
  apply,
  beats,
  type Card,
  type GameState,
  type HouseRules,
  isJack,
  leadOf,
  legalCards,
  newGame,
  pointsOf,
  R10,
  RA,
  RAMSCH,
  rankOf,
  type Seat,
  seatTally,
  sumPoints,
  TRUMP,
  toAct,
  type View,
  viewOf,
  winningIndex,
} from '../src/engine/index.ts';

const args = new Map(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=') as [string, string]));
const DEALS = Number(args.get('deals') ?? 8000);
const SEED = Number(args.get('seed') ?? 1_000_000);
/** Layouts per decision while a deal is played, and per position in which a maxim is tested. */
const PLAYED = 40;
const TESTED = 100;
const PER_MAXIM = Number(args.get('per') ?? 1500);
const RULES: HouseRules = { kontra: 'off', ramsch: 'plain' };
const settings = (layouts: number): RamschSettings => ({ layouts, budget: 60_000, atLeast: layouts });

const isDud = (c: Card): boolean => pointsOf(c) === 0;
const SEATS: readonly Seat[] = [0, 1, 2];

// ---------------------------------------------------------------------------------------------- small statistics

class Share {
  n = 0;
  hits = 0;
  add(hit: boolean): void {
    this.n++;
    if (hit) this.hits++;
  }
  get value(): number {
    return round(this.n ? this.hits / this.n : 0, 3);
  }
  get se(): number {
    const p = this.n ? this.hits / this.n : 0;
    return round(Math.sqrt((p * (1 - p)) / Math.max(1, this.n)), 3);
  }
}
class Mean {
  n = 0;
  private sum = 0;
  private squares = 0;
  add(x: number): void {
    this.n++;
    this.sum += x;
    this.squares += x * x;
  }
  get mean(): number {
    return this.n ? this.sum / this.n : 0;
  }
  get se(): number {
    return Math.sqrt(Math.max(0, this.squares / Math.max(1, this.n) - this.mean ** 2) / Math.max(1, this.n));
  }
}
const round = (x: number, digits = 1): number => Math.round(x * 10 ** digits) / 10 ** digits;
const quantile = (sorted: readonly number[], q: number): number =>
  sorted[Math.floor(q * (sorted.length - 1))] ?? 0;
class Groups<K extends number | string> {
  private readonly all = new Map<K, Share>();
  add(key: K, hit: boolean): void {
    const s = this.all.get(key) ?? new Share();
    s.add(hit);
    this.all.set(key, s);
  }
  rows<N extends string>(name: N): (Record<N, K> & { n: number; pays: number; se: number })[] {
    return [...this.all]
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(
        ([k, s]) =>
          ({ [name]: k, n: s.n, pays: s.value, se: s.se }) as Record<N, K> & {
            n: number;
            pays: number;
            se: number;
          },
      );
  }
}

// ------------------------------------------------------------------------------------------------ what is counted

/** How a deal runs. */
const course = {
  looked: 0,
  loser: [] as number[],
  maiden: new Share(),
  march: new Share(),
  tie: new Share(),
  seats: SEATS.map(() => new Share()),
  trick: Array.from({ length: 10 }, () => new Mean()),
  skat: new Mean(),
  lastTaker: new Share(),
  lead: Array.from({ length: 10 }, () => new Share()),
  own: new Groups<number>(),
  ahead: new Groups<number>(),
  half: new Groups<number>(),
};
/** Which hands pay. */
const holding = {
  cards: new Groups<number>(),
  duds: new Groups<number>(),
  sevens: new Groups<number>(),
  jacks: new Groups<number>(),
  aces: new Groups<number>(),
  tens: new Groups<number>(),
  shapes: new Groups<string>(),
};

/** With 40 points or fewer nobody ever pays and with 60 or more everybody does, so the two outer groups are exact. */
const OWN_BINS = [0, 41, 46, 51, 56, 60] as const;
const binOf = (x: number): number => OWN_BINS.findLast((b) => x >= b)!;

function countHand(hand: readonly Card[], pays: boolean): void {
  const { cards, duds, sevens, jacks, aces, tens, shapes } = holding;
  for (const c of hand) cards.add(rankOf(c), pays);
  duds.add(hand.filter(isDud).length, pays);
  sevens.add(hand.filter((c) => rankOf(c) === 0).length, pays);
  jacks.add(hand.filter(isJack).length, pays);
  aces.add(hand.filter((c) => rankOf(c) === RA).length, pays);
  tens.add(hand.filter((c) => rankOf(c) === R10).length, pays);
  for (let s = 0; s < 4; s++) {
    const suit = hand.filter((c) => c >> 3 === s && !isJack(c));
    for (const shape of shapesOf(suit)) shapes.add(shape, pays);
  }
}

/** What the cards of one suit look like, in the words of the lesson. */
function shapesOf(suit: readonly Card[]): string[] {
  const holds = (rank: number): boolean => suit.some((c) => rankOf(c) === rank);
  const [first] = suit;
  if (first === undefined) return ['no card of a suit'];
  if (suit.length === 1) {
    if (holds(RA)) return ['bare ace'];
    if (holds(R10)) return ['bare ten'];
    return [isDud(first) ? 'single dud' : 'single picture'];
  }
  const company = suit.some(isDud) ? 'with a dud' : 'without a dud';
  const high = holds(RA) ? [`ace ${company}`] : holds(R10) ? [`ten ${company}`] : [];
  const long = suit.length < 4 ? [] : [`four or more ${holds(0) ? 'with' : 'without'} the seven`];
  return [...high, ...long];
}

// ---------------------------------------------------------------------------------------------------- the maxims

interface Maxim {
  id: string;
  /** What the maxim says, and the opposite. */
  a: string;
  b: string;
  /** Tricks in which it is looked at, counted from 1. */
  from: number;
  to: number;
  /** Cards that follow it and cards that do not; null if the position has nothing to do with it. */
  split: (v: View, legal: readonly Card[]) => [Card[], Card[]] | null;
}
const top = (v: View): Card => v.trick[winningIndex(v.trick, RAMSCH)]!;
const follows = (v: View, c: Card): boolean => leadOf(c, RAMSCH) === leadOf(v.trick[0]!, RAMSCH);
const takes = (v: View, c: Card): boolean => beats(c, top(v), RAMSCH);
const suitLength = (v: View, c: Card): number =>
  v.hand.filter((x) => leadOf(x, RAMSCH) === leadOf(c, RAMSCH)).length;
const by = (cards: readonly Card[], f: (c: Card) => boolean): Card[] => cards.filter(f);
const onLead = (v: View): boolean => v.trick.length === 0;

const duck = (id: string, low: number, high: number, from: number, to: number): Maxim => ({
  id,
  a: 'stay under',
  b: 'take it',
  from,
  to,
  split: (v, legal) => {
    const pot = sumPoints(v.trick);
    if (v.trick.length !== 2 || pot < low || pot > high || !follows(v, legal[0]!)) return null;
    return [by(legal, (c) => !takes(v, c)), by(legal, (c) => takes(v, c))];
  },
});
const mustTake = (id: string, place: number): Maxim => ({
  id,
  a: 'with the highest card',
  b: 'with the lowest card',
  from: 1,
  to: 7,
  split: (v, legal) => {
    if (v.trick.length !== place || !follows(v, legal[0]!) || !legal.every((c) => takes(v, c))) return null;
    const high = Math.max(...legal);
    const low = Math.min(...legal);
    return pointsOf(high) === pointsOf(low) ? null : [[high], [low]];
  },
});

/** The third player throws something on a trick that is decided: does it matter whose pile grows? */
const spread = (id: string, most: boolean): Maxim => ({
  id,
  a: 'throw an ace or a ten',
  b: 'throw a smaller card',
  from: 3,
  to: 7,
  split: (v, legal) => {
    if (v.trick.length !== 2 || follows(v, legal[0]!)) return null;
    const { points } = seatTally(v.tricks);
    const taker = ((v.leader + winningIndex(v.trick, RAMSCH)) % 3) as Seat;
    const other = SEATS.find((s) => s !== v.seat && s !== taker)!;
    if (points[taker] === points[other] || points[taker] > points[other] !== most) return null;
    return [by(legal, (c) => pointsOf(c) >= 10), by(legal, (c) => pointsOf(c) < 10 && !isJack(c))];
  },
});

export const MAXIMS: readonly Maxim[] = [
  duck('duck-thin-early', 0, 4, 1, 3),
  duck('duck-thin-middle', 0, 4, 4, 7),
  duck('duck-fat', 10, 120, 1, 7),
  {
    id: 'jack-early',
    a: 'lead a jack',
    b: 'lead something else',
    from: 1,
    to: 3,
    split: (v, legal) => (onLead(v) ? [by(legal, isJack), by(legal, (c) => !isJack(c))] : null),
  },
  {
    id: 'jack-diamonds-early',
    a: 'lead the jack of diamonds',
    b: 'lead something else',
    from: 1,
    to: 3,
    split: (v, legal) => (onLead(v) ? [by(legal, (c) => c === 7), by(legal, (c) => !isJack(c))] : null),
  },
  // The only jack of a hand. Which one it is decides how many others have to go over it.
  ...(['diamonds', 'hearts', 'spades', 'clubs'] as const).map((suit, s) => ({
    id: `only-jack-${suit}`,
    a: `lead the jack of ${suit}, the only one`,
    b: 'lead something else',
    from: 1,
    to: 3,
    split: (v: View, legal: readonly Card[]): [Card[], Card[]] | null =>
      onLead(v) && legal.filter(isJack).length === 1
        ? [by(legal, (c) => c === s * 8 + 7), by(legal, (c) => !isJack(c))]
        : null,
  })),
  {
    id: 'lead-short',
    a: 'from one or two cards',
    b: 'from three or more',
    from: 1,
    to: 3,
    split: (v, legal) =>
      onLead(v)
        ? [
            by(legal, (c) => !isJack(c) && suitLength(v, c) <= 2),
            by(legal, (c) => !isJack(c) && suitLength(v, c) > 2),
          ]
        : null,
  },
  {
    id: 'lead-dud-early',
    a: 'lead a dud',
    b: 'lead a higher card',
    from: 1,
    to: 3,
    split: (v, legal) =>
      onLead(v) ? [by(legal, (c) => isDud(c)), by(legal, (c) => !isJack(c) && !isDud(c))] : null,
  },
  {
    id: 'lead-dud-late',
    a: 'lead a dud',
    b: 'lead a higher card',
    from: 8,
    to: 9,
    split: (v, legal) =>
      onLead(v) ? [by(legal, (c) => isDud(c)), by(legal, (c) => !isJack(c) && !isDud(c))] : null,
  },
  {
    id: 'keep-seven',
    a: 'give the eight or nine',
    b: 'give the seven',
    from: 1,
    to: 7,
    split: (v, legal) => {
      if (onLead(v) || !follows(v, legal[0]!) || leadOf(v.trick[0]!, RAMSCH) === TRUMP) return null;
      const under = by(legal, (c) => !takes(v, c) && isDud(c));
      return [by(under, (c) => rankOf(c) > 0), by(under, (c) => rankOf(c) === 0)];
    },
  },
  mustTake('must-take-last', 2),
  mustTake('must-take-second', 1),
  {
    id: 'throw-full',
    a: 'throw an ace or a ten',
    b: 'throw a smaller card',
    from: 1,
    to: 7,
    split: (v, legal) =>
      onLead(v) || follows(v, legal[0]!)
        ? null
        : [by(legal, (c) => pointsOf(c) >= 10), by(legal, (c) => pointsOf(c) < 10 && !isJack(c))],
  },
  spread('full-on-most', true),
  spread('full-on-less', false),
  {
    id: 'throw-ace-first',
    a: 'throw the ace',
    b: 'throw the ten',
    from: 1,
    to: 7,
    split: (v, legal) =>
      onLead(v) || follows(v, legal[0]!)
        ? null
        : [by(legal, (c) => rankOf(c) === RA), by(legal, (c) => rankOf(c) === R10)],
  },
  {
    id: 'jack-in',
    a: 'take it with a jack',
    b: 'throw something away',
    from: 1,
    to: 7,
    split: (v, legal) =>
      onLead(v) || follows(v, legal[0]!) || leadOf(v.trick[0]!, RAMSCH) === TRUMP || isJack(top(v))
        ? null
        : [by(legal, isJack), by(legal, (c) => !isJack(c))],
  },
];
const tested = MAXIMS.map(() => ({
  sheet: new Mean(),
  pays: new Mean(),
  better: new Share(),
  same: new Share(),
}));

function testMaxims(v: View): void {
  const legal = legalCards(v.hand, v.trick, RAMSCH);
  const trick = v.tricks.length + 1;
  const open = MAXIMS.flatMap((m, i) => {
    if (trick < m.from || trick > m.to || tested[i]!.sheet.n >= PER_MAXIM) return [];
    const sides = m.split(v, legal);
    return sides?.[0].length && sides[1].length ? [{ i, sides }] : [];
  });
  if (!open.length) return;
  const options = new Map(adviseRamsch(v, settings(TESTED)).options.map((o) => [o.card, o]));
  const best = (cards: readonly Card[]): PlayOption =>
    cards.map((c) => options.get(c)!).reduce((x, y) => (y.score > x.score ? y : x));
  for (const { i, sides } of open) {
    const [a, b] = [best(sides[0]), best(sides[1])];
    tested[i]!.sheet.add(a.expected! - b.expected!);
    tested[i]!.pays.add(b.win - a.win);
    tested[i]!.better.add(a.score > b.score);
    tested[i]!.same.add(a.score === b.score);
  }
}

// --------------------------------------------------------------------------------------------------- the deals

/** The next deal that nobody wants. */
function passedIn(from: number): GameState {
  for (let seed = from; ; seed++) {
    course.looked++;
    const g = newGame(seed, 2, undefined, RULES);
    // Middlehand is asked first and is as likely to bid as anybody.
    if (([1, 0, 2] as Seat[]).every((s) => adviseBid(viewOf(g, s)).limit < 18))
      return [0, 1, 2].reduce((x) => apply(x, { type: 'pass' }), g);
  }
}

function playOne(start: GameState): void {
  let g = start;
  while (g.phase === 'play') {
    const v = viewOf(g, toAct(g)!);
    if (v.trick.length === 0) leaders.push(v.seat);
    testMaxims(v);
    g = apply(g, { type: 'play', card: adviseRamsch(v, settings(PLAYED)).options[0]!.card });
    if (g.trick.length === 0 && [3, 5, 7].includes(g.tricks.length))
      standings.set(g.tricks.length, seatTally(g.tricks).points);
  }
  const r = g.ramsch!.result!;
  const pays = (s: Seat): boolean => r.losers.includes(s);
  course.march.add(r.march !== null);
  course.maiden.add(r.virgins.length === 1);
  course.tie.add(r.losers.length === 2);
  if (r.losers.length) course.loser.push(Math.max(...r.points));
  g.tricks.forEach((t, i) => {
    course.trick[i]!.add(t.points);
  });
  course.skat.add(sumPoints(g.skat));
  course.lastTaker.add(pays(g.tricks.at(-1)!.winner));
  leaders.forEach((s, i) => {
    course.lead[i]!.add(pays(s));
  });
  leaders.length = 0;
  for (const s of SEATS) {
    course.seats[s]!.add(pays(s));
    course.own.add(binOf(r.points[s]), pays(s));
    course.half.add(Math.min(40, Math.floor(standings.get(5)![s] / 10) * 10), pays(s));
    countHand(start.hands[s], pays(s));
  }
  for (const [n, points] of standings) {
    const most = Math.max(...points);
    if (points.filter((x) => x === most).length === 1)
      course.ahead.add(n, pays(points.indexOf(most) as Seat));
  }
}
const leaders: Seat[] = [];
const standings = new Map<number, readonly [number, number, number]>();

const began = performance.now();
for (let n = 0, seed = SEED; n < DEALS; n++) {
  const g = passedIn(seed);
  seed = g.seed + 1;
  playOne(g);
  if ((n + 1) % 500 === 0)
    console.error(`${n + 1} deals, ${Math.round((performance.now() - began) / 1000)} s`);
}

const loser = course.loser.sort((a, b) => a - b);
const result = {
  about: {
    method:
      'Random deals on which all three computer players pass, played by three sampling players who see only their own cards ' +
      `(src/ai/ramschPlay.ts, ${PLAYED} imagined deals per card). Maxims: both cards judged on the same ${TESTED} imagined deals.`,
    n: DEALS,
    seed: SEED,
    date: new Date().toISOString().slice(0, 10),
    caveat: 'Computer players, not people. Trust differences more than levels.',
  },
  course: {
    passedIn: round(DEALS / course.looked, 3),
    loserPoints: {
      mean: round(loser.reduce((a, b) => a + b, 0) / loser.length),
      lowerQuarter: quantile(loser, 0.25),
      median: quantile(loser, 0.5),
      upperQuarter: quantile(loser, 0.75),
    },
    maiden: course.maiden.value,
    march: course.march.value,
    tie: course.tie.value,
    seatPays: course.seats.map((s) => s.value),
    trickPoints: course.trick.map((t) => round(t.mean)),
    skatPoints: round(course.skat.mean),
    lastTakerPays: course.lastTaker.value,
    leaderPays: course.lead.map((s) => s.value),
    byOwnPoints: course.own.rows('from'),
    aheadPays: course.ahead.rows('after'),
    halftime: course.half.rows('from'),
  },
  hands: {
    /** For every card of a hand, by its rank from 7, 8, 9, Q, K, 10, A to J. */
    cards: holding.cards.rows('rank'),
    duds: holding.duds.rows('count'),
    sevens: holding.sevens.rows('count'),
    jacks: holding.jacks.rows('count'),
    aces: holding.aces.rows('count'),
    tens: holding.tens.rows('count'),
    shapes: holding.shapes.rows('shape'),
  },
  maxims: MAXIMS.map((m, i) => ({
    id: m.id,
    a: m.a,
    b: m.b,
    tricks: `${m.from} to ${m.to}`,
    n: tested[i]!.sheet.n,
    sheet: round(tested[i]!.sheet.mean),
    se: round(tested[i]!.sheet.se, 2),
    pays: round(tested[i]!.pays.mean, 3),
    /** Share of the positions in which the first is better, and in which both are the same card in practice. */
    better: tested[i]!.better.value,
    same: tested[i]!.same.value,
  })),
};
const text = `${JSON.stringify(result, null, 2)}\n`;
if (args.has('deals') && !args.has('save')) console.log(text);
else {
  mkdirSync('data/lab', { recursive: true });
  writeFileSync('data/lab/ramsch-lesson.json', text);
}
