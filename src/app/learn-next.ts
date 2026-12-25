/** What there is to do in each level, what is done, and the one thing to do next. No DOM, no storage. */

import type { Strength } from '../ai/types.ts';
import { LABELS } from '../content/labels.ts';
import { inlineTitle, LEVELS, type Level, type LevelId } from '../content/levels.ts';
import type { Scenario } from '../content/scenario.ts';
import type { Walkthrough } from '../content/walkthrough.ts';
import { cap, type HouseRules, OFFICIAL_RULES } from '../engine/index.ts';
import type { Drill } from './drills/index.tsx';
import type { Progress } from './progress.ts';
import { hashOf } from './shell-route.ts';

/** What there is besides the lessons: every level has exactly one of those. */
export interface Content {
  scenarios: readonly Pick<Scenario, 'id' | 'level' | 'title' | 'titleDe'>[];
  games: readonly Pick<Walkthrough, 'id' | 'level' | 'title' | 'titleDe'>[];
  drills: readonly Pick<Drill, 'id' | 'level' | 'title' | 'titleDe' | 'blurb'>[];
}

/** Right answers after which a drill counts as done and earns its stroke. */
export const DRILL_GOAL = 5;
/** Deals to play before each level beyond the first is complete. */
const DEALS_PER_LEVEL = 3;
/** After a break this long, missed puzzles come before anything new. */
const BREAK_MS = 4 * 3600_000;

type StepKind = 'lesson' | 'game' | 'drill' | 'puzzle';
export interface Step {
  kind: StepKind;
  id: string;
  level: LevelId;
  title: string;
  titleDe: string;
  /** `begun` is for lessons only: there is a bookmark in it. */
  state: 'new' | 'begun' | 'missed' | 'done';
}

export const lessonKey = (id: LevelId): string => `lesson-${id}`;
export const lessonHref = (id: LevelId): string => hashOf({ at: 'lesson', level: id });

function lessonState(id: LevelId, p: Progress): Step['state'] {
  if (p.done[lessonKey(id)]) return 'done';
  return p.reading[id]?.part ? 'begun' : 'new';
}

/** Everything a level offers, in the order it is meant to be done. */
export function levelSteps(id: LevelId, p: Progress, c: Content): Step[] {
  const l = LEVELS.find((x) => x.id === id)!;
  const done = (key: string): Step['state'] => (p.done[key] ? 'done' : 'new');
  const steps: Step[] = [
    { kind: 'lesson', id, level: id, title: l.title, titleDe: l.titleDe, state: lessonState(id, p) },
  ];
  for (const g of c.games)
    if (g.level === id)
      steps.push({
        kind: 'game',
        id: g.id,
        level: id,
        title: g.title,
        titleDe: g.titleDe,
        state: done(g.id),
      });
  for (const d of c.drills)
    if (d.level === id)
      steps.push({
        kind: 'drill',
        id: d.id,
        level: id,
        title: d.title,
        titleDe: d.titleDe,
        state: (p.drills[d.id]?.right ?? 0) >= DRILL_GOAL ? 'done' : 'new',
      });
  for (const s of c.scenarios)
    if (s.level === id)
      steps.push({
        kind: 'puzzle',
        id: s.id,
        level: id,
        title: s.title,
        titleDe: s.titleDe,
        state: p.missed[s.id] ? 'missed' : done(s.id),
      });
  return steps;
}

/** So many things tried out in a level are work on it. Fewer are a look around. */
const AT_WORK = 3;
const isAtWork = (steps: readonly Step[]): boolean =>
  steps.filter((s) => s.kind !== 'lesson' && s.state !== 'new').length >= AT_WORK;

/**
 * The level the learner is working on: the highest one with real practice in it. Opening a lesson does not
 * count, because people look around before they start.
 */
export function currentLevel(p: Progress, c: Content): Level {
  let found = LEVELS[0]!;
  for (const l of LEVELS) if (isAtWork(levelSteps(l.id, p, c))) found = l;
  return found;
}

/** Has the learner begun to read this level, or a higher one? */
export const reached = (id: LevelId, p: Progress): boolean =>
  LEVELS.slice(LEVELS.findIndex((l) => l.id === id)).some((l) => lessonState(l.id, p) !== 'new');

/** Whoever has not chosen sits down with beginners, and from level 3 on with club players. */
export const strengthOf = (p: Progress): Strength =>
  p.settings.strength ?? (reached('pik', p) ? 'club' : 'beginner');

/** Bidding is the subject of level 2. Until then the coach does it, unless the learner wants to. */
export const skipsAuction = (p: Progress): boolean =>
  (p.settings.auction ?? (reached('herz', p) ? 'bid' : 'skip')) === 'skip';

/** Kontra and Ramsch are the subject of level 8. Until then the table goes by the book, unless the learner knows better. */
export const playsPubRules = (p: Progress): boolean =>
  (p.settings.rules ?? (reached('ramsch', p) ? 'pub' : 'official')) === 'pub';
