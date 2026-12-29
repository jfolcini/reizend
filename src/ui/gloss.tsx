/**
 * German words in English text. Inside a <Scope> every word of the dictionary (content/words.ts) has its German beside it where
 * it comes up first: "trick Stich". A scope is what is read in one go, such as a section of a lesson or a puzzle; outside of
 * all scopes nothing is added. In a <LongText> the scopes do not repeat each other.
 *
 * Which text carries the German is settled while the page is drawn, from top to bottom (gloss-claims.ts), and so it is the same
 * on the server and in the browser. When a part of a page is drawn later, Vue does not always go from top to bottom. Then
 * the newcomers of a scope are asked once more, in the order in which they stand on the page (`settle`).
 */
import {
  Comment,
  type DefineSetupFnComponent,
  Fragment,
  getCurrentInstance,
  h,
  type HTMLAttributes,
  isVNode,
  onBeforeUnmount,
  onMounted,
  onUpdated,
  shallowRef,
  type ShallowRef,
  Text,
  type VNode,
  type VNodeArrayChildren,
  type VNodeChild,
  watch,
} from 'vue'

import { wordsIn } from '../content/find-words.ts'
import type { Word } from '../content/words.ts'
import { component, type Slotted } from './component.ts'
import {
  aside,
  type Books,
  type Claims,
  claim,
  claimWords,
  giveBack,
  leave,
  tidy,
  type Piece,
  writtenInStars,
} from './gloss-claims.ts'
import { shared } from './shared.ts'

/** Does the reader want to see them? */
export const GermanWords = shared(true)
/** What has been said around here; nothing is added where there is none. */
const ScopeClaims = shared<Claims | null>(null)
/** The books of a long text, for the scopes in it that nothing else is around. */
const TextBooks = shared<Books | null>(null)

/** Somebody who can say words. */
interface Speaker {
  /** The scope it speaks in. */
  home: () => Claims | null
  /** Asks for the words again. */
  again: () => void
  /** Where it stands on the page. */
  node: () => Node | null
}

/** All whose words depend on each other: one scope, or all scopes of a long text. */
const circleOf = (claims: Claims): object => claims.books?.page ?? claims
/** Who has come to a circle, or says something else there, since its words were last given out. */
const newcomers = new WeakMap<object, Set<Speaker>>()
/** Circles where somebody has given words back since then, perhaps after a newcomer had asked for them in vain. */
const freed = new WeakSet<object>()

const isBefore = (a: Speaker, b: Speaker): boolean => {
  const [x, y] = [a.node(), b.node()]
  return !x || !y || (x.compareDocumentPosition(y) & Node.DOCUMENT_POSITION_PRECEDING) === 0
}

/**
 * Gives out the words of the newcomers once more, from the top of the page to the bottom. There is no need to if they were drawn in
 * that order and nobody has left.
 */
function settle(circle: object): void {
  const all = [...(newcomers.get(circle) ?? [])]
  newcomers.delete(circle)
  const inOrder = all.every((who, i) => i === 0 || isBefore(all[i - 1]!, who))
  if (!freed.delete(circle) && inOrder) return
  for (const who of all) {
    const home = who.home()
    if (!home) continue
    giveBack(home, who)
    tidy(home)
  }
  for (const who of all.toSorted((a, b) => (isBefore(a, b) ? -1 : 1))) who.again()
}

/**
 * For a component that says words. `speak` is what it does while it is drawn, with the claims of the scope around it, and `again`
 * when the words of the scope are given out once more.
 * Whoever goes away gives everything back.
 */
