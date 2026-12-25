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
import { useContext, useLayoutEffect, useMemo, useState } from 'preact/hooks';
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

export function Gloss({ children: text, within, at }: GlossProps) {
  const claims = useContext(ScopeClaims);
  const [me] = useState(() => ({}));
  useLayoutEffect(() => () => claims && giveBack(claims, me), [claims, me]);
  if (!claims) return <>{text}</>;
  return (
    <>
      {claimWords(claims, me, text, within, at).map((piece, i) => (
        <Fragment key={i}>
          {piece.text}
          {piece.german && (
            <>
              {/* a hard space: the two stay together at the end of a line */}
              {'\u00a0'}
              <span class="gl" lang="de">
                {piece.german}
              </span>
            </>
          )}
        </Fragment>
      ))}
    </>
  );
}

/** For labels that bring their own German: what they show needs no second word in the texts after them. */
export function useShown(german: string): void {
  const claims = useContext(ScopeClaims);
  const [me] = useState(() => ({}));
  useLayoutEffect(() => () => claims && giveBack(claims, me), [claims, me]);
  if (claims) claim(claims, me, wordsIn(german));
}

/** Headings and whatever can be tapped are names, and pictures and German need no German. */
const LEFT_ALONE = new Set(['h1', 'h2', 'h3', 'h4', 'a', 'button', 'summary', 'svg', 'q', 'input', 'select']);

type Props = Record<string, unknown> & { children?: ComponentChildren };

/**
 * Puts a <Gloss> around every text in a piece of markup. It stops at components: each of them looks after the texts it shows,
 * by returning glossed(markup) and by sending its strings through rich().
 */
export function glossed(node: ComponentChildren): ComponentChildren {
  if (typeof node === 'string') return node.trim() ? <Gloss>{node}</Gloss> : node;
  if (Array.isArray(node)) return node.map(glossed);
  if (!isValidElement(node)) return node;
  if (typeof node.type === 'string' ? LEFT_ALONE.has(node.type) : node.type !== Fragment) return node;
  const { children, lang } = node.props as Props;
  return lang === undefined && children !== undefined
    ? cloneElement(node, undefined, glossed(children))
    : node;
}

const textOf = (node: ComponentChildren): string =>
  Array.isArray(node) ? node.map(textOf).join('') : typeof node === 'string' ? node : '';

/** The words whose German the author has written into a piece of markup, however deep. */
function writtenIn(node: ComponentChildren, found = new Set<Word>()): Set<Word> {
  const add = (words: Iterable<Word>): void => {
    for (const word of words) found.add(word);
  };
  if (typeof node === 'string') add(writtenInStars(node));
  else if (Array.isArray(node)) for (const x of node) writtenIn(x, found);
  else if (isValidElement(node)) {
    const { children, lang, within } = node.props as Props;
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

/** An element whose text is read in one go. */
export function Scope({ as = 'div', page, children, ...rest }: ScopeProps) {
  const wanted = useContext(GermanWords);
  const claims = useMemo<Claims>(() => new Map(), [page, wanted]);
  if (wanted) claim(claims, AUTHOR, writtenIn(children));
  return createElement(
    as,
    { ...rest, 'data-scope': '' } as HTMLAttributes<HTMLElement>,
    <ScopeClaims.Provider value={wanted ? claims : null}>{glossed(children)}</ScopeClaims.Provider>,
  );
}

/** The same as an element, for children that come from outside. */
export const Glossed = ({ children }: { children: ComponentChildren }) => <>{glossed(children)}</>;

/** Text that is better off without: a word in another sense, or a list that brings its own German. */
export const Plain = ({ children }: { children: ComponentChildren }) => (
  <span data-plain="">
    <ScopeClaims.Provider value={null}>{children}</ScopeClaims.Provider>
  </span>
);