export const rulesOf = (p: Progress): HouseRules => (playsPubRules(p) ? p.settings.pub : OFFICIAL_RULES);

export interface Suggestion {
  kind: StepKind | 'again' | 'mixed' | 'deal';
  level: LevelId;
  /** Id of the lesson, game, drill or puzzle, if it is about one. */
  id?: string;
  href: string;
  title: string;
  titleDe: string;
  text: string;
  /** Label of the button. */
  action: string;
  actionDe: string;
}

const COUNT = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
/** Small numbers as words, the rest as digits. */
export const countWord = (n: number): string => COUNT[n] ?? String(n);
/** For titles inside a sentence; names of games keep their capital. */
export const lower = (s: string): string =>
  /^(Grand|Null|Kontra|Ramsch|Schneider|Schwarz|German)\b/.test(s)
    ? s
    : s.charAt(0).toLowerCase() + s.slice(1);

function suggest(s: Step, p: Progress, c: Content): Suggestion {
  const l = LEVELS.find((x) => x.id === s.level)!;
  const base = { level: s.level, id: s.id };
  switch (s.kind) {
    case 'lesson':
      if (s.state === 'begun')
        return {
          ...base,
          kind: 'lesson',
          href: lessonHref(l.id),
          title: `Go on with ${l.n === 1 ? 'the basics' : inlineTitle(l)}`,
          titleDe: `Weiter: ${l.titleDe}`,
          text: `You are in the middle of level ${l.n}. The page opens where you left it.`,
          action: 'Go on reading',
          actionDe: 'Weiterlesen',
        };
      return {
        ...base,
        kind: 'lesson',
        href: lessonHref(l.id),
        title: l.n === 1 ? 'Start with the basics' : `Next: ${inlineTitle(l)}`,
        titleDe: l.n === 1 ? 'Erst die Grundlagen' : `Als Nächstes: ${l.titleDe}`,
        text:
          l.n === 1
            ? 'The deck, the trumps, the tricks and the race to 61. Come back here afterwards and try it with real cards.'
            : `${l.promise} The lesson takes about ${l.minutes} minutes.`,
        action: `Read level ${l.n}`,
        actionDe: `Stufe ${l.n} lesen`,
      };
    case 'game':
      return {
        ...base,
        kind: 'game',
        href: `#game-${s.id}`,
        title: 'Watch a whole game',
        titleDe: 'Ein ganzes Spiel ansehen',
        text: `“${s.title}”, trick by trick, with the thoughts behind every card.`,
        action: 'Open the game',
        actionDe: 'Spiel ansehen',
      };
    case 'drill': {
      const d = c.drills.find((x) => x.id === s.id)!;
      const right = p.drills[s.id]?.right ?? 0;
      return {
        ...base,
        kind: 'drill',
        href: `#drill-${s.id}`,
        title: `Drill: ${lower(s.title)}`,
        titleDe: `Übung: ${d.titleDe}`,
        text: `${d.blurb}${/[.?]$/.test(d.blurb) ? '' : '.'} ${
          right > 0
            ? `${cap(countWord(right))} right so far, ${countWord(DRILL_GOAL)} make a stroke on the mat.`
            : `${cap(countWord(DRILL_GOAL))} right answers make a stroke on the mat.`
        }`,
        action: right > 0 ? 'Go on' : 'Start the drill',
        actionDe: right > 0 ? 'Weiter' : 'Übung starten',
      };
    }
    default:
      return {
        ...base,
        kind: 'puzzle',
        href: `#puzzle-${s.id}`,
        title: s.title,
        titleDe: s.titleDe,
        text: `A puzzle from level ${l.n}, ${inlineTitle(l)}. You hold the cards, one decision matters.`,
        action: 'Solve it',
        actionDe: 'Lösen',
      };
  }
}

/** The one thing to do next. */
export function nextStep(p: Progress, c: Content, now: number): Suggestion {
  const cur = currentLevel(p, c);
  return (
    winBack(p, c, now) ??
    nextInLevels(p, c, cur) ??
    lastToWinBack(p, c) ??
    againstTheRust(p, c, cur) ??
    justPlay(cur)
  );
}

/** Puzzles that went wrong, as soon as there are a few of them or the learner comes back after a break. */
function winBack(p: Progress, c: Content, now: number): Suggestion | null {
  const missed = c.scenarios.filter((s) => p.missed[s.id]);
  const [first] = missed;
  if (!first || (missed.length < 3 && now - p.at <= BREAK_MS)) return null;
  if (missed.length === 1)
    return {
      ...tryAgain(first),
      title: 'One puzzle to win back',
      titleDe: '1 Aufgabe zurückholen',
      text: `“${first.title}” went wrong last time. The second try is where it sticks.`,
    };
  return {
    kind: 'again',
    level: first.level,
    href: '#mixed',
    title: `${cap(countWord(missed.length))} puzzles to win back`,
    titleDe: `${missed.length} Aufgaben zurückholen`,
    text: 'They went wrong last time. A mixed set starts with them, because the second try is where it sticks.',
    action: 'Start a mixed set',
    actionDe: 'Gemischte Aufgaben',
  };
}

