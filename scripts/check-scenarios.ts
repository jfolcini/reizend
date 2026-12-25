/**
 * Checks the puzzles in src/content/scenarios by machine and prints the numbers behind them.
 *
 *   node scripts/check-scenarios.ts                    every puzzle
 *   node scripts/check-scenarios.ts karo kreuz         these levels
 *   node scripts/check-scenarios.ts one-trump-missing  one puzzle, by id
 *   node scripts/check-scenarios.ts --file=/tmp/x.ts   drafts: any module that exports arrays of puzzles
 *     --samples=400    layouts per puzzle (default 200)
 *     --deep           also judges every card played before and after the question, each from the seat that played it
 *     --quick          what the tests do: fewer layouts, no search for a better discard
 *
 * "play" and "discard" puzzles are judged on many layouts of the hidden cards that fit what the player to move can
 * know: the cards seen, who is out of what, the auction, and the habit of sensible players not to give points away.
 * Each layout is solved with open cards. The best choice has to be best within noise on average, the bad ones have
 * to be clearly worse. The value in the actual deal is printed as well, but it decides nothing: a card that is only
 * right when you see all hands is no lesson. "bid" puzzles are judged by the lab's estimate of the best game over
 * many possible skats; passing counts as zero. Cards in a Ramsch and pairs handed on before one are judged by playing
 * the deal to its end, Kontra and Re by the players' own forecast, see check-house.ts. "choice" puzzles have answers in words,
 * so only their form can be checked; the last line says how many there were.
 */
import { pathToFileURL } from 'node:url';
import { countGrand, countSuitGame } from '../src/ai/handcount.ts';
import { estimateWinMask } from '../src/ai/handEval.ts';
import { load, movesReaching, moveValues, reaches, solve } from '../src/ai/solver.ts';
import { saying } from '../src/content/sayings.ts';
import { pickCards, positionOf, type Scenario } from '../src/content/scenario.ts';
import { SCENARIOS } from '../src/content/scenarios/index.ts';
import { parseActions, startOf } from '../src/content/walkthrough.ts';
import {
  apply,
  beats,
  type Card,
  type Contract,
  cardText,
  contract,
  GAME_SYMBOL,
  type Game,
  type GameState,
  GRAND,
  gameValue,
  isJack,
  isTrump,
  knowledge,
  leadOf,
  legalBidActions,
  legalCards,
  NULL,
  nextBid,
  nextSeat,
  nullRank,
  pointsBySide,
  pointsOf,
  R10,
  RA,
  rankOf,
  rng,
  type Seat,
  SUIT_GAMES,
  SUITS,
  shuffled,
  sortHand,
  suitOf,
  sumPoints,
  toAct,
  toMask,
  type View,
  viewOf,
  winningIndex,
} from '../src/engine/index.ts';
import { checkPush, checkRamschCard, checkWord, weakCard } from './check-house.ts';

const logistic = (x: number): number => 1 / (1 + Math.exp(-x));
const codes = (cards: readonly Card[]): string => cards.map((c) => cardText(c)).join(' ');

// ---------------------------------------------------------------------------------------------------------
// Layouts: how the hidden cards may lie

export interface Layout {
  /** Cards still in hand, by seat. */
  hands: [Card[], Card[], Card[]];
  /** The two cards put away (or still face down in a hand game). */
  skat: Card[];
}

const FACT = Array.from({ length: 33 }, () => 1);
for (let i = 1; i < 33; i++) FACT[i] = FACT[i - 1]! * i;

/**
 * Draws layouts that fit the view, every one of them equally likely: cards seen stay where they are, nobody gets a
 * card of a suit they have shown out of. Cards with the same possible places form a class; the number of ways to
 * fill the places class by class gives the right odds for each step.
 */
