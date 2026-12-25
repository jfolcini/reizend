/**
 * Deals the questions for the exercises about one card, and counts out what every card in them is worth.
 *
 *   node scripts/deal-drills.ts mine first /tmp/deal   looks for good questions of one kind until it is stopped, and notes them
 *                                                      in /tmp/deal/first.jsonl. Stop and start again as you like.
 *                                                      Kinds: first, later, smear, grand, null
 *   node scripts/deal-drills.ts write /tmp/deal        adds what was found to data/drills/*.json and sorts all questions into steps.
 *                                                      With the name of a stack behind it, only this one.
 *   node scripts/deal-drills.ts again /tmp/deal first-lead
 *                                                      counts every question of a stack once more with other random numbers and in other
 *                                                      suits, and notes in its file how many answers changed. Can be stopped, too.
 *
 * A card is worth the share of layouts in which the defenders win after it. The layouts are the ones the strongest computer player
 * imagines (src/ai/layouts.ts): the hidden cards as they may lie, in proportion to how well they explain the auction, the
 * discard and the play so far. Each is solved with open cards. All cards are tried in the same layouts, so the difference between two
 * cards is known far better than the chance to win itself.
 *
 * A question is kept if the first rule that comes to mind leads to one of the best cards, if every other card can be explained by a rule
 * as well (`whyUnfair`), and if the distance between good and bad cards is far beyond the error of the count.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { dealLayouts, drawLayouts, maskPoints, plausibility } from '../src/ai/layouts.ts';
import { EVERY_TRICK, pointsNeeded } from '../src/ai/play.ts';
import { load, movesReaching } from '../src/ai/solver.ts';
import {
  AS_GOOD,
  type CardQuestion,
  firstLead,
  fromLine,
  grandLead,
  laterLead,
  looksOf,
  MISTAKE,
  nullLead,
  outcomeOf,
  partnersTrick,
  toLine,
} from '../src/app/drills/gen/cards.ts';
import { mixed, type Random, stream } from '../src/app/drills/gen/common.ts';
import { firstThought, whyUnfair } from '../src/app/drills/opinion.ts';
import type { Stack, StackId } from '../src/app/drills/stacks.ts';
import type { LevelId } from '../src/content/levels.ts';
import {
  type Card,
  type GameState,
  knowledge,
  legalCards,
  NULL,
  rng,
  toMask,
  type View,
  viewOf,
} from '../src/engine/index.ts';
import { isMain } from './is-main.ts';

// ---------------------------------------------------------------------------------------------- the counting

/** One entry per layout: how much it counts, and with which cards the player's side wins. */
export interface Count {
  share: number[];
  won: number[];
}

/** Plays every card of the player to move in about this many layouts. */
export function count(v: View, layouts: number, random: Random): Count {
  const c = v.contract!;
  const k = knowledge(v);
  const legal = toMask(legalCards(v.hand, v.trick, c.game));
  const l = dealLayouts(v, k, 40 * layouts, random);
  plausibility(v, k, l);
  let played = 0;
  for (const t of [...v.tricks, { leader: v.leader, cards: v.trick }])
    t.cards.forEach((x, i) => {
      if ((t.leader + i) % 3 === v.declarer) played |= 1 << x;
    });
  const out: Count = { share: [], won: [] };
  for (const { index, share } of drawLayouts(l, layouts, random)) {
    const hands: [number, number, number] = [l.hands[0][index]!, l.hands[1][index]!, l.hands[2][index]!];
    const skat = l.skat[index]!;
    // Against a Null the defenders win if the declarer takes a trick, otherwise if he falls short of his points.
    const need = c.game === NULL ? 1 : pointsNeeded(c, v.bid, hands[v.declarer!] | played | skat);
    if (need === EVERY_TRICK) continue;
    const points = c.game === NULL ? 0 : k.declarerPoints + maskPoints(skat);
    load({ game: c.game, declarer: v.declarer!, hands, leader: v.leader, trick: v.trick, points });
    const reach = movesReaching(need) & legal;
    out.share.push(share * layouts);
    out.won.push(c.game === NULL ? reach : legal & ~reach);
  }
  return out;
}

