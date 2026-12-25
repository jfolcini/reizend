/**
 * Addresses of the screens. Plain hashes with letters, digits and hyphens only: nothing else survives between
 * a claude.ai artifact and its address bar. Lessons on pages of their own link to `#train-<level>`.
 */
import { LEVELS, type LevelId } from '../lessons/levels.ts';

export const PARTS = ['sayings', 'words', 'cards', 'numbers', 'sentences'] as const;
export type Part = (typeof PARTS)[number];

export type Route =
  | { at: 'path' }
  | { at: 'train' }
  | { at: 'level'; level: LevelId }
  /** `part`: anchor of a section. */
  | { at: 'lesson'; level: LevelId; part?: string }
  | { at: 'mixed' }
  | { at: 'puzzle'; id: string }
  | { at: 'game'; id: string }
  | { at: 'drill'; id: string }
  /** `from`: id of the puzzle whose position is played out. */
  | { at: 'play'; from?: string }
  | { at: 'phrases'; part: Part }
  | { at: 'options' };

export type Tab = 'path' | 'train' | 'play' | 'phrases';

const isLevel = (x: string): x is LevelId => LEVELS.some((l) => l.id === x);

/** Reads a hash. Anything unknown leads to the path, never to an error. */
export function parseRoute(hash: string): Route {
  const name = hash.replace(/^#/, '').toLowerCase();
  if (!/^[a-z0-9-]*$/.test(name)) return { at: 'path' };
  const cut = name.indexOf('-');
  const head = cut < 0 ? name : name.slice(0, cut);
  const rest = cut < 0 ? '' : name.slice(cut + 1);
  switch (head) {
    case 'train':
      return isLevel(rest) ? { at: 'level', level: rest } : { at: 'train' };
    case 'lesson': {
      const [name = '', ...part] = rest.split('-');
      if (!isLevel(name)) return { at: 'path' };
      return part.some(Boolean)
        ? { at: 'lesson', level: name, part: part.join('-') }
        : { at: 'lesson', level: name };
    }
    case 'mixed':
      return { at: 'mixed' };
    case 'puzzle':
    case 'game':
    case 'drill':
      return rest ? { at: head, id: rest } : { at: 'train' };
    case 'play':
      return rest ? { at: 'play', from: rest } : { at: 'play' };
    case 'phrases':
      return { at: 'phrases', part: PARTS.find((p) => p === rest) ?? 'sayings' };
    case 'options':
      return { at: 'options' };
    default:
      return { at: 'path' };
  }
}

export function hashOf(r: Route): string {
  switch (r.at) {
    case 'level':
      return `#train-${r.level}`;
    case 'lesson':
      return r.part ? `#lesson-${r.level}-${r.part}` : `#lesson-${r.level}`;
    case 'puzzle':
    case 'game':
    case 'drill':
      return `#${r.at}-${r.id}`;
    case 'play':
      return r.from ? `#play-${r.from}` : '#play';
    case 'phrases':
      return r.part === 'sayings' ? '#phrases' : `#phrases-${r.part}`;
    default:
      return `#${r.at}`;
  }
}

/** Which tab is lit. The options belong to none. */
export function tabOf(r: Route): Tab | null {
  switch (r.at) {
    case 'path':
    case 'play':
    case 'phrases':
      return r.at;
    case 'options':
      return null;
    default:
      return 'train';
  }
}

/** Screens that take the whole phone: one thing to do, a way back, no tabs. */
const INNER: readonly Route['at'][] = ['lesson', 'puzzle', 'game', 'drill', 'mixed', 'options'];
export const isInner = (r: Route): boolean => INNER.includes(r.at);