export function layoutSource(v: View, random: () => number): () => Layout {
  const k = knowledge(v);
  const hidden = ([0, 1, 2] as Seat[]).filter((s) => s !== v.seat && !(v.open && s === v.declarer));
  const capA = hidden[0] === undefined ? 0 : k.cardsLeft[hidden[0]];
  const capB = hidden[1] === undefined ? 0 : k.cardsLeft[hidden[1]];
  // Whatever does not fit into the hands lies in the skat (nothing while the declarer holds twelve cards).
  const caps = [capA, capB, k.unseen.length - capA - capB] as const;
  const skatHidden = caps[2] > 0;
  const classes = new Map<number, Card[]>();
  for (const c of k.unseen) {
    let places = skatHidden ? 4 : 0;
    hidden.forEach((s, i) => {
      if (!((k.voids[s] >> leadOf(c, k.game)) & 1)) places |= 1 << i;
    });
    classes.set(places, [...(classes.get(places) ?? []), c]);
  }
  const groups = [...classes.entries()];
  const memo = new Map<number, number>();
  const splits = (i: number, a: number, b: number, s: number): [number, number, number, number][] => {
    const [places, cards] = groups[i]!;
    const n = cards.length;
    const out: [number, number, number, number][] = [];
    for (let x = 0; x <= Math.min(n, places & 1 ? a : 0); x++)
      for (let y = 0; y <= Math.min(n - x, places & 2 ? b : 0); y++) {
        const z = n - x - y;
        if (z > (places & 4 ? s : 0)) continue;
        const w = (FACT[n]! / (FACT[x]! * FACT[y]! * FACT[z]!)) * ways(i + 1, a - x, b - y, s - z);
        if (w > 0) out.push([x, y, z, w]);
      }
    return out;
  };
  const ways = (i: number, a: number, b: number, s: number): number => {
    if (i === groups.length) return a === 0 && b === 0 && s === 0 ? 1 : 0;
    const key = i * 1000 + a * 44 + b * 4 + s;
    const known = memo.get(key);
    if (known !== undefined) return known;
    const n = splits(i, a, b, s).reduce((sum, x) => sum + x[3], 0);
    memo.set(key, n);
    return n;
  };
  if (ways(0, ...caps) === 0) throw new Error('No layout fits what this player knows.');

  return () => {
    const got: [Card[], Card[], Card[]] = [[], [], []];
    let [a, b, s] = caps;
    groups.forEach(([, cards], i) => {
      const options = splits(i, a, b, s);
      let r = random() * options.reduce((sum, x) => sum + x[3], 0);
      let pick = options.at(-1)!;
      for (const o of options) {
        r -= o[3];
        if (r < 0) {
          pick = o;
          break;
        }
      }
      const mixed = shuffled(cards, random);
      got[0].push(...mixed.slice(0, pick[0]));
      got[1].push(...mixed.slice(pick[0], pick[0] + pick[1]));
      got[2].push(...mixed.slice(pick[0] + pick[1]));
      a -= pick[0];
      b -= pick[1];
      s -= pick[2];
    });
    const hands: [Card[], Card[], Card[]] = [[], [], []];
    hands[v.seat] = [...v.hand];
    if (v.open && v.declarer !== null) hands[v.declarer] = [...v.open];
    hidden.forEach((seat, i) => {
      hands[seat] = got[i as 0 | 1];
    });
    return { hands, skat: skatHidden ? got[2] : [...(v.skat ?? [])] };
  };
}

// ---------------------------------------------------------------------------------------------------------
// Which layouts are likely: the auction, the discard and the play so far

/** Cards that cannot always be played under the lead in Null. */
const nullHoles = (hand: readonly Card[]): number =>
  SUITS.reduce<number>((n, s) => {
    const ranks = hand
      .filter((c) => suitOf(c) === s)
      .map(nullRank)
      .sort((a, b) => a - b);
    return n + ranks.filter((r, i) => r > 2 * i).length;
  }, 0);

/** How good a club player finds this game with these ten cards, 0..1, by the usual hand counts. */
const appeal = (hand: readonly Card[], game: Game, forehand: boolean): number =>
  game === NULL
    ? ([0.95, 0.5, 0.15][nullHoles(hand)] ?? 0.02)
    : game === GRAND
      ? logistic(1.6 * (countGrand(hand, forehand).total - 5.2))
      : logistic(1.4 * (countSuitGame(hand, game, forehand).total - 7.5));

/** Chance that a club player goes as far as `bid` with these ten cards. */
export function wouldBid(hand: readonly Card[], bid: number, forehand: boolean): number {
  let best = 0.01;
  for (const game of [...SUIT_GAMES, GRAND, NULL])
    if (gameValue(hand, contract(game)).value >= bid) best = Math.max(best, appeal(hand, game, forehand));
  return best;
}

/** What each seat has said: the highest number accepted and the first one refused (null = none refused). */
export function saidInAuction(v: Pick<View, 'bidding'>): { yes: number; no: number | null }[] {
  const said = [0, 1, 2].map(() => ({ yes: 0, no: null as number | null }));
  v.bidding.history.forEach((e, i, all) => {
    const s = said[e.seat]!;
    if (e.kind !== 'pass') s.yes = Math.max(s.yes, e.value);
    else {
      const before = all[i - 1];
      const answering = before?.kind === 'bid' && before.seat !== e.seat;
      s.no = answering ? before.value : nextBid(e.value);
    }
  });
  return said;
}

