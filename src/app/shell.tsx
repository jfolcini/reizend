/** The frame around every screen: tabs, scrolling, addresses, and a net under each screen. */
import { Component, type ComponentChildren, type JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { GAMES } from '../content/games/index.ts';
import type { LabelText } from '../content/labels.ts';
import type { Scenario } from '../content/scenario.ts';
import { SCENARIOS } from '../content/scenarios/index.ts';
import { Both, Label } from '../ui/both.tsx';
import { DRILLS } from './drills/index.tsx';
import type { Content } from './learn-next.ts';
import { Icon } from './shell-icons.tsx';
import { hashOf, isInner, parseRoute, plain, type Route, type Tab, tabOf } from './shell-route.ts';

/** Everything there is to learn, in course order. */
export const CONTENT: Content = { scenarios: SCENARIOS, games: GAMES, drills: DRILLS };
export const scenarioById = (id: string): Scenario | undefined => SCENARIOS.find((s) => s.id === id);

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() =>
    typeof location === 'undefined' ? { at: 'path' } : parseRoute(location.hash),
  );
  useEffect(() => {
    const on = (): void => setRoute(parseRoute(location.hash));
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return route;
}

export const go = (r: Route): void => {
  location.hash = hashOf(r);
};

/** What the address asked for in passing is done. The plain one takes its place, or a reload and the way back would ask again. */
export const settle = (r: Route): void => {
  location.replace(hashOf(plain(r)));
};

const TABS: readonly { id: Tab; label: LabelText }[] = [
  { id: 'path', label: 'Path' },
  { id: 'train', label: 'Train' },
  { id: 'play', label: 'Play' },
  { id: 'phrases', label: 'Phrases' },
];

/** Lists keep their place; puzzles, games and drills start at the top. */
const scrolls = new Map<string, number>();
/** Where each tab was left, so that a look into the phrasebook does not lose the place. */
const lastIn: Partial<Record<Tab, string>> = {};
/** The last screen that was not the options, for the way back from there, and the one before it. */
let last = '#path';
let earlier = '#path';
export const lastPlace = (): string => last;
export const placeBefore = (): string => earlier;

export function Shell({ route, children }: { route: Route; children: ComponentChildren }) {
  const main = useRef<HTMLElement>(null);
  const moved = useRef(false);
  // A lesson finds its own place.
  const reading = route.at === 'lesson';
  const key = hashOf(plain(route));
  const tab = tabOf(route);
  const inner = isInner(route);
  // The table of a puzzle is gone once it is left; the tab leads back to the real one.
  if (tab && !(route.at === 'play' && route.from)) lastIn[tab] = key;
  if (route.at !== 'options' && key !== last) {
    earlier = last;
    last = key;
  }

  useLayoutEffect(() => {
    const el = main.current;
    if (!el) return;
    if (!reading) el.scrollTop = inner ? 0 : (scrolls.get(key) ?? 0);
    // Keyboard and screen reader follow to the new screen; the first one is left alone.
    if (moved.current) el.focus({ preventScroll: true });
    moved.current = true;
  }, [key, inner, reading]);

  return (
    <div class={`app${inner ? ' inner' : ''}`} data-at={route.at}>
      <a class="app-brand" href="#path" lang="de">
        Reizend
      </a>
      <nav class="app-tabs" aria-label="Main">
        {TABS.map((t) => {
          const here = t.id === tab;
          return (
            <a
              key={t.id}
              href={here ? `#${t.id}` : (lastIn[t.id] ?? `#${t.id}`)}
              aria-current={here ? 'page' : undefined}
              onClick={() => {
                if (key === `#${t.id}`)
                  main.current?.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' });
              }}
            >
              <span class="app-mat">
                <Icon name={t.id} />
              </span>
              <Label en={t.label} />
            </a>
          );
        })}
      </nav>
      <a
        class="app-opts"
        href="#options"
        aria-label="Options"
        aria-current={route.at === 'options' ? 'page' : undefined}
      >
        <Icon name="options" />
      </a>
      <main
        class="app-main"
        ref={main}
        tabIndex={-1}
        onScroll={(e) => {
          if (!inner) scrolls.set(key, e.currentTarget.scrollTop);
        }}
      >
        {children}
      </main>
    </div>
  );
}

const calm = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Brings something into view on a phone. Side by side on a wide screen, everything is in view already. */
export function reveal(el: Element | null | undefined, block: 'start' | 'nearest' = 'start'): void {
  if (!el || matchMedia('(min-width: 860px)').matches) return;
  el.scrollIntoView({ block, behavior: calm() ? 'auto' : 'smooth' });
}

/** Options button for phones, where there is no top bar. */
export const OptionsLink = () => (
  <a class="opts-link" href="#options" aria-label="Options">
    <Icon name="options" />
  </a>
);

/** Head of a screen that was opened from a list: one way back, a name, and room for a counter. */
export function InnerHead({
  back,
  backLabel,
  title,
  titleDe,
  children,
}: {
  back: string;
  backLabel: string;
  title: ComponentChildren;
  titleDe: string;
  children?: ComponentChildren;
}) {
  return (
    <header class="ihead">
      <a class="ihead-back" href={back} aria-label={backLabel}>
        <Icon name="back" />
      </a>
      <h1>
        <Both en={title} de={titleDe} />
      </h1>
      {children && <div class="ihead-side num">{children}</div>}
    </header>
  );
}

interface NetProps {
  /** A new value gives the screen another chance. */
  name: string;
  children: ComponentChildren;
}
/** Catches an error inside one screen, so that the rest of the app stays usable. */
export class Net extends Component<NetProps, { error: Error | null; name: string }> {
  override state = { error: null as Error | null, name: this.props.name };
  static override getDerivedStateFromProps(
    p: NetProps,
    s: { error: Error | null; name: string },
  ): { error: Error | null; name: string } | null {
    return p.name === s.name ? null : { error: null, name: p.name };
  }
  override componentDidCatch(error: Error): void {
    console.error(error);
    this.setState({ error });
  }
  override render(): JSX.Element {
    if (!this.state.error) return <>{this.props.children}</>;
    return (
      <div class="a-note" role="alert">
        <h1>This screen fell off the table</h1>
        <p>
          Something in it is broken: <span class="a-err">{this.state.error.message}</span>
        </p>
        <p>Your progress is safe, and the other screens still work.</p>
        <p class="a-row">
          <button type="button" class="btn primary" onClick={() => this.setState({ error: null })}>
            <Label en="Try again" />
          </button>
          <a class="btn" href="#path">
            <Label en="Back to the path" />
          </a>
        </p>
      </div>
    );
  }
}

/** For addresses that lead nowhere, such as a puzzle that has been renamed. */
export const Missing = ({ what }: { what: string }) => (
  <div class="a-note">
    <h1>Not here</h1>
    <p>This {what} does not exist, or it has a new name.</p>
    <p class="a-row">
      <a class="btn primary" href="#train">
        <Both en="See everything there is to train" de="Alle Übungen ansehen" />
      </a>
    </p>
  </div>
);
