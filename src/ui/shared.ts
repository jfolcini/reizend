/** Something that a component shares with everything inside it, however deep, such as the letters on the cards. */
import {
  computed,
  type ComputedRef,
  defineComponent,
  inject,
  type InjectionKey,
  provide,
  type Ref,
} from 'vue'

export interface Shared<T> {
  /** What holds here. To be asked while drawing, so that a change is drawn as well. */
  use: () => T
  /** The same for later, such as in `computed`. To be asked while a component is set up. */
  follow: () => Readonly<Ref<T>>
  /** From here on inwards something else holds. To be called while a component is set up. */
  share: (value: () => T) => void
  /** The same as an element, for a part of what a component draws. */
  Share: ReturnType<typeof sharer<T>>
}

const sharer = <T>(key: InjectionKey<ComputedRef<T>>) =>
  defineComponent(
    (props: { value: T }, { slots }) => {
      provide(
        key,
        computed(() => props.value),
      )
      return () => slots['default']?.()
    },
    { props: ['value'] },
  )

/** `usual` holds where nobody has said anything else. */
export function shared<T>(usual: T): Shared<T> {
  const key: InjectionKey<ComputedRef<T>> = Symbol('shared')
  const follow = (): ComputedRef<T> => inject(key, () => computed(() => usual), true)
  return {
    use: () => follow().value,
    follow,
    share: (value) => provide(key, computed(value)),
    Share: sharer(key),
  }
}