const bit = (mask: number, c: Card): number => (mask >>> c) & 1;
const total = (c: Count): number => c.share.reduce((a, b) => a + b, 0);

/** Wins in 100 deals. */
export const winRate = (n: Count, c: Card): number =>
  (100 * n.share.reduce((sum, s, i) => sum + s * bit(n.won[i]!, c), 0)) / total(n);

/** In how many of 100 deals `a` wins more than `b`, with the standard error of that number. */
export function lead(n: Count, a: Card, b: Card): { by: number; error: number } {
  const all = total(n);
  const by = n.share.reduce((sum, s, i) => sum + s * (bit(n.won[i]!, a) - bit(n.won[i]!, b)), 0) / all;
  const spread = n.share.reduce(
    (sum, s, i) => sum + ((s / all) * (bit(n.won[i]!, a) - bit(n.won[i]!, b) - by)) ** 2,
    0,
  );
  return { by: 100 * by, error: 100 * Math.sqrt(spread) };
}

/** What every card is behind this one, in wins in 100. A card that did better by a little luck is not behind. */
export const behind = (n: Count, legal: readonly Card[], best: Card): Map<Card, number> =>
  new Map(legal.map((c) => [c, Math.max(0, Math.round(lead(n, best, c).by))]));

// ----------------------------------------------------------------------------------------- is it a question?

export interface Finding {
  /** Why it is no good question. Left out if it is one. */
  no?: string;
  line?: string;
  layouts?: number;
  /** How many standard errors lie between what was counted and a different answer. */
  sure?: number;
}

/** Layouts per round. After the first round the hopeless ones are out, after the second most questions are clear. */
const ROUNDS = [120, 480, 900];
/**
 * A Null gets ten times as many. It needs them, because few layouts explain why somebody plays Null, so the same ones come up
 * again and again. And it can have them: a Null is solved about fifteen times as fast as a Grand.
 */
const manyFor = (g: GameState, layouts: number): number =>
  g.contract!.game === NULL ? 10 * layouts : layouts;
/** So many standard errors have to lie between good and bad: early on, and when there is nothing left to count. */
const SURE = [Number.POSITIVE_INFINITY, 3, 2.6];
/** The rule may be this much behind the luckiest card and still be called the best. */
const LUCK = 2;

/**
 * The smallest distance, in standard errors, between what was counted and a number that would change the answer: a good
 * card that is bad, a bad one that is good, or a good one that leaves the best card behind.
 */
function surely(n: Count, legal: readonly Card[], best: Card, found: ReadonlyMap<Card, number>): number {
  const margins = legal.map((c) => {
    const { by, error } = lead(n, best, c);
    const o = outcomeOf(found.get(c)!);
    if (error === 0 || o === 'close') return Number.POSITIVE_INFINITY;
    const room = o === 'right' ? Math.min(MISTAKE - 0.5 - by, by + AS_GOOD + 0.5) : by - AS_GOOD - 0.5;
    return room / error;
  });
  return Math.min(...margins);
}