/** Relative likelihood of a layout, 0..1, seen from `v.seat`. Only public facts and the layout itself are used. */
export function plausibility(v: View, l: Layout): number {
  const played: [Card[], Card[], Card[]] = [[], [], []];
  const all = [...v.tricks, { leader: v.leader, cards: v.trick, winner: null }];
  for (const t of all)
    t.cards.forEach((c, i) => {
      played[((t.leader + i) % 3) as Seat].push(c);
    });
  const said = saidInAuction(v);
  const first = nextSeat(v.dealer);
  let w = 1;
  for (const s of [0, 1, 2] as Seat[]) {
    if (s === v.seat) continue;
    const ten = [...l.hands[s], ...played[s]];
    const { yes, no } = said[s]!;
    if (s === v.declarer && v.contract) w *= declarerFits(ten, l.skat, v.contract, v.bid, s === first);
    else {
      const upTo = yes ? wouldBid(ten, yes, s === first) : 1;
      const beyond = no === null ? 0 : wouldBid(ten, no, s === first);
      w *= Math.max(0.03, upTo - beyond);
    }
  }
  if (v.contract && v.contract.game !== NULL) w *= playFits(v, l);
  return w;
}

function declarerFits(
  ten: readonly Card[],
  skat: readonly Card[],
  c: Contract,
  bid: number,
  fore: boolean,
): number {
  let w = appeal(ten, c.game, fore);
  if (gameValue([...ten, ...skat], c).value < bid) w *= 0.05;
  if (c.hand || c.game === NULL) return w;
  // Trumps are never put away, aces seldom. Bare tens are, so one that is still in the hand is a little less likely.
  for (const x of skat) w *= isTrump(x, c.game) ? 0.01 : rankOf(x) === RA ? 0.2 : 1;
  for (const s of SUITS) {
    if (s === c.game) continue;
    const side = ten.filter((x) => suitOf(x) === s && !isJack(x));
    if (side.length === 1 && rankOf(side[0]!) === R10) w *= 0.5;
  }
  if (c.game !== GRAND) {
    // Somebody who names a suit seldom holds a longer one.
    const length = (g: number): number => ten.filter((x) => suitOf(x) === g && !isJack(x)).length;
    const longest = Math.max(...SUITS.map(length));
    w *= [1, 0.5, 0.1][longest - length(c.game)] ?? 0.02;
  }
  return w;
}

/** Nobody gives points to the other side without need, and nobody keeps them from a partner who has the trick. */
function playFits(v: View, l: Layout): number {
  const game = v.contract!.game;
  const later: [Card[], Card[], Card[]] = [[...l.hands[0]], [...l.hands[1]], [...l.hands[2]]];
  let w = 1;
  for (const t of [...v.tricks, { leader: v.leader, cards: v.trick }].reverse()) {
    for (let i = t.cards.length - 1; i >= 0; i--) {
      const seat = ((t.leader + i) % 3) as Seat;
      const c = t.cards[i]!;
      later[seat].push(c);
      if (i === 0 || seat === v.seat) continue;
      const before = t.cards.slice(0, i);
      const best = before[winningIndex(before, game)]!;
      if (beats(c, best, game)) continue;
      const holder = (t.leader + winningIndex(before, game)) % 3;
      const friendly = holder !== v.declarer && seat !== v.declarer;
      const legal = legalCards(later[seat], before, game).filter((x) => !beats(x, best, game));
      if (!friendly) {
        const cheaper = legal.some(
          (x) => pointsOf(x) < pointsOf(c) && (isTrump(x, game) ? isTrump(c, game) : true),
        );
        if (pointsOf(c) >= 3 && cheaper) w *= i === 2 ? 0.12 : 0.3;
      } else if (i === 2 && pointsOf(c) < 10 && legal.some((x) => pointsOf(x) >= 10 && !isTrump(x, game)))
        w *= 0.35;
    }
  }
  return w;
}

/**
 * `n` layouts, likely ones more often. The same view and seed always give the same list. Candidates are drawn until
 * their weights are spread over at least 2n of them, so that a few lucky layouts cannot dominate the result.
 */
