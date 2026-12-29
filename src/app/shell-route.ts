/**
 * Addresses of the screens. Plain hashes with letters, digits and hyphens only: nothing else survives between
 * a claude.ai artifact and its address bar.
 *
 * Some addresses ask for something in passing: `#play-null` for cards, `#lesson-grand-null` for a section, `#read-grand` to
 * note that the lesson on its own page has been read to the end. See `plain`.
 */
import { LEVELS, type LevelId } from '../content/levels.ts'
import { WISHES, type Wish } from './play/state.ts'

export const PARTS = ['sayings', 'words', 'cards', 'numbers', 'sentences'] as const
export type Part = (typeof PARTS)[number]

export type Route =
  | { at: 'path' }
  | { at: 'train' }
  /** `read`: the reader comes from the foot of the lesson on a page of its own. */
  | { at: 'level'; level: LevelId; read?: true }
  /** `part`: anchor of a section. */
  | { at: 'lesson'; level: LevelId; part?: string }
  | { at: 'mixed' }
  | { at: 'puzzle'; id: string }
  | { at: 'game'; id: string }
  | { at: 'drill'; id: string }
  /** `from`: id of the puzzle whose position is played out. `wish`: the kind of cards to practice with. */
  | { at: 'play'; from?: string; wish?: Wish }
  | { at: 'phrases'; part: Part }
  | { at: 'options' }

export type Tab = 'path' | 'train' | 'play' | 'phrases'

const isLevel = (x: string): x is LevelId => LEVELS.some((l) => l.id === x)
const isWish = (x: string): x is Wish => (WISHES as readonly string[]).includes(x)

/** Reads a hash. Anything unknown leads to the path, never to an error. */
export function parseRoute(hash: string): Route {
  const name = hash.replace(/^#/, '').toLowerCase()
  if (!/^[a-z0-9-]*$/.test(name)) return { at: 'path' }
  const cut = name.indexOf('-')
  const head = cut < 0 ? name : name.slice(0, cut)
  const rest = cut < 0 ? '' : name.slice(cut + 1)
  switch (head) {
    case 'train': {
      return isLevel(rest) ? { at: 'level', level: rest } : { at: 'train' }
    }
    case 'read': {
      return isLevel(rest) ? { at: 'level', level: rest, read: true } : { at: 'train' }
    }
    case 'lesson': {
      const [id = '', ...part] = rest.split('-')
      if (!isLevel(id)) return { at: 'path' }
      return part.some(Boolean)
        ? { at: 'lesson', level: id, part: part.join('-') }
        : { at: 'lesson', level: id }
    }
    case 'mixed': {
      return { at: 'mixed' }
    }
    case 'puzzle':
    case 'game':
    case 'drill': {
      return rest ? { at: head, id: rest } : { at: 'train' }
    }
    case 'play': {
      return rest
        ? { at: 'play', ...(isWish(rest) ? { wish: rest } : { from: rest }) }
        : { at: 'play' }
    }
    case 'phrases': {
      return { at: 'phrases', part: PARTS.find((p) => p === rest) ?? 'sayings' }
    }
    case 'options': {
      return { at: 'options' }
    }
    default: {
      return { at: 'path' }
    }
  }
}

export function hashOf(r: Route): string {
  switch (r.at) {
    case 'level': {
      return `#${r.read ? 'read' : 'train'}-${r.level}`
    }
    case 'lesson': {
      return r.part ? `#lesson-${r.level}-${r.part}` : `#lesson-${r.level}`
    }
    case 'puzzle':
    case 'game':
    case 'drill': {
      return `#${r.at}-${r.id}`
    }
    case 'play': {
      return `#play${r.from ? `-${r.from}` : r.wish ? `-${r.wish}` : ''}`
    }
    case 'phrases': {
      return r.part === 'sayings' ? '#phrases' : `#phrases-${r.part}`
    }
    default: {
      return `#${r.at}`
    }
  }
}

/** The screen itself, without what its address asks for in passing. */
export function plain(r: Route): Route {
  switch (r.at) {
    case 'level':
    case 'lesson': {
      return { at: r.at, level: r.level }
    }
    case 'play': {
      return r.from ? r : { at: 'play' }
    }
    default: {
      return r
    }
  }
}

/** Which tab is lit. The options belong to none. */
export function tabOf(r: Route): Tab | null {
  switch (r.at) {
    case 'path':
    case 'play':
    case 'phrases': {
      return r.at
    }
    case 'options': {
      return null
    }
    default: {
      return 'train'
    }
  }
}

/** Screens that take the whole phone: one thing to do, a way back, no tabs. */
const INNER: ReadonlySet<Route['at']> = new Set([
  'lesson',
  'puzzle',
  'game',
  'drill',
  'mixed',
  'options',
])
export const isInner = (r: Route): boolean => INNER.has(r.at)