const tryAgain = (s: Content['scenarios'][number]) => ({
  kind: 'again' as const,
  level: s.level,
  id: s.id,
  href: `#puzzle-${s.id}`,
  action: 'Try it again',
  actionDe: 'Neuer Versuch',
});

/** From the current level upwards, then whatever was skipped below: something new, or a few deals before the next level. */
function nextInLevels(p: Progress, c: Content, cur: Level): Suggestion | null {
  for (const l of [...LEVELS.slice(cur.n - 1), ...LEVELS.slice(0, cur.n - 1)]) {
    const steps = levelSteps(l.id, p, c);
    // Whoever is at work in a level without its lesson does not need to be sent there.
    const open = steps.find(
      (s) => (s.state === 'new' || s.state === 'begun') && !(s.kind === 'lesson' && isAtWork(steps)),
    );
    if (open) return suggest(open, p, c);
    const wanted = DEALS_PER_LEVEL * (l.n - 1);
    if (l.n >= cur.n && p.games.length < wanted)
      return playDeals(l, Math.min(DEALS_PER_LEVEL, wanted - p.games.length));
  }
  return null;
}

const playDeals = (l: Level, n: number): Suggestion => ({
  kind: 'deal',
  level: l.id,
  href: PLAY_AFTER[l.id]?.[0]?.href ?? '#play',
  title: `Now play ${countWord(n)} ${n === 1 ? 'deal' : 'deals'}`,
  titleDe: `Jetzt ${n} ${n === 1 ? 'Spiel' : 'Spiele'} machen`,
  text: `Level ${l.n} is done on paper. At the table nobody tells you which question is being asked.`,
  action: 'Sit down',
  actionDe: 'Hinsetzen',
});

function lastToWinBack(p: Progress, c: Content): Suggestion | null {
  const left = c.scenarios.find((s) => p.missed[s.id]);
  return left
    ? {
        ...tryAgain(left),
        title: 'One puzzle to win back',
        titleDe: '1 Aufgabe zurückholen',
        text: `“${left.title}” is the only one still open.`,
      }
    : null;
}

/** Puzzles and deals take turns, once everything has been done. */
function againstTheRust(p: Progress, c: Content, cur: Level): Suggestion | null {
  const lastDeal = p.games.at(-1)?.at ?? 0;
  const lastPuzzle = Math.max(0, ...c.scenarios.map((s) => p.done[s.id] ?? 0));
  if (c.scenarios.length === 0 || lastDeal <= lastPuzzle) return null;
  return {
    kind: 'mixed',
    level: cur.id,
    href: '#mixed',
    title: 'Ten puzzles against the rust',
    titleDe: 'Zehn Aufgaben gegen das Einrosten',
    text: 'You have done everything once. The mixed set brings back what you solved longest ago.',
    action: 'Start a mixed set',
    actionDe: 'Gemischte Aufgaben',
  };
}

const justPlay = (cur: Level): Suggestion => ({
  kind: 'deal',
  level: cur.id,
  href: '#play',
  title: 'Play a deal',
  titleDe: 'Ein Spiel machen',
  text: 'Everything here is done. What is left is practice at the table, and the review after every deal.',
  action: 'Sit down',
  actionDe: 'Hinsetzen',
});

export interface TableOffer {
  href: string;
  en: string;
  de: string;
}
const ANY_DEAL: TableOffer = { href: '#play', en: 'Play a deal', de: LABELS['Play a deal'] };
/** What to practice at the table after a level. Without an entry any cards will do. */
const PLAY_AFTER: Partial<Record<LevelId, readonly TableOffer[]>> = {
  kreuz: [{ href: '#play-alone', en: 'Play alone', de: 'Allein spielen' }],
  kontra: [{ href: '#play-defend', en: 'Play as a defender', de: 'Gegenspiel üben' }],
  grand: [
    { href: '#play-grand', en: 'Play a Grand', de: 'Einen Grand spielen' },
    { href: '#play-null', en: 'Play a Null', de: 'Einen Null spielen' },
  ],
  ramsch: [
    { href: '#play-kontra', en: 'Kontra or not? At the table', de: 'Kontra am Tisch' },
    { href: '#play-ramsch', en: 'Play a Ramsch', de: 'Einen Ramsch spielen' },
  ],
};
export const tableOffers = (id: LevelId): readonly TableOffer[] => PLAY_AFTER[id] ?? [ANY_DEAL];