export function sampleLayouts(v: View, n: number, seed = 1): Layout[] {
  const random = rng(seed);
  const next = layoutSource(v, random);
  const pool: Layout[] = [];
  const weights: number[] = [];
  let total = 0;
  let squares = 0;
  while (pool.length < n * 20 || (total * total < 2 * n * squares && pool.length < n * 160)) {
    const l = next();
    const w = plausibility(v, l);
    pool.push(l);
    weights.push(w);
    total += w;
    squares += w * w;
  }
  // Systematic resampling: walk through the pool with n equal steps.
  const out: Layout[] = [];
  let i = 0;
  let sum = weights[0]!;
  const start = random();
  for (let j = 0; j < n; j++) {
    const at = ((start + j) / n) * total;
    while (sum < at && i < pool.length - 1) sum += weights[++i]!;
    out.push(pool[i]!);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------
// Values

/** Points the declarer needs in this game. An overbid game may still be saved by Schneider. */
export function target(cards12: readonly Card[], c: Contract, bid: number): number {
  if (c.schneiderAnnounced) return 90;
  if (gameValue(cards12, c).value >= bid) return 61;
  return gameValue(cards12, c, { schneider: true }).value >= bid ? 90 : 121;
}

export interface Row {
  label: string;
  verdict?: Scenario['options'][number]['verdict'];
  /** Share of layouts in which the side of the player to move reaches its goal, 0..1. */
  win: number;
  /** Average card points of that side at the end. */
  points: number;
  /** "discard": average score on the sheet. */
  score?: number;
  /** The same side's points in the actual deal, everybody seeing all cards. */
  open?: number;
  /** Per layout, to compare two choices on the same cards. */
  wins: number[];
}

/** The position with other hidden cards. */
const withLayout = (g: GameState, l: Layout): GameState => ({ ...g, hands: l.hands, skat: l.skat });

/** Hands a position with all cards open to the solver. */
function open(g: GameState): void {
  load({
    game: g.contract!.game,
    declarer: g.declarer!,
    hands: g.hands.map(toMask) as [number, number, number],
    leader: g.leader,
    trick: g.trick,
    points: pointsBySide(g).declarer + sumPoints(g.skat),
  });
}

const values = new Int32Array(32);

/** Final points of the declarer for every legal card. In Null: 120 if he comes through, 0 if he has to take a trick. */
function valuesOf(g: GameState, legal: readonly Card[]): number[] {
  open(g);
  moveValues(values);
  return legal.map((c) => (g.contract!.game === NULL ? 120 - 120 * values[c]! : values[c]!));
}

/** For every legal card: does the declarer still get there? Much faster than the exact points early in a deal. */
function reachesAfter(g: GameState, legal: readonly Card[], goal: number): boolean[] {
  open(g);
  const mask = movesReaching(g.contract!.game === NULL ? 1 : goal);
  return legal.map((c) => (((mask >>> c) & 1) === 1) === (g.contract!.game !== NULL));
}

/** Judges every legal card for the player to move. */
export function judgePlay(g: GameState, samples: number, seed = 1): Row[] {
  const seat = toAct(g)!;
  const v = viewOf(g, seat);
  const c = g.contract!;
  const declarer = g.declarer!;
  const mine = seat === declarer;
  const legal = sortHand(legalCards(v.hand, v.trick, c.game), c.game);
  const rows = legal.map((x): Row => ({ label: cardText(x), win: 0, points: 0, wins: [] }));
  const played = [...g.tricks, { leader: g.leader, cards: g.trick }].flatMap((t) =>
    t.cards.filter((_, i) => (t.leader + i) % 3 === declarer),
  );
  // Exact points are slow while the hands are full, so then only some of the layouts are counted out.
  const exact =
    c.game === NULL || v.hand.length <= 7 ? samples : Math.min(samples, v.hand.length <= 8 ? 40 : 12);
  sampleLayouts(v, samples, seed).forEach((l, n) => {
    const h = withLayout(g, l);
    const goal = c.game === NULL ? 1 : target([...l.hands[declarer], ...played, ...l.skat], c, g.bid);
    const points = n < exact ? valuesOf(h, legal) : null;
    const made = points ? points.map((p) => p >= goal) : reachesAfter(h, legal, goal);
    rows.forEach((r, i) => {
      const won = made[i] === mine ? 1 : 0;
      r.wins.push(won);
      r.win += won / samples;
      if (points) r.points += (mine ? points[i]! : 120 - points[i]!) / exact;
    });
  });
  valuesOf(g, legal).forEach((p, i) => {
    rows[i]!.open = mine ? p : 120 - p;
  });
  return rows;
}

const GAME_OF: Record<string, Game> = { D: 0, H: 1, S: 2, C: 3, G: GRAND, N: NULL };

/** The two cards and the game of a "discard" option; the game may be missing if the question names it. */
export function parseDiscard(pick: string): { discard: Card[]; game: Game | null } {
  const letter = pick.split(/\s+/).find((w) => w.length === 1);
  return { discard: pickCards(pick), game: letter ? GAME_OF[letter]! : null };
}

/** Judges two cards and a game for the declarer who holds twelve cards. */
export function judgeDiscard(
  g: GameState,
  layouts: readonly Layout[],
  discard: readonly Card[],
  game: Game,
): Row {
  const seat = g.declarer!;
  const c = contract(game);
  const twelve = g.hands[seat];
  const value = gameValue(twelve, c).value;
  const goal = target(twelve, c, g.bid);
  const start = (l: Layout): GameState => {
    const hands = [...l.hands] as Layout['hands'];
    hands[seat] = twelve;
    return apply({ ...g, hands }, { type: 'declare', contract: c, discard: [discard[0]!, discard[1]!] });
  };
  const wins = layouts.map((l) => {
    open(start(l));
    return (game === NULL ? !reaches(1) : reaches(goal)) ? 1 : 0;
  });
  const win = wins.reduce<number>((n, w) => n + w, 0) / wins.length;
  open(start({ hands: g.hands, skat: [] }));
  return {
    label: `${codes(discard)} ${GAME_SYMBOL[game]}`,
    win,
    points: 0,
    score: value * win - 2 * value * (1 - win),
    open: game === NULL ? 120 - 120 * solve() : solve(),
    wins,
  };
}

/** Every pair of cards without trumps, for a game. */
function discards(twelve: readonly Card[], game: Game): Card[][] {
  const side = twelve.filter((c) => !isTrump(c, game));
  const pool = side.length >= 2 ? side : twelve;
  return pool.flatMap((a, i) => pool.slice(i + 1).map((b) => [a, b]));
}

// ---------------------------------------------------------------------------------------------------------
// Checks

export interface Report {
  id: string;
  level: string;
  kind: Scenario['kind'];
  /** Has to be fixed. */
  problems: string[];
  /** Worth a look. */
  notes: string[];
  rows: Row[];
  samples: number;
}

export interface CheckOptions {
  samples?: number;
  /** Skips the slow search for a better discard. */
  quick?: boolean;
  deep?: boolean;
}

const pct = (x: number): string => `${(100 * x).toFixed(1)}%`;

/** Difference in win chance on the same layouts, with its standard error. */
function compare(a: Row, b: Row): { win: number; se: number; points: number } {
  const d = a.wins.map((x, i) => x - b.wins[i]!);
  const mean = d.reduce((s, x) => s + x, 0) / d.length;
  const variance = d.reduce((s, x) => s + (x - mean) ** 2, 0) / Math.max(1, d.length - 1);
  return { win: mean, se: Math.sqrt(variance / d.length), points: a.points - b.points };
}

/** Better beyond doubt: wins clearly more often, or as often with clearly more points. */
const clearlyBetter = (d: { win: number; se: number; points: number }): boolean =>
  (d.win >= 0.03 && d.win > 1.5 * d.se) || (d.win > -0.01 && d.points >= 2.5);

/** Same suit, or both jacks. */
const sameKind = (a: Row, b: Row): boolean =>
  a.label.startsWith(b.label.charAt(0)) || (a.label.endsWith('J') && b.label.endsWith('J'));

/** Neighbors like ♣7 and ♣8: the app treats them as one card. */
const sameEverywhere = (a: Row, b: Row): boolean =>
  Math.abs(a.points - b.points) < 0.01 && a.wins.every((w, i) => w === b.wins[i]);

/** How one option stands against the one that is called best. */
interface Standing {
  /** Better than the best one, beyond doubt. */
  beats: boolean;
  /** A little better, which proves nothing yet. */
  ahead: boolean;
  /** As much worse as something that is called bad has to be. */
  clearlyWorse: boolean;
  /** So close that it deserves an option of its own. */
  close: boolean;
  /** Is a small loss certain, or may it be noise? */
  certain: boolean;
  /** Costs more than something that is called fine may cost. */
  dear: boolean;
  text: string;
}

/** Two cards of the same game: what counts is how often they win on the same layouts. */
function byWins(r: Row, best: Row): Standing {
  const d = compare(r, best);
  const back = compare(best, r);
  const clearlyWorse = clearlyBetter(back);
  return {
    beats: d.win > Math.max(0.02, 2 * d.se),
    ahead: d.win > 0.005 || (d.win > -0.005 && d.points > 1),
    clearlyWorse,
    close: !clearlyWorse,
    // With few layouts a close call proves nothing, so it becomes a problem only beyond the noise.
    certain: back.win + 1.5 * back.se < 0.05,
    dear: back.win - 1.5 * back.se > 0.08,
    text: `${r.label} wins ${pct(d.win)} more often (±${pct(d.se)}), ${d.points.toFixed(1)} points, than the best choice ${best.label}`,
  };
}

/** Two declarations: a dear game that wins less often may still be the better one, so the score decides. */
function byScore(r: Row, best: Row): Standing {
  const gain = r.score! - best.score!;
  const otherGame = r.label.split(' ')[2] !== best.label.split(' ')[2];
  return {
    beats: gain > 1.5 && (otherGame || byWins(r, best).beats),
    ahead: gain > 0.3,
    clearlyWorse: gain < -2,
    close: gain > -1.5,
    certain: true,
    dear: false,
    text: `${r.label} scores ${gain.toFixed(1)} more than the best choice ${best.label}`,
  };
}

/** Compares every option with the best one, and what it is called with how it does. */
function judge(
  rows: Row[],
  problems: string[],
  notes: string[],
  measure: (r: Row, best: Row) => Standing,
): void {
  const best = rows.find((r) => r.verdict === 'best');
  if (!best) return;
  for (const r of rows) {
    if (r === best) continue;
    const is = measure(r, best);
    const lost = compare(best, r);
    if (is.beats) problems.push(is.text);
    else if (is.ahead) notes.push(is.text);
    if (r.verdict === 'bad' && !is.clearlyWorse)
      (is.certain ? problems : notes).push(
        `${r.label} is called bad and costs only ${pct(lost.win)} and ${lost.points.toFixed(1)} points`,
      );
    if (r.verdict === 'fine' && is.dear)
      problems.push(`${r.label} is called fine but costs ${pct(lost.win)}`);
    const twin = rows.some((x) => x.verdict && sameKind(x, r) && sameEverywhere(x, r));
    if (!r.verdict && is.close && !is.beats && !twin)
      notes.push(`${r.label} is about as good as the best choice and has no option of its own`);
  }
}

const SENTENCE = /[.?)"”]$/;

function checkTexts(s: Scenario, problems: string[]): void {
  const need = (ok: unknown, text: string): void => {
    if (!ok) problems.push(text);
  };
  need(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(s.id), `id "${s.id}" is not in kebab-case`);
  need(s.title && !/[.!]$/.test(s.title), 'title is missing or ends with a full stop');
  need(s.options.length >= 2, 'fewer than two options');
  need(s.options.filter((o) => o.verdict === 'best').length === 1, 'exactly one option has to be best');
  need(
    s.options.some((o) => o.verdict === 'bad'),
    'no wrong option',
  );
  need(new Set(s.options.map((o) => o.pick)).size === s.options.length, 'two options are the same');
  need(s.think.length >= 2 && s.think.length <= 5, `${s.think.length} thoughts, should be 2 to 5`);
  if (s.say) saying(s.say);
  const texts = [
    s.situation,
    s.question,
    s.takeaway,
    s.otherwise ?? '.',
    ...s.think,
    ...s.options.map((o) => o.why),
  ];
  for (const t of texts) {
    need(SENTENCE.test(t.trim()), `text does not end like a sentence: "${t.slice(-30)}"`);
    need(
      !/!|—| – |\b[DHSC](10|[789JQKA])\b/.test(t),
      `exclamation mark, dash or card code in "${t.slice(0, 50)}"`,
    );
  }
}

/** Complete check of one puzzle. Never throws; broken data ends up in `problems`. */
export function checkScenario(s: Scenario, o: CheckOptions = {}): Report {
  const samples = o.samples ?? 200;
  const r: Report = { id: s.id, level: s.level, kind: s.kind, problems: [], notes: [], rows: [], samples: 0 };
  try {
    checkTexts(s, r.problems);
    const g = positionOf(s);
    // A switch, because the linter then asks for a judge as soon as there is a new kind of puzzle.
    switch (s.kind) {
      case 'play':
        (g.ramsch ? checkRamschCard : checkPlay)(s, g, samples, r);
        break;
      case 'discard':
        checkDiscard(s, g, samples, !o.quick, r);
        break;
      case 'bid':
        checkBid(s, g, r);
        break;
      case 'kontra':
        checkWord(s, g, r);
        break;
      case 'push':
        checkPush(s, g, sampleLayouts(viewOf(g, 0), o.quick ? Math.min(6, samples) : samples), r);
        break;
      case 'choice':
        break;
    }
    checkAfter(s, g, r);
    if (o.deep) checkEveryCard(s, samples, r);
  } catch (e) {
    r.problems.push((e as Error).message);
  }
  return r;
}

function checkPlay(s: Scenario, g: GameState, samples: number, r: Report): void {
  if (g.phase !== 'play') throw new Error('The question comes before the first card.');
  const legal = legalCards(g.hands[0], g.trick, g.contract!.game).map((c) => cardText(c));
  r.samples = samples;
  r.rows = judgePlay(g, samples);
  for (const o of s.options) {
    const cards = pickCards(o.pick);
    const label = cards.length === 1 ? cardText(cards[0]!) : o.pick;
    if (!legal.includes(label)) r.problems.push(`option ${o.pick} is not a legal card`);
    else r.rows.find((x) => x.label === label)!.verdict = o.verdict;
  }
  if (!s.otherwise && legal.length > s.options.length) r.problems.push('"otherwise" is missing');
  judge(r.rows, r.problems, r.notes, byWins);
}

function checkDiscard(s: Scenario, g: GameState, samples: number, search: boolean, r: Report): void {
  if (g.phase !== 'declare') throw new Error('The skat has not been picked up.');
  if (!s.otherwise) r.notes.push('"otherwise" is missing: other discards get a general answer');
  r.samples = samples;
  const layouts = sampleLayouts(viewOf(g, 0), samples);
  const games = new Set<Game>();
  for (const o of s.options) {
    const { discard, game } = parseDiscard(o.pick);
    if (discard.length !== 2 || discard.some((c) => !g.hands[0].includes(c))) {
      r.problems.push(`option ${o.pick} does not name two of the twelve cards`);
      continue;
    }
    if (game === null) {
      r.problems.push(`option ${o.pick} does not name the game`);
      continue;
    }
    games.add(game);
    r.rows.push({ ...judgeDiscard(g, layouts, discard, game), verdict: o.verdict });
  }
  if (search) {
    const few = layouts.slice(0, 24);
    for (const game of games) {
      const ranked = discards(g.hands[0], game)
        .map((d) => ({ d, score: judgeDiscard(g, few, d, game).score! }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 6);
      for (const { d } of ranked) {
        const row = judgeDiscard(g, layouts, d, game);
        const known = r.rows.some((x) => {
          const [a, b, sym] = x.label.split(' ');
          return sym === GAME_SYMBOL[game] && d.every((c) => [a, b].includes(cardText(c)));
        });
        if (!known) r.rows.push(row);
      }
    }
  }
  r.rows.sort((a, b) => b.score! - a.score!);
  judge(r.rows, r.problems, r.notes, byScore);
}

/**
 * What to expect from becoming declarer at `bid`: for every sampled skat the best game and discard that cover the
 * bid, by the lab's estimate.
 */
export function outlook(g: GameState, bid: number, samples = 100): { win: number; score: number } {
  const fore = nextSeat(g.dealer) === 0;
  const games = [
    ...[...SUIT_GAMES, GRAND, NULL].map((game) => contract(game)),
    contract(NULL, { ouvert: true }),
  ];
  let win = 0;
  let score = 0;
  for (const { skat } of sampleLayouts(viewOf(g, 0), samples)) {
    const twelve = [...g.hands[0], ...skat];
    const all = toMask(twelve);
    let best = { win: 0, score: -2 * bid };
    for (const c of games) {
      const value = gameValue(twelve, c).value;
      if (value < bid) continue;
      for (let i = 0; i < 12; i++)
        for (let j = i + 1; j < 12; j++) {
          const away = [twelve[i]!, twelve[j]!];
          const put = toMask(away);
          const p = estimateWinMask(all & ~put, put, c.game, fore, sumPoints(away), c.ouvert);
          const x = value * p - 2 * value * (1 - p);
          if (x > best.score) best = { win: p, score: x };
        }
    }
    win += best.win / samples;
    score += best.score / samples;
  }
  return { win, score };
}

function checkBid(s: Scenario, g: GameState, r: Report): void {
  if (g.phase !== 'bidding') throw new Error('The auction is over.');
  const legal = legalBidActions(g.bidding);
  const canBid = legal.some((a) => a.type === 'bid');
  for (const o of s.options) {
    const isNumber = /^\d+$/.test(o.pick);
    const ok = isNumber
      ? canBid && nextBid(Number(o.pick) - 1) === Number(o.pick) && Number(o.pick) > g.bidding.value
      : legal.some((a) => a.type === o.pick);
    if (!ok) r.problems.push(`"${o.pick}" cannot be said here`);
    const expected =
      o.pick === 'pass' ? { win: 0, score: 0 } : outlook(g, isNumber ? Number(o.pick) : g.bidding.value);
    r.rows.push({ label: o.pick, verdict: o.verdict, points: 0, wins: [], ...expected });
  }
  const best = r.rows.find((x) => x.verdict === 'best');
  for (const x of r.rows) {
    if (!best || x === best) continue;
    const gain = x.score! - best.score!;
    if (gain > 2) r.problems.push(`"${x.label}" promises ${gain.toFixed(1)} more than the best choice`);
    if (x.verdict === 'bad' && gain > -3)
      r.problems.push(`"${x.label}" is called bad but costs only ${(-gain).toFixed(1)}`);
  }
}

function checkAfter(s: Scenario, g: GameState, r: Report): void {
  if (!s.after) return;
  const best = s.options.find((o) => o.verdict === 'best')!;
  const actions = parseActions(s.after);
  const first = actions[0]!;
  if (s.kind === 'play' && (first.type !== 'play' || first.card !== pickCards(best.pick)[0]))
    r.problems.push('"after" does not start with the best card');
  if (s.kind === 'discard') {
    const { discard, game } = parseDiscard(best.pick);
    if (
      first.type !== 'declare' ||
      first.contract.game !== game ||
      !discard.every((c) => first.discard?.includes(c))
    )
      r.problems.push('"after" does not start with the best discard');
  }
  if (
    s.kind === 'push' &&
    (first.type !== 'push' || !pickCards(best.pick).every((c) => first.cards.includes(c)))
  )
    r.problems.push('"after" does not start with the best pair');
  // Whoever stays silent goes on with the first card, whoever says something begins with the word.
  if (s.kind === 'kontra' && first.type !== (best.pick === 'silent' ? 'play' : best.pick))
    r.problems.push('"after" does not start with the best answer');
  let end = g;
  for (const a of actions) end = apply(end, a);
  const ramsch = end.ramsch?.result;
  if (ramsch) {
    r.notes.push(
      `played out: ${ramsch.points.join(', ')}, seat ${ramsch.losers.join(' and ') || 'nobody'} pays`,
    );
    if (ramsch.losers.includes(0)) r.problems.push('the best choice ends with a Ramsch that you pay for');
  } else if (end.phase === 'done' && end.result)
    r.notes.push(
      `played out: declarer ${end.result.declarerPoints}, defenders ${end.result.defenderPoints}, score ${end.result.score}`,
    );
  else r.notes.push(`"after" stops after ${end.tricks.length} tricks`);
}

/** Every card of `before` and `after`, judged from the seat that played it. */
function checkEveryCard(s: Scenario, samples: number, r: Report): void {
  let g = startOf(s);
  const actions = [...parseActions(s.before ?? ''), ...parseActions(s.after ?? '')];
  for (const a of actions) {
    if (a.type === 'play' && g.ramsch) {
      const weak = weakCard(g, a.card, 200);
      if (weak) r.notes.push(weak);
    } else if (a.type === 'play') {
      const seat = toAct(g)!;
      const rows = judgePlay(g, Math.min(samples, 40), 7);
      const mine = rows.find((x) => x.label === cardText(a.card))!;
      const best = rows.reduce((x, y) => (y.win + y.points / 250 > x.win + x.points / 250 ? y : x));
      const d = compare(best, mine);
      if (d.win > 0.04 || d.points > 4)
        r.notes.push(
          `trick ${g.tricks.length + 1}, seat ${seat} ${mine.label}: ${best.label} is better by ${pct(d.win)} and ${d.points.toFixed(1)} points`,
        );
    }
    g = apply(g, a);
  }
}

export function printReport(r: Report): void {
  const mark = r.problems.length ? '✗' : '✓';
  console.log(`\n${mark} ${r.level}  ${r.id}  (${r.kind}${r.samples ? `, ${r.samples} layouts` : ''})`);
  for (const x of [...r.rows].sort(
    (a, b) => (b.score ?? 0) - (a.score ?? 0) || b.win - a.win || b.points - a.points,
  )) {
    const score = x.score === undefined ? '' : `  score ${x.score.toFixed(1).padStart(6)}`;
    const points = x.points ? `${x.points.toFixed(1).padStart(5)} points` : '';
    console.log(
      `   ${x.label.padEnd(10)} ${(x.verdict ?? '').padEnd(5)} ${pct(x.win).padStart(6)}  ${points}${score}${x.open === undefined ? '' : `   open cards ${x.open}`}`,
    );
  }
  for (const n of r.notes) console.log(`   · ${n}`);
  for (const p of r.problems) console.log(`   ✗ ${p}`);
}

/** The last line. What nobody could judge must not hide among the puzzles that passed. */
export function summary(reports: readonly Report[]): string {
  const bad = reports.filter((r) => r.problems.length > 0).length;
  const line = `${reports.length} puzzles, ${bad} with problems`;
  const words = reports.filter((r) => r.kind === 'choice').length;
  if (words === 0) return line;
  return `${line}, ${words} only checked for form (answers in words cannot be played out)`;
}

// ---------------------------------------------------------------------------------------------------------
// Command line

/** The puzzles that are meant by names of levels and puzzles, or all of them. A check of nothing would always pass. */
export function choose(list: readonly Scenario[], names: readonly string[]): readonly Scenario[] {
  if (list.length === 0) throw new Error('There are no puzzles to check.');
  const unknown = names.filter((n) => !list.some((s) => s.level === n || s.id === n));
  if (unknown.length > 0) throw new Error(`There is no level and no puzzle "${unknown.join('", "')}".`);
  return list.filter((s) => names.length === 0 || names.includes(s.level) || names.includes(s.id));
}

async function main(args: string[]): Promise<void> {
  const flags = new Map(
    args
      .filter((a) => a.startsWith('--'))
      .map((a) => {
        const [k, v] = a.slice(2).split('=');
        return [k!, v ?? 'true'] as const;
      }),
  );
  const names = args.filter((a) => !a.startsWith('--'));
  let list: readonly Scenario[] = SCENARIOS;
  const file = flags.get('file');
  if (file) {
    const mod = (await import(pathToFileURL(file).href)) as Record<string, unknown>;
    list = Object.values(mod).filter(Array.isArray).flat() as Scenario[];
  }
  const quick = flags.has('quick');
  const reports = choose(list, names).map((s) => {
    const r = checkScenario(s, {
      samples: Number(flags.get('samples') ?? (quick ? 40 : 200)),
      quick,
      deep: flags.has('deep'),
    });
    printReport(r);
    return r;
  });
  const ids = list.map((s) => s.id);
  const twice = ids.filter((id, i) => ids.indexOf(id) !== i);
  if (twice.length) console.log(`\n✗ ids used twice: ${twice.join(', ')}`);
  console.log(`\n${summary(reports)}`);
  if (twice.length || reports.some((r) => r.problems.length > 0)) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await main(process.argv.slice(2));