/** Counts a position out as far as it takes. */
export function examine(g: GameState, level: LevelId, seed: number): Finding {
  const view = viewOf(g, 0);
  const legal = legalCards(view.hand, view.trick, view.contract!.game);
  const thought = firstThought(view);
  if (!thought) return { no: 'no rule' };
  const n: Count = { share: [], won: [] };
  for (const [i, layouts] of ROUNDS.entries()) {
    const more = count(view, manyFor(g, layouts), rng(1000 * seed + i));
    n.share.push(...more.share);
    n.won.push(...more.won);
    if (!n.share.length) return { no: 'no layouts' };
    const rate = (c: Card): number => winRate(n, c);
    const highest = (some: readonly Card[]): Card => some.reduce((a, b) => (rate(b) > rate(a) ? b : a));
    const top = highest(legal);
    // Of two good cards take the one no other rule speaks against.
    const { cards, clean } = thought;
    const lucky = highest(cards);
    const best = clean.length && lead(n, lucky, highest(clean)).by <= LUCK ? highest(clean) : lucky;
    const gap = lead(n, top, best);
    if (gap.by - (i < ROUNDS.length - 1 ? 2 * gap.error : 0) > LUCK)
      return { no: 'the first rule is not among the best' };
    const wide = legal.some((c) => {
      const x = lead(n, best, c);
      return x.by + 2 * x.error >= MISTAKE;
    });
    if (!wide) return { no: 'nothing at stake' };
    if (i === 0) continue;
    const found = behind(n, legal, best);
    const line = toLine(g, best, found);
    const sure = Math.min(99, Math.round(10 * surely(n, legal, best, found)) / 10);
    const counted = { line, layouts: Math.round(total(n)), sure };
    const no = whyUnfair(fromLine(line), level) ?? (sure >= SURE[i]! ? null : 'too close');
    if (!no) return counted;
    if (no !== 'too close' || i === ROUNDS.length - 1) return { no, ...counted };
  }
  return { no: 'too close' };
}

// ----------------------------------------------------------------------------------------------------- mining

type Kind = 'first' | 'later' | 'smear' | 'grand' | 'null';

export const KINDS: Record<Kind, { level: LevelId; make: (r: Random) => GameState }> = {
  first: { level: 'kontra', make: firstLead },
  later: { level: 'kontra', make: laterLead },
  smear: { level: 'kontra', make: partnersTrick },
  grand: { level: 'grand', make: grandLead },
  null: { level: 'grand', make: nullLead },
};

interface Note extends Finding {
  n: number;
}

/** So far the numbers have been gone through for the stacks in the repository. A new folder starts behind them. */
const DONE: Record<Kind, number> = { first: 282, later: 352, smear: 493, grand: 180, null: 212 };

/** One JSON object per line. The last line may have been cut off when the program was stopped. */
const linesIn = (file: string): string[] =>
  existsSync(file)
    ? readFileSync(file, 'utf8')
        .split('\n')
        .filter((x) => x.endsWith('}'))
    : [];
const notesIn = (dir: string, kind: Kind): Note[] =>
  linesIn(path.join(dir, `${kind}.jsonl`)).map((x) => JSON.parse(x) as Note);

function mine(kind: Kind, dir: string, want: number): void {
  const { level, make } = KINDS[kind];
  mkdirSync(dir, { recursive: true });
  const before = notesIn(dir, kind);
  let found = before.filter((x) => !x.no).length;
  for (let n = (before.at(-1)?.n ?? DONE[kind]) + 1; found < want; n++) {
    const x = examine(make(stream(`deal/${kind}`, n)), level, n);
    appendFileSync(path.join(dir, `${kind}.jsonl`), `${JSON.stringify({ n, ...x })}\n`);
    if (x.no) continue;
    found++;
    console.log(`${kind} ${found} of ${n}: ${x.line}, ${x.layouts} layouts, ${x.sure} errors apart`);
  }
}

// ------------------------------------------------------------------------------------------------ the stacks

const FOLDER = path.resolve(import.meta.dirname, '../data/drills');
const fileOf = (id: StackId): string => path.join(FOLDER, `${id}.json`);
export const readStack = (id: StackId): Stack => JSON.parse(readFileSync(fileOf(id), 'utf8')) as Stack;
const writeStack = (id: StackId, stack: Stack): void => {
  mkdirSync(FOLDER, { recursive: true });
  writeFileSync(fileOf(id), `${JSON.stringify(stack, null, 1)}\n`);
};

interface Found {
  line: string;
  q: CardQuestion;
  /** What two questions have in common: the order of the players and the rule. */
  sort: string;
  /** How much the other cards cost on average. Beyond 15 wins in 100 more makes no difference to the eye. */
  clear: number;
}

/** The rules explain the answer whatever the suits are called. */
const fairInEveryLook = (line: string, level: LevelId): boolean =>
  Array.from({ length: looksOf(line) }, (_, i) => i).every(
    (look) => whyUnfair(fromLine(line, look), level) === null,
  );

