/**
 * How components are written here: a function that sets up what the component remembers and returns the function that draws it.
 * Whoever remembers nothing and hands on no handlers is just the function that draws.
 */
import {
  defineComponent,
  type DefineSetupFnComponent,
  type FunctionalComponent,
  onMounted,
  type VNode,
  type VNodeChild,
  watch,
  type WatchSource,
} from 'vue'

/** A lesson or a screen: it draws itself without being told anything. */
export type Screen = FunctionalComponent | DefineSetupFnComponent<object>

/** What stands between the tags of a component. */
export interface Slotted {
  slots: { default?: () => VNode[] }
}

/** Every name has to be on the list. The compiler then asks for one more argument that says which ones are missing. */
type Names<P, K> = [Exclude<keyof P, K>] extends [never]
  ? [keyof P] extends [never]
    ? []
    : [names: readonly K[]]
  : [names: readonly K[], missing: Exclude<keyof P, K>]

/**
 * Vue has to know the names of the props at run time. What is not on the list would end up as an attribute of the outermost
 * element, so here the list is checked against the type.
 */
export const component = <P extends object, const K extends keyof P = never>(
  setup: (props: Readonly<P>, context: Slotted) => () => VNodeChild,
  ...[names]: Names<P, K>
) =>
  defineComponent(
    (props: P, { slots }) => {
      const draw = setup(props, { slots })
      return () => {
        const drawn = draw()
        // In the markup from the server, a mere text would melt into the one before it, and Vue could not find it again. A list
        // has marks around it.
        return typeof drawn === 'string' ? [drawn] : drawn
      }
    },
    {
      props: [...(names ?? [])] as (keyof P)[],
    },
  ) as DefineSetupFnComponent<P>

/**
 * Runs once the component is on the page, and again when something it watches has changed and been drawn. Never while a page is
 * rendered ahead of time. `clean` takes what has to be undone before the next time and when the component goes away.
 */
export function whenDrawn(
  watched: readonly WatchSource[],
  run: (clean: (undo: () => void) => void) => void,
): void {
  onMounted(() => {
    watch([...watched], (_now, _before, clean) => run(clean), { immediate: true, flush: 'post' })
  })
}
