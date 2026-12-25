/**
 * When does a Kontra pay? Turns simulated deals into data/lab/kontra.json.
 *
 *   lab/bin/sim kontra --n 16000 --skats 60 --seed 71 --out lab/out/kontra.csv     deals with an auction, played out (lab/sim.c)
 *   python3 lab/fit_defense.py                                                     what our players make of them
 *   node scripts/lab-kontra.ts                                                     this file
 *
 * One row of the tables answers: I am a defender and hold this. How often does the declarer win, and what does doubling earn? A game of
 * value v brings the declarer v or costs him 2v; a Kontra puts the same on top once more.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { declarerChance, EVEN, type Heard, heardBy, SAY_BELOW } from '../src/ai/defense.ts';
import { bidAction } from '../src/ai/simple.ts';
import { sureTrumpTricks } from '../src/coach/kontra.ts';
import {
  apply,
  type Card,
  fromMask,
  type Game,
  type GameState,
  GRAND,
  isJack,
  isSuitGame,
  isTrump,
  NULL,
  newGame,
  R7,
  R8,
  R10,
  RA,
  rankOf,
  type Seat,
  suitOf,
  toAct,
  viewOf,
} from '../src/engine/index.ts';

const IN = 'lab/out/kontra.csv';
const OUT = 'data/lab/kontra.json';

interface Holding {
  game: Game;
  value: number;
  won: boolean;
  trumps: number;
  /** Jacks, trump ace, trump ten. */
  tops: number;
  /** Tricks these trumps take whatever the others hold, as the coach counts them. */
  sure: number;
  black: boolean;
  aces: number;
  low: number;
  emptySuits: number;
  /** Did not refuse 18 with the first word, so may say Kontra at most tables. */
  spoke: boolean;
  heard: Heard;
  /** What our own players would say. */
  says: boolean;
}

interface Played {
  game: Game;
  value: number;
  won: boolean;
}

function holding(ten: number, { game, value, won }: Played, spoke: boolean, heard: Heard): Holding {
  const cards = fromMask(ten);
  const trumps = cards.filter((c) => isTrump(c, game));
  const plain = cards.filter((c) => !isTrump(c, game));
  const top = (c: Card): boolean => isJack(c) || rankOf(c) === RA || rankOf(c) === R10;
  const suits = new Set(plain.map(suitOf));
  return {
    game,
    value,
    won,
    trumps: trumps.length,
    tops: trumps.filter(top).length,
    sure: isSuitGame(game) ? sureTrumpTricks(trumps, game) : 0,
    black: trumps.some((c) => isJack(c) && suitOf(c) >= 2),
    aces: plain.filter((c) => rankOf(c) === RA).length,
    low: cards.filter((c) => rankOf(c) === R7 || rankOf(c) === R8).length,
    emptySuits: (isSuitGame(game) ? 3 : 4) - suits.size,
    spoke,
    heard,
    says: declarerChance(ten, game, heard) < SAY_BELOW,
  };
}

/** The auction again. Who has said what follows from how far each seat was ready to go; seat 0 is forehand. */
function auction(limits: readonly number[]): GameState {
  let g = newGame(0, 2);
  for (let seat = toAct(g); g.phase === 'bidding' && seat !== null; seat = toAct(g))
    g = apply(g, bidAction(viewOf(g, seat), limits[seat] ?? 0));
  return g;
}

/** deal, number, declarer, game, value, bid, chance, won, overbid, three limits, hand, skat, leader, then hand and "refused 18" twice. */
function read(): Holding[] {
  const rows = readFileSync(IN, 'utf8').trim().split('\n');
  return rows.flatMap((line) => {
    const f = line.split(',').map(Number);
    const [game, value, won, over] = [f[3], f[4], f[7], f[8]];
    // Thrown in, played with open cards, or lost before the first card.
    if (f.length !== 19 || game === undefined || game > NULL || f[2] === -1 || over === 1) return [];
    const g = auction(f.slice(9, 12));
    const { declarer } = g;
    if (declarer === null || declarer !== f[2] || g.bid !== f[5]) throw new Error(`Another auction: ${line}`);
    const played = { game: game as Game, value: value ?? 0, won: won === 1 };
    return ([1, 2] as const).map((after) => {
      const seat = ((declarer + after) % 3) as Seat;
      const at = 13 + 2 * after;
      return holding((f[at] ?? 0) | 0, played, f[at + 1] === 0, heardBy(g, seat, declarer));
    });
  });
}

const round = (x: number, digits: number): number => Number(x.toFixed(digits));

interface Row {
  hand: string;
  n: number;
  /** Share of all defenders in this kind of game who hold this. */
  share: number;
  /** How often the declarer wins, with its standard error. */
  declarerWins: number;
  se: number;
  /** Points on the sheet that a Kontra earns the defenders on average, and in how many cases out of a hundred it is right to say it. */
  earns: number;
}

function row(hand: string, of: readonly Holding[], test: (h: Holding) => boolean): Row[] {
  const some = of.filter(test);
  if (some.length < 40) return [];
  const p = some.filter((h) => h.won).length / some.length;
  const earned = some.reduce((sum, h) => sum + (h.won ? -h.value : 2 * h.value), 0) / some.length;
  return [
    {
      hand,
      n: some.length,
      share: round(some.length / of.length, 3),
      declarerWins: round(p, 3),
      se: round(Math.sqrt((p * (1 - p)) / some.length), 3),
      earns: round(earned, 1),
    },
  ];
}

