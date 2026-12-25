/**
 * German words in English text. Inside a <Scope> every word of the dictionary (content/words.ts) has its German beside it where
 * it comes up first: "trick Stich". A scope is what is read in one go, such as a section of a lesson or a puzzle; outside of
 * all scopes nothing is added. In a <LongText> the scopes do not repeat each other.
 *
 * Which text carries the German is settled while the page is drawn, from top to bottom (gloss-claims.ts), and so it is the same
 * on the server and in the browser.
 */
import {
  type ComponentChildren,
  cloneElement,
  createContext,
  createElement,
  Fragment,
  type HTMLAttributes,
  isValidElement,
  type JSX,
} from 'preact';
import { useContext, useLayoutEffect, useMemo, useState } from 'preact/hooks';
import { wordsIn } from '../content/find-words.ts';
import type { Word } from '../content/words.ts';
import {
  aside,
  type Books,
  type Claims,
  claim,
  claimWords,
  giveBack,
  leave,
  writtenInStars,
} from './gloss-claims.ts';

/** Does the reader want to see them? */
export const GermanWords = createContext(true);
/** What has been said around here; nothing is added where there is none. */
const ScopeClaims = createContext<Claims | null>(null);
/** The books of a long text, for the scopes in it that nothing else is around. */
const TextBooks = createContext<Books | null>(null);

interface GlossProps {
  /** A piece of English text. */
  children: string;
  /** The whole string it was taken from, and where in there it begins. */
  within?: string;
  at?: number;
}

/** Somebody who can say words. Whoever goes away gives everything back. */
function useOwner(claims: Claims | null): object {
  const [me] = useState(() => ({}));
  useLayoutEffect(() => () => claims && giveBack(claims, me), [claims, me]);
  return me;
}

/** What has been claimed in this scope so far, and who I am in there. */
function useClaims(): [Claims | null, object] {
  const claims = useContext(ScopeClaims);
  return [claims, useOwner(claims)];
}

export function Gloss({ children: text, within, at }: GlossProps) {
  const [claims, me] = useClaims();
  if (!claims) return <>{text}</>;
  return (
    <>
      {claimWords(claims, me, text, within, at).map((piece, i) => (
        <Fragment key={i}>
          {piece.text}
          {piece.german && (
            <span class="gl" lang="de">
              {/* a hard space: the two stay together at the end of a line, and go together where there is no room */}
              {`\u00a0${piece.german}`}
            </span>
          )}
        </Fragment>
      ))}
    </>
  );
}

/** For labels that bring their own German: what they show needs no second word in the texts after them. */
export function useShown(german: string): void {
  const [claims, me] = useClaims();
  if (claims) claim(claims, me, wordsIn(german));
}

/** Elements that a line of text runs through. */
const INLINE = new Set<unknown>(['b', 'i', 'strong', 'em', 'span', 'small', 'a', 's', Fragment]);
/** Headings and whatever can be tapped are names, and pictures and German need no German. */
const LEFT_ALONE = new Set(['h1', 'h2', 'h3', 'h4', 'a', 'button', 'summary', 'svg', 'q', 'input', 'select']);

type Props = Record<string, unknown> & { children?: ComponentChildren };
const propsOf = (node: ComponentChildren): Props => (isValidElement(node) ? node.props : {});
/** `Array.isArray` alone takes it for a list of anything. */
const isList = (node: ComponentChildren): node is ComponentChildren[] => Array.isArray(node);

/** A row of a table with a German cell is a translation already. */
const translates = (tag: string, cells: ComponentChildren): boolean =>
  tag === 'tr' && isList(cells) && cells.some((cell) => propsOf(cell)['lang'] === 'de');

/** A line as its reader sees it, across bold type and links. What is no English text, such as a card, leaves a mark. */
function lineOf(node: ComponentChildren): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (isList(node)) return node.map(lineOf).join('');
  if (!isValidElement(node)) return '';
  const { children, lang } = propsOf(node);
  return INLINE.has(node.type) && lang === undefined ? lineOf(children) : '¤';
}

/**
 * Puts a <Gloss> around every text in a piece of markup. It stops at components: each of them looks after its own texts.
 * `line` is the line that this piece is a part of, from `at` on.
 *
 * What it walks through is cloned, components as well. Preact skips markup it has seen before and draws the components in it
 * later than the texts below: when the words are switched on again, a label would find its German taken by the sentence after it.
 */