function useSpeaker<T>(
  speak: (claims: Claims, me: object, again: boolean) => T,
  same: (a: T, b: T) => boolean,
) {
  const instance = getCurrentInstance()!
  const turn = shallowRef(0)
  let home: Claims | null = null
  /** In a box, because some have nothing to tell. */
  let said: { now: T } | null = null
  const me: Speaker = {
    home: () => home,
    again: () => {
      if (!home) return
      const now = speak(home, me, true)
      if (!said || !same(said.now, now)) turn.value += 1
      said = { now }
    },
    node: () => instance.subTree.el as Node | null,
  }
  const goTo = (claims: Claims | null): void => {
    if (claims === home) return
    if (home) {
      giveBack(home, me)
      freed.add(circleOf(home))
      newcomers.get(circleOf(home))?.delete(me)
    }
    home = claims
    said = null
  }
  const look = (): void => {
    if (home) settle(circleOf(home))
  }
  onMounted(look)
  onUpdated(look)
  onBeforeUnmount(() => goTo(null))
  /** What it says in this scope, or null outside of all scopes. */
  return (): T | null => {
    // Drawn again when settle() has come to another result.
    if (turn.value < 0) return null
    const claims = ScopeClaims.use()
    goTo(claims)
    if (!claims) return null
    const now = speak(claims, me, false)
    if (!said || !same(said.now, now)) {
      const circle = circleOf(claims)
      newcomers.set(circle, (newcomers.get(circle) ?? new Set()).add(me))
      if (said) freed.add(circle)
      said = { now }
    }
    return now
  }
}

interface GlossProps {
  /** A piece of English text. */
  text: string
  /** The whole string it was taken from, and where in there it begins. */
  within?: string | undefined
  at?: number | undefined
}

const samePieces = (a: readonly Piece[], b: readonly Piece[]): boolean =>
  a.length === b.length && a.every((x, i) => x.text === b[i]!.text && x.german === b[i]!.german)

export const Gloss = component(
  (props: GlossProps) => {
    const pieces = useSpeaker(
      (claims, me) => claimWords(claims, me, props.text, props.within, props.at),
      samePieces,
    )
    return () => {
      const all = pieces()
      if (!all?.some((piece) => piece.german)) return props.text
      return all.flatMap((piece, i) => [
        piece.text,
        piece.german && (
          <span key={i} class="gl" lang="de">
            {/* a hard space: the two stay together at the end of a line, and go together where there is no room */}
            {`\u00A0${piece.german}`}
          </span>
        ),
      ])
    }
  },
  ['text', 'within', 'at'],
)

/**
 * For labels that bring their own German: what they show needs no second word in the texts after them. What comes back is to
 * be called while drawing.
 */
export const useShown = (german: () => string): (() => void) =>
  useSpeaker(
    (claims, me) => claim(claims, me, wordsIn(german())),
    () => true,
  )

/** Elements that a line of text runs through. */
const INLINE = new Set<unknown>(['b', 'i', 'strong', 'em', 'span', 'small', 'a', 's', Fragment])
/** Headings and whatever can be tapped are names, and pictures and German need no German. */
const LEFT_ALONE = new Set([
  'h1',
  'h2',
  'h3',
  'h4',
  'a',
  'button',
  'summary',
  'svg',
  'q',
  'input',
  'select',
])

/** What stands in an element, or between the tags of a component. */
const childrenOf = (node: VNode): VNodeChild =>
  typeof node.children === 'string' || Array.isArray(node.children) ? node.children : null
const langOf = (node: VNodeChild): unknown => (isVNode(node) ? node.props?.['lang'] : undefined)
/** `Array.isArray` alone takes it for a list of anything. */
const isList = (node: VNodeChild): node is VNodeArrayChildren => Array.isArray(node)
/** Text is a string, or a string that Vue has already wrapped up. */
const textIn = (node: VNodeChild): string | null =>
  typeof node === 'string'
    ? node
    : isVNode(node) && node.type === Text
      ? (node.children as string)
      : null

/** A row of a table with a German cell is a translation already. */
const translates = (tag: string, cells: VNodeChild): boolean =>
  tag === 'tr' && isList(cells) && cells.some((cell) => langOf(cell) === 'de')