const all = read();
const suit = all.filter((h) => isSuitGame(h.game));
const grand = all.filter((h) => h.game === GRAND);
const nulls = all.filter((h) => h.game === NULL);
const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
const upTo = (n: number): number[] => Array.from({ length: n + 1 }, (_, i) => i);

/** By what the game was played for. Every game counts once here, not once per defender. */
function byBid(of: readonly Holding[]): Row[] {
  const games = of.filter((_, i) => i % 2 === 0);
  return [
    ...row('played for 18', games, (h) => h.heard.bid === 18),
    ...row('played for 20 to 24', games, (h) => h.heard.bid >= 20 && h.heard.bid <= 24),
    ...row('played for 27 to 46', games, (h) => h.heard.bid >= 27 && h.heard.bid <= 46),
    ...row('played for 48 or more', games, (h) => h.heard.bid >= 48),
  ];
}

const tables = {
  suit: {
    all: row('any hand', suit, () => true),
    byTrumps: [
      ...upTo(4).flatMap((t) => row(count(t, 'trump', 'trumps'), suit, (h) => h.trumps === t)),
      ...row('5 or more trumps', suit, (h) => h.trumps >= 5),
    ],
    fourTrumpsByTops: [
      ...row('4 trumps, at most 1 top one', suit, (h) => h.trumps === 4 && h.tops <= 1),
      ...row('4 trumps, 2 top ones', suit, (h) => h.trumps === 4 && h.tops === 2),
      ...row('4 trumps, 3 or more top ones', suit, (h) => h.trumps === 4 && h.tops >= 3),
    ],
    fourTrumpsBySureTricks: [
      ...row('4 trumps, 1 sure trick', suit, (h) => h.trumps === 4 && h.sure === 1),
      ...row('4 trumps, 2 sure tricks', suit, (h) => h.trumps === 4 && h.sure === 2),
    ],
    fourTrumpsAndMore: [
      ...row('4 trumps, refused 18', suit, (h) => h.trumps === 4 && !h.spoke),
      ...row('4 trumps, did not refuse 18', suit, (h) => h.trumps === 4 && h.spoke),
      ...row('4 trumps and an empty side suit', suit, (h) => h.trumps === 4 && h.emptySuits > 0),
      ...row('4 trumps, no empty side suit', suit, (h) => h.trumps === 4 && h.emptySuits === 0),
    ],
    threeTrumps: [
      ...row('3 trumps with a black jack', suit, (h) => h.trumps === 3 && h.black),
      ...row('3 trumps without a black jack', suit, (h) => h.trumps === 3 && !h.black),
    ],
    byAces: upTo(3).flatMap((a) => row(count(a, 'ace outside', 'aces outside'), suit, (h) => h.aces === a)),
    byBid: byBid(suit),
  },
  grand: {
    all: row('any hand', grand, () => true),
    byJacks: upTo(2).flatMap((j) => row(count(j, 'jack', 'jacks'), grand, (h) => h.trumps === j)),
    twoJacksByAces: [
      ...row('2 jacks, no ace', grand, (h) => h.trumps === 2 && h.aces === 0),
      ...row('2 jacks and an ace', grand, (h) => h.trumps === 2 && h.aces === 1),
      ...row('2 jacks and two or more aces', grand, (h) => h.trumps === 2 && h.aces >= 2),
    ],
    byAces: upTo(3).flatMap((a) => row(count(a, 'ace', 'aces'), grand, (h) => h.aces === a)),
    byBid: byBid(grand),
  },
  null: {
    all: row('any hand', nulls, () => true),
    byLowCards: [
      ...row('no seven or eight', nulls, (h) => h.low === 0),
      ...row('1 or 2 sevens and eights', nulls, (h) => h.low === 1 || h.low === 2),
      ...row('3 or more sevens and eights', nulls, (h) => h.low >= 3),
    ],
  },
  /** What our players do: Kontra if the chance they see is below the line. */
  ours: {
    line: SAY_BELOW,
    suit: row('says Kontra', suit, (h) => h.says && h.spoke),
    grand: row('says Kontra', grand, (h) => h.says && h.spoke),
    null: row('says Kontra', nulls, (h) => h.says && h.spoke),
  },
};

const about = {
  method:
    'Whole deals with an auction between three simulated players who do not see each other’s cards (lab/sim.c). Each row: the games in which a defender ' +
    'held this hand. earns: points on the sheet that doubling adds for the defenders on average, if nobody plays differently because of it.',
  n: all.length / 2,
  even: round(EVEN, 3),
  date: '2026-12-25',
  caveat:
    'Simulated players of club level, not people. Hand games, open Nulls and overbid games are left out. In reality the Kontra also helps the declarer and may be answered with Re.',
};
writeFileSync(OUT, `${JSON.stringify({ about, ...tables }, null, 1)}\n`);
for (const [kind, parts] of Object.entries(tables))
  for (const rows of Object.values(parts))
    if (Array.isArray(rows))
      for (const r of rows)
        console.log(
          `${kind.padEnd(6)}${r.hand.padEnd(36)}${String(r.n).padStart(6)} ${(100 * r.share).toFixed(1).padStart(6)} %   declarer wins ` +
            `${(100 * r.declarerWins).toFixed(1).padStart(5)} ± ${(100 * r.se).toFixed(1)}   Kontra earns ${r.earns.toFixed(1).padStart(6)}`,
        );
