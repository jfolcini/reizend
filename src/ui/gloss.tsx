/**
 * German words in English text. Inside a <Scope> every word of the dictionary (content/words.ts) has its German beside it where
 * it comes up first: "trick Stich". A scope is what is read in one go, such as a section of a lesson or a puzzle; outside of
 * all scopes nothing is added.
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
import { useContext, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { wordsIn } from '../content/find-words.ts';
import type { Word } from '../content/words.ts';
import { type Claims, claim, claimWords, giveBack, writtenInStars } from './gloss-claims.ts';

/** Does the reader want to see them? */
export const GermanWords = createContext(true);
const ScopeClaims = createContext<Claims | null>(null);

interface GlossProps {
  /** A piece of English text. */
  children: string;
  /** The whole string it was taken from, and where in there it begins. */
  within?: string;
  at?: number;
}

/** What has been claimed in this scope so far, and who I am in there. Whoever goes away gives everything back. */
function useClaims(): [Claims | null, object] {
  const claims = useContext(ScopeClaims);
  const [me] = useState(() => ({}));
  useLayoutEffect(() => () => claims && giveBack(claims, me), [claims, me]);
  return [claims, me];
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

/** Headings and whatever can be tapped are names, and pictures and German need no German. */
const LEFT_ALONE = new Set(['h1', 'h2', 'h3', 'h4', 'a', 'button', 'summary', 'svg', 'q', 'input', 'select']);

type Props = Record<string, unknown> & { children?: ComponentChildren };
const propsOf = (node: ComponentChildren): Props => (isValidElement(node) ? node.props : {});
/** `Array.isArray` alone takes it for a list of anything. */
const isList = (node: ComponentChildren): node is ComponentChildren[] => Array.isArray(node);

/** A row of a table with a German cell is a translation already. */
const translates = (tag: string, cells: ComponentChildren): boolean =>
  tag === 'tr' && isList(cells) && cells.some((cell) => propsOf(cell)['lang'] === 'de');

/**
 * Puts a <Gloss> around every text in a piece of markup. It stops at components: each of them looks after its own texts.
 *
 * What it walks through is cloned, components as well. Preact skips markup it has seen before and draws the components in it
 * later than the texts below: when the words are switched on again, a label would find its German taken by the sentence after it.
 */
function withGlosses(node: ComponentChildren, wanted = true): ComponentChildren {
  if (typeof node === 'string') return wanted && node.trim() ? <Gloss>{node}</Gloss> : node;
  if (isList(node)) return node.map((x) => withGlosses(x, wanted));
  if (!isValidElement(node)) return node;
  const { type } = node;
  if (typeof type !== 'string' && type !== Fragment) return cloneElement(node);
  const { children, lang } = propsOf(node);
  if (children === undefined) return node;
  const foreign =
    lang !== undefined || (typeof type === 'string' && (LEFT_ALONE.has(type) || translates(type, children)));
  return cloneElement(node, undefined, withGlosses(children, wanted && !foreign));
}

const textOf = (node: ComponentChildren): string =>
  isList(node) ? node.map(textOf).join('') : typeof node === 'string' ? node : '';

/** The words whose German the author has written into a piece of markup, however deep. */
function writtenIn(node: ComponentChildren, found = new Set<Word>()): Set<Word> {
  const add = (words: Iterable<Word>): void => {
    for (const word of words) found.add(word);
  };
  if (typeof node === 'string') add(writtenInStars(node));
  else if (isList(node)) for (const x of node) writtenIn(x, found);
  else if (isValidElement(node)) {
    const { children, lang, within } = propsOf(node);
    if (lang === 'de') add(wordsIn(textOf(children)));
    if (typeof within === 'string') add(writtenInStars(within));
    writtenIn(children, found);
  }
  return found;
}

/** Holds the words that the author has written: they are nobody's to give away. */
const AUTHOR = {};

type ScopeProps = Omit<HTMLAttributes<HTMLElement>, 'as'> & {
  as?: keyof JSX.IntrinsicElements;
  /** A new value turns the page: everything is said once more. */
  page?: unknown;
  children: ComponentChildren;
};

/** The claims on the page that lies open. The next one starts with none. */
function usePage(page: unknown): Claims {
  const open = useRef<{ page: unknown; claims: Claims } | null>(null);
  if (open.current === null || open.current.page !== page) open.current = { page, claims: new Map() };
  return open.current.claims;
}

/** An element whose text is read in one go. */
export function Scope({ as = 'div', page, children, ...rest }: ScopeProps) {
  const wanted = useContext(GermanWords);
  const claims = usePage(page);
  if (wanted) claim(claims, AUTHOR, writtenIn(children));
  return createElement(
    as,
    { ...rest, 'data-scope': '' } as HTMLAttributes<HTMLElement>,
    <ScopeClaims.Provider value={wanted ? claims : null}>{withGlosses(children)}</ScopeClaims.Provider>,
  );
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