/** A line as its reader sees it, across bold type and links. What is no English text, such as a card, leaves a mark. */
function lineOf(node: VNodeChild): string {
  if (typeof node === 'number') return String(node)
  if (isList(node)) return node.map(lineOf).join('')
  const text = textIn(node)
  if (text !== null) return text
  if (!isVNode(node) || node.type === Comment) return ''
  return INLINE.has(node.type) && langOf(node) === undefined ? lineOf(childrenOf(node)) : '¤'
}

/**
 * Puts a <Gloss> around every text in a piece of markup. It stops at components: each of them looks after its own texts.
 * `line` is the line that this piece is a part of, from `at` on.
 */
function withGlosses(node: VNodeChild, wanted = true, line = lineOf(node), at = 0): VNodeChild {
  const text = textIn(node)
  if (text !== null)
    return wanted && text.trim() ? <Gloss text={text} within={line} at={at} /> : text
  if (isList(node)) {
    let next = at
    return node.map((x) => {
      const here = next
      next += lineOf(x).length
      return withGlosses(x, wanted, line, here)
    })
  }
  if (!isVNode(node)) return node
  const { type } = node
  if (typeof type !== 'string' && type !== Fragment) return node
  const children = childrenOf(node)
  if (children === null) return node
  if (type === 'details' && wanted)
    return h(type, node.props, [<Folded key="fold">{children}</Folded>])
  const foreign =
    langOf(node) !== undefined ||
    (typeof type === 'string' && (LEFT_ALONE.has(type) || translates(type, children)))
  const inside = wanted && !foreign
  const glosses = INLINE.has(type)
    ? withGlosses(children, inside, line, at)
    : withGlosses(children, inside)
  return h(type as string, node.props, isList(glosses) ? glosses : [glosses])
}

/** What is folded away. Nobody has to open it to find the German for a word outside. */
const Folded = component((_props: object, { slots }: Slotted) => {
  const inside = shallowRef<Claims | null>(null)
  ScopeClaims.share(() => inside.value)
  let outside: Claims | null = null
  let above: ReadonlySet<Word> = new Set()
  // It stands in line like a text, so that it hears what has been said above it, and nothing that is said below.
  const listen = useSpeaker((claims, _me, again) => {
    const isNew = !inside.value || claims !== outside
    if (isNew || again) {
      const heard = new Set(claims.texts.keys())
      const asBefore = heard.size === above.size && [...heard].every((word) => above.has(word))
      if (isNew || !asBefore) inside.value = aside(claims)
      outside = claims
      above = heard
    }
    return inside.value
  }, Object.is)
  // What the author has written is nobody's to give away, and these books are closed with the fold.
  const author = {}
  return () => {
    const claims = listen()
    if (!claims) inside.value = null
    const children = slots.default?.()
    if (claims) claim(claims, author, writtenIn(children))
    return withGlosses(children)
  }
})

const textOf = (node: VNodeChild): string =>
  isList(node) ? node.map(textOf).join('') : (textIn(node) ?? '')

/** The plain text between the tags of a component. */
export const textBetween = (slots: Slotted['slots']): string => textOf(slots.default?.())

/** The words whose German the author has written into a piece of markup, however deep, but not where it is folded away. */
function writtenIn(node: VNodeChild, found = new Set<Word>()): Set<Word> {
  const add = (words: Iterable<Word>): void => {
    for (const word of words) found.add(word)
  }
  const text = textIn(node)
  if (text !== null) add(writtenInStars(text))
  else if (isList(node)) for (const x of node) writtenIn(x, found)
  else if (isVNode(node) && node.type !== 'details' && node.type !== Comment) {
    const children = childrenOf(node)
    if (langOf(node) === 'de') add(wordsIn(textOf(children)))
    const within: unknown = node.props?.['within']
    if (typeof within === 'string') add(writtenInStars(within))
    writtenIn(children, found)
  }
  return found
}

interface ScopeProps {
  as?: string
  /** A new value turns the page: everything is said once more. */
  page?: unknown
  /** Holds the element once it is on the page. */
  element?: ShallowRef<HTMLElement | null>
}