/** Counted far enough, whatever the rules said at the time. */
function isClear({ line, sure = 0, layouts = 0 }: Note): boolean {
  if (!line) return false;
  const twoRounds = manyFor(fromLine(line).state, ROUNDS[0]! + ROUNDS[1]!);
  return layouts >= 0.9 * twoRounds && sure >= SURE[layouts > twoRounds ? 2 : 1]!;
}

function kindOf(line: string): Kind {
  const [, , , named, played] = line.split(' ') as [string, string, string, string, string];
  if (named.startsWith('N')) return 'null';
  if (named.startsWith('G')) return 'grand';
  return played === '-' ? 'first' : played.length % 3 === 0 ? 'later' : 'smear';
}
/** The line without the answers. */
const positionIn = (line: string): string => line.slice(0, line.lastIndexOf(' '));

/** The questions of a kind that are in the stacks already, and what was found since. The notes know better if both have one. */
function linesOf(dir: string, kind: Kind): string[] {
  const notes = notesIn(dir, kind);
  const noted = new Set(notes.flatMap(({ line }) => (line ? [positionIn(line)] : [])));
  const stacked = (Object.keys(STACKS) as StackId[]).flatMap((id) => readStack(id).steps.flat());
  return [
    ...stacked.filter((line) => kindOf(line) === kind && !noted.has(positionIn(line))),
    ...notes.filter(isClear).map((x) => x.line!),
  ];
}

/** All good questions of a kind, by the rules as they are now. */
function good(dir: string, kind: Kind): Found[] {
  const { level } = KINDS[kind];
  return linesOf(dir, kind).flatMap((line) => {
    if (!fairInEveryLook(line, level)) return [];
    const q = fromLine(line);
    // Counted before a rule spoke against its best card, and another one is as good: `examine` would choose that one now.
    const { rule, clean } = firstThought(q.view)!;
    if (!clean.includes(q.best) && clean.some((c) => q.behind.get(c)! <= LUCK)) return [];
    const others = [...q.behind].filter(([c]) => c !== q.best).map(([, n]) => Math.min(15, n));
    return [
      {
        line,
        q,
        sort: `${kind} ${q.state.declarer} ${q.view.trick.length} ${rule}`,
        clear: others.reduce((a, b) => a + b, 0) / others.length,
      },
    ];
  });
}

/** Takes from every sort in turn, so that what is rare gets its share, and shuffles the result. */
function assorted(from: readonly Found[], want: number): string[] {
  const sorts = new Map<string, Found[]>();
  for (const x of from) sorts.set(x.sort, [...(sorts.get(x.sort) ?? []), x]);
  const out: Found[] = [];
  for (let i = 0; out.length < Math.min(want, from.length); i++)
    for (const x of sorts.values()) if (x[i] && out.length < want) out.push(x[i]!);
  return mixed(stream('stack', out.length), out).map((x) => x.line);
}

/** The clearer half and the closer half, each with both orders of the players. */
function halves(all: readonly Found[]): [Found[], Found[]] {
  const out: [Found[], Found[]] = [[], []];
  for (const declarer of [1, 2]) {
    const some = all.filter((x) => x.q.state.declarer === declarer).sort((a, b) => b.clear - a.clear);
    const n = Math.ceil(some.length / 2);
    out[0].push(...some.slice(0, n));
    out[1].push(...some.slice(n));
  }
  return out;
}

/** Questions per step. Whoever does ten a day sees one again after a week or two. */
const PER_STEP = 110;

