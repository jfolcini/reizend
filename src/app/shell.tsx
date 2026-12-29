/** The frame around every screen: tabs, scrolling, addresses, and a net under each screen. */
import { computed, onErrorCaptured, type ShallowRef, shallowRef, type VNodeChild, watch } from 'vue'

import { GAMES } from '../content/games/index.ts'
import type { LabelText } from '../content/labels.ts'
import type { Scenario } from '../content/scenario.ts'
import { SCENARIOS } from '../content/scenarios/index.ts'
import { Both, Label } from '../ui/both.tsx'
import { component, type Slotted, whenDrawn } from '../ui/component.ts'
import { isWide } from '../ui/wide.ts'
import { DRILLS } from './drills/index.tsx'
import type { Content } from './learn-next.ts'
import { Icon } from './shell-icons.tsx'
import { hashOf, isInner, parseRoute, plain, type Route, type Tab, tabOf } from './shell-route.ts'

/** Everything there is to learn, in course order. */
export const CONTENT: Content = { scenarios: SCENARIOS, games: GAMES, drills: DRILLS }
export const scenarioById = (id: string): Scenario | undefined => SCENARIOS.find((s) => s.id === id)

/** The screen that the address asks for. To be called while a component is set up. */
export function useRoute(): Readonly<ShallowRef<Route>> {
  const here = (): Route =>
    typeof location === 'undefined' ? { at: 'path' } : parseRoute(location.hash)
  const route = shallowRef(here())
  whenDrawn([], (clean) => {
    const on = (): void => {
      route.value = here()
    }
    addEventListener('hashchange', on)
    clean(() => removeEventListener('hashchange', on))
  })
  return route
}

export const go = (r: Route): void => {
  location.hash = hashOf(r)
}

/** What the address asked for in passing is done. The plain one takes its place, or a reload and the way back would ask again. */
export const settle = (r: Route): void => {
  location.replace(hashOf(plain(r)))
}

const TABS: readonly { id: Tab; label: LabelText }[] = [
  { id: 'path', label: 'Path' },
  { id: 'train', label: 'Train' },
  { id: 'play', label: 'Play' },
  { id: 'phrases', label: 'Phrases' },
]

/** Lists keep their place; puzzles, games and drills start at the top. */
const scrolls = new Map<string, number>()
/** Where each tab was left, so that a look into the phrasebook does not lose the place. */
const lastIn: Partial<Record<Tab, string>> = {}
/** The last screen that was not the options, for the way back from there, and the one before it. */
let last = '#path'
let earlier = '#path'
export const lastPlace = (): string => last
export const placeBefore = (): string => earlier

export const Shell = component(
  (props: { route: Route }, { slots }: Slotted) => {
    const main = shallowRef<HTMLElement | null>(null)
    let moved = false

    const place = computed(() => hashOf(plain(props.route)))
    whenDrawn([place], () => {
      const el = main.value
      if (!el) return
      const inner = isInner(props.route)
      // A lesson finds its own place.
      if (props.route.at !== 'lesson') el.scrollTop = inner ? 0 : (scrolls.get(place.value) ?? 0)
      // Keyboard and screen reader follow to the new screen; the first one is left alone.
      if (moved) el.focus({ preventScroll: true })
      moved = true
    })
    return () => {
      const { route } = props
      const key = place.value
      const tab = tabOf(route)
      const inner = isInner(route)
      // The table of a puzzle is gone once it is left; the tab leads back to the real one.
      if (tab && !(route.at === 'play' && route.from)) lastIn[tab] = key
      if (route.at !== 'options' && key !== last) {
        earlier = last
        last = key
      }

      return (
        <div class={`app${inner ? ' inner' : ''}`} data-at={route.at}>
          <a class="app-brand" href="#path" lang="de">
            Reizend
          </a>
          <nav class="app-tabs" aria-label="Main">
            {TABS.map((t) => {
              const here = t.id === tab
              return (
                <a
                  key={t.id}
                  href={here ? `#${t.id}` : (lastIn[t.id] ?? `#${t.id}`)}
                  aria-current={here ? 'page' : undefined}
                  onClick={() => {
                    if (key === `#${t.id}`)
                      main.value?.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' })
                  }}
                >
                  <span class="app-mat">
                    <Icon name={t.id} />
                  </span>
                  <Label en={t.label} />
                </a>
              )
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
            tabindex={-1}
            onScroll={(e) => {
              if (!inner) scrolls.set(key, (e.currentTarget as HTMLElement).scrollTop)
            }}
          >
            {slots.default?.()}
          </main>
        </div>
      )
    }
  },
  ['route'],
)

const calm = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Brings something into view on a phone. Side by side on a wide screen, everything is in view already. */
export function reveal(el: Element | null | undefined): void {
  if (!el || isWide()) return
  el.scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' })
}

/** Options button for phones, where there is no top bar. */
export const OptionsLink = () => (
  <a class="opts-link" href="#options" aria-label="Options">
    <Icon name="options" />
  </a>
)

/** Head of a screen that was opened from a list: one way back, a name, and room for a counter. */
export function InnerHead(
  {
    back,
    backLabel,
    title,
    titleDe,
  }: {
    back: string
    backLabel: string
    title: VNodeChild
    titleDe: string
  },
  { slots }: Slotted,
) {
  return (
    <header class="ihead">
      <a class="ihead-back" href={back} aria-label={backLabel}>
        <Icon name="back" />
      </a>
      <h1>
        <Both en={title} de={titleDe} />
      </h1>
      {slots.default?.() && <div class="ihead-side num">{slots.default?.()}</div>}
    </header>
  )
}

interface NetProps {
  /** A new value gives the screen another chance. */
  name: string
}

/** Something went wrong in a button, not in the screen itself: that stays as it is. */
export const inHandler = (where: string): boolean => /event handler|#runtime-[56]$/.test(where)

/** Catches an error inside one screen, so that the rest of the app stays usable. */
export const Net = component(
  (props: NetProps, { slots }: Slotted) => {
    const error = shallowRef<Error | null>(null)
    watch(
      () => props.name,
      () => {
        error.value = null
      },
    )
    onErrorCaptured((e, _who, where) => {
      if (inHandler(where)) return
      console.error(e)
      error.value = e
      return false
    })
    return () => {
      if (!error.value) return slots.default?.()
      return (
        <div class="a-note" role="alert">
          <h1>This screen fell off the table</h1>
          <p>
            Something in it is broken: <span class="a-err">{error.value.message}</span>
          </p>
          <p>Your progress is safe, and the other screens still work.</p>
          <p class="a-row">
            <button
              type="button"
              class="btn primary"
              onClick={() => {
                error.value = null
              }}
            >
              <Label en="Try again" />
            </button>
            <a class="btn" href="#path">
              <Label en="Back to the path" />
            </a>
          </p>
        </div>
      )
    }
  },
  ['name'],
)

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
)