/**
 * Something that is made once for each key, and stays the same object until the key changes. `computed` does not promise that: on
 * the server it may make a new one each time, and then nobody would find what somebody else has written into it.
 */
function kept<K, T>(key: () => K, make: (key: K) => T): () => T {
  let last: { key: K; made: T } | null = null
  return () => {
    const now = key()
    if (!last || !Object.is(last.key, now)) last = { key: now, made: make(now) }
    return last.made
  }
}

/** The books for a scope: those of the scope around it. The outermost ones in a long text are its sections. */
function useBooks(): () => Books | undefined {
  const around = ScopeClaims.follow()
  const text = TextBooks.follow()
  const section = kept(
    () => text.value,
    (books) => (books ? { ...books, section: new Map() } : undefined),
  )
  return () => (around.value ? around.value.books : section())
}

/** The claims on the page that lies open. The next one starts with none, and the way back finds the old ones. */
function usePage(page: () => unknown): () => Claims {
  const pages = kept(useBooks(), (books) => ({ books, claims: new Map<unknown, Claims>() }))
  const leaveAll = ({ claims }: { claims: Map<unknown, Claims> }): void => {
    for (const x of claims.values()) leave(x)
  }
  watch(pages, (_now, before) => leaveAll(before), { flush: 'post' })
  onBeforeUnmount(() => leaveAll(pages()))
  return () => {
    const { books, claims } = pages()
    const open = page()
    const now = claims.get(open) ?? { texts: new Map(), books }
    claims.set(open, now)
    return now
  }
}

/** An element whose text is read in one go. Whatever else it is given, such as a class, goes to the element. */
export const Scope = component(
  (props: ScopeProps, { slots }: Slotted) => {
    const wanted = GermanWords.follow()
    const claims = usePage(() => props.page)
    ScopeClaims.share(() => (wanted.value ? claims() : null))
    // What the author has written is nobody's to give away.
    const author = {}
    return () => {
      const children = slots.default?.()
      if (wanted.value) claim(claims(), author, writtenIn(children))
      const glosses = withGlosses(children)
      return h(
        props.as ?? 'div',
        { ...(props.element && { ref: props.element }), 'data-scope': '' },
        isList(glosses) ? glosses : [glosses],
      )
    }
  },
  ['as', 'page', 'element'],
) as DefineSetupFnComponent<ScopeProps & Omit<HTMLAttributes, 'page'>>

/**
 * A text of many sections that is read from top to bottom. A word that its reader `knows` already has its German once in all of
 * it, a new one once in every section.
 */
export const LongText = component(
  (props: { knows: Books['knows'] }, { slots }: Slotted) => {
    // Asked here as well: when the words are switched on again, the text starts with empty books.
    const wanted = GermanWords.follow()
    const books = kept(
      () => (wanted.value ? props.knows : null),
      (knows) => knows && { knows, page: new Map() },
    )
    TextBooks.share(books)
    return () => withGlosses(slots.default?.(), false)
  },
  ['knows'],
)

/** Texts of a component, or children that come from outside, in the scope around them. */
export const Glossed = component((_props: object, { slots }: Slotted) => {
  let written: ReadonlySet<Word> = new Set()
  const say = useSpeaker(
    (claims, me) => claim(claims, me, written),
    () => true,
  )
  return () => {
    const children = slots.default?.()
    written = writtenIn(children)
    say()
    return withGlosses(children)
  }
})

/** The same for the end of a component: `return glossed(<div>…</div>)`. Its strings from data go through rich(). */
export const glossed = (markup: VNodeChild): VNode => <Glossed>{markup}</Glossed>

/** Text that is better off without: a word in another sense, or a list that brings its own German. */
export const Plain = component((_props: object, { slots }: Slotted) => {
  ScopeClaims.share(() => null)
  return () => <span data-plain="">{slots.default?.()}</span>
})