const STACKS: Record<StackId, { about: string; steps: (dir: string) => Found[][] }> = {
  'first-lead': {
    about:
      'First leads against a suit game. Steps 1 and 2: the first trick, clear and closer. Step 3: after an early trick.',
    steps: (dir) => [...halves(good(dir, 'first')), good(dir, 'later')],
  },
  'smear-or-save': {
    about:
      'Partner is winning the trick of a suit game. Step 1: last to play, clear. Step 2: closer, and the declarer to come. Step 3: long hands.',
    steps: (dir) => {
      const all = good(dir, 'smear');
      const long = all.filter((x) => x.q.hand.length >= 7);
      const [clear, close] = halves(all.filter((x) => x.q.hand.length < 7 && x.q.view.trick.length === 2));
      return [
        clear,
        [...close, ...all.filter((x) => x.q.hand.length < 7 && x.q.view.trick.length === 1)],
        long,
      ];
    },
  },
  'lead-no-trump': {
    about: 'First leads against Grand (step 1) and Null (step 2), and closer ones against both (step 3).',
    steps: (dir) => {
      const [grand, closeGrand] = halves(good(dir, 'grand'));
      const [none, closeNone] = halves(good(dir, 'null'));
      return [grand, none, [...closeGrand, ...closeNone]];
    },
  },
};

function write(dir: string, only?: string): void {
  for (const [id, { about, steps }] of Object.entries(STACKS) as [StackId, (typeof STACKS)[StackId]][]) {
    if (only && id !== only) continue;
    const stack = { about, again: [], steps: steps(dir).map((x) => assorted(x, PER_STEP)) };
    writeStack(id, stack);
    console.log(`${id}: ${stack.steps.map((x) => x.length).join(', ')} questions`);
  }
}

// ------------------------------------------------------------------------------------------- counting again

/** Does the answer hold in another sample? Where that is close, it goes on counting, as the first count did. */
export function recount(
  q: CardQuestion,
  layouts: number,
  random: Random,
): { changed: boolean; moved: boolean } {
  const n = count(q.view, layouts, random);
  if (surely(n, q.legal, q.best, q.behind) < SURE[1]!) {
    const more = count(q.view, 1.5 * layouts, random);
    n.share.push(...more.share);
    n.won.push(...more.won);
  }
  const now = behind(n, q.legal, q.best);
  const top = Math.max(...q.legal.map((c) => winRate(n, c)));
  const was = q.legal.map((c) => outcomeOf(q.behind.get(c)!));
  const is = q.legal.map((c) => outcomeOf(now.get(c)!));
  return {
    changed:
      top - winRate(n, q.best) >= AS_GOOD + 0.5 ||
      was.some((o, i) => (o === 'right' && is[i] === 'wrong') || (o === 'wrong' && is[i] === 'right')),
    moved: was.some((o, i) => o !== is[i]),
  };
}

interface Recount {
  line: string;
  changed: boolean;
  moved: boolean;
}

function again(dir: string, id: StackId, layouts: number): void {
  const file = path.join(dir, `again-${layouts}-and-more.jsonl`);
  const known = new Map(
    linesIn(file).map((x) => {
      const old = JSON.parse(x) as Recount;
      return [old.line, old] as const;
    }),
  );
  const lookUp = (line: string): Recount => {
    const old = known.get(line);
    if (old) return old;
    // The number of the deal picks the suits, too: a learner sees them all, and what the cards are worth should not change.
    const deal = Number(line.split(' ')[0]);
    const q = fromLine(line, deal);
    const now = { line, ...recount(q, manyFor(q.state, layouts), rng(deal + 7_000_003)) };
    appendFileSync(file, `${JSON.stringify(now)}\n`);
    return now;
  };
  const stack = readStack(id);
  const held = stack.steps.map((lines, step) => {
    const results = lines.map(lookUp);
    const sum = (what: 'changed' | 'moved'): number => results.filter((x) => x[what]).length;
    const all = { questions: lines.length, layouts, changed: sum('changed'), moved: sum('moved') };
    console.log(`${id}, step ${step + 1}: ${JSON.stringify(all)}`);
    return all;
  });
  writeStack(id, { ...stack, again: held });
}

// ----------------------------------------------------------------------------------------------------- start

const [command, first = '', ...rest] = isMain(import.meta.url) ? process.argv.slice(2) : [];
if (command === 'mine') mine(first as Kind, rest[0]!, Number(rest[1] ?? Number.POSITIVE_INFINITY));
if (command === 'write') write(first, rest[0]);
if (command === 'again') again(first, rest[0] as StackId, Number(rest[1] ?? 1000));