function withGlosses(node: ComponentChildren, wanted = true, line = lineOf(node), at = 0): ComponentChildren {
  if (typeof node === 'string')
    return wanted && node.trim() ? (
      <Gloss within={line} at={at}>
        {node}
      </Gloss>
    ) : (
      node
    );
  if (isList(node)) {
    let next = at;
    return node.map((x) => {
      const here = next;
      next += lineOf(x).length;
      return withGlosses(x, wanted, line, here);
    });
  }
  if (!isValidElement(node)) return node;
  const { type } = node;
  if (typeof type !== 'string' && type !== Fragment) return cloneElement(node);
  const { children, lang } = propsOf(node);
  if (children === undefined) return node;
  if (type === 'details' && wanted) return cloneElement(node, undefined, <Folded>{children}</Folded>);
  const foreign =
    lang !== undefined || (typeof type === 'string' && (LEFT_ALONE.has(type) || translates(type, children)));
  const inside = wanted && !foreign;
  return cloneElement(
    node,
    undefined,
    INLINE.has(type) ? withGlosses(children, inside, line, at) : withGlosses(children, inside),
  );
}

/** What is folded away. Nobody has to open it to find the German for a word outside. */
function Folded({ children }: { children: ComponentChildren }) {
  const around = useContext(ScopeClaims);
  const claims = useMemo(() => around && aside(around), [around]);
  const author = useOwner(claims);
  if (claims) claim(claims, author, writtenIn(children));
  return <ScopeClaims.Provider value={claims}>{withGlosses(children)}</ScopeClaims.Provider>;
}

const textOf = (node: ComponentChildren): string =>
  isList(node) ? node.map(textOf).join('') : typeof node === 'string' ? node : '';

/** The words whose German the author has written into a piece of markup, however deep, but not where it is folded away. */
function writtenIn(node: ComponentChildren, found = new Set<Word>()): Set<Word> {
  const add = (words: Iterable<Word>): void => {
    for (const word of words) found.add(word);
  };
  if (typeof node === 'string') add(writtenInStars(node));
  else if (isList(node)) for (const x of node) writtenIn(x, found);
  else if (isValidElement(node) && node.type !== 'details') {
    const { children, lang, within } = propsOf(node);
    if (lang === 'de') add(wordsIn(textOf(children)));
    if (typeof within === 'string') add(writtenInStars(within));
    writtenIn(children, found);
  }
  return found;
}

type ScopeProps = Omit<HTMLAttributes<HTMLElement>, 'as'> & {
  as?: keyof JSX.IntrinsicElements;
  /** A new value turns the page: everything is said once more. */
  page?: unknown;
  children: ComponentChildren;
};

/** The books for a scope: those of the scope around it. The outermost ones in a long text are its sections. */
function useBooks(): Books | undefined {
  const around = useContext(ScopeClaims);
  const text = useContext(TextBooks);
  return useMemo(
    () => (around ? around.books : text ? { ...text, section: new Map() } : undefined),
    [around, text],
  );
}

/** The claims on the page that lies open. The next one starts with none, and the way back finds the old ones. */
function usePage(page: unknown, books: Books | undefined): Claims {
  const scope = useMemo(() => ({ books, pages: new Map<unknown, Claims>() }), [books]);
  const claims = scope.pages.get(page) ?? { texts: new Map(), books: scope.books };
  scope.pages.set(page, claims);
  useLayoutEffect(
    () => () => {
      for (const x of scope.pages.values()) leave(x);
    },
    [scope],
  );
  return claims;
}

/** An element whose text is read in one go. */
export function Scope({ as = 'div', page, children, ...rest }: ScopeProps) {
  const wanted = useContext(GermanWords);
  const claims = usePage(page, useBooks());
  // What the author has written is nobody's to give away.
  const author = useOwner(claims);
  if (wanted) claim(claims, author, writtenIn(children));
  return createElement(
    as,
    { ...rest, 'data-scope': '' } as HTMLAttributes<HTMLElement>,
    <ScopeClaims.Provider value={wanted ? claims : null}>{withGlosses(children)}</ScopeClaims.Provider>,
  );
}

/**
 * A text of many sections that is read from top to bottom. A word that its reader `knows` already has its German once in all of
 * it, a new one once in every section.
 */
export function LongText({ knows, children }: { knows: Books['knows']; children: ComponentChildren }) {
  // Asked here as well: when the words are switched on again, everything is drawn once more in the order it is read.
  const wanted = useContext(GermanWords);
  const books = useMemo(() => (wanted ? { knows, page: new Map() } : null), [knows, wanted]);
  return <TextBooks.Provider value={books}>{withGlosses(children, false)}</TextBooks.Provider>;
}

/** Texts of a component, or children that come from outside, in the scope around them. */
export function Glossed({ children }: { children: ComponentChildren }) {
  const [claims, me] = useClaims();
  if (claims) claim(claims, me, writtenIn(children));
  return <>{withGlosses(children)}</>;
}

/** The same for the end of a component: `return glossed(<div>…</div>)`. Its strings from data go through rich(). */
export const glossed = (markup: ComponentChildren): JSX.Element => <Glossed>{markup}</Glossed>;

/** Text that is better off without: a word in another sense, or a list that brings its own German. */
export const Plain = ({ children }: { children: ComponentChildren }) => (
  <span data-plain="">
    <ScopeClaims.Provider value={null}>{children}</ScopeClaims.Provider>
  </span>
);
