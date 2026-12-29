/**
 * What `<p class="a">text</p>` turns into. Vue has the same as "vue/jsx-runtime", but there a lone `{seen && <Tick />}` between two
 * tags writes "false" on the page, because only in a list Vue takes `false` for nothing. Here the children always are a list.
 *
 * package.json gives this file the name "#ui/jsx-runtime", and the compiler and the bundlers ask for it by that name.
 */
import { createVNode, Fragment, type VNode, type VNodeArrayChildren, type VNodeChild } from 'vue'

export { Fragment }
export type { JSX } from 'vue/jsx-runtime'

type Kind = Parameters<typeof createVNode>[0]

export function jsx(
  kind: Kind,
  { children, ...props }: Readonly<Record<string, unknown> & { children?: VNodeChild }>,
  key?: PropertyKey,
): VNode {
  const list: VNodeArrayChildren = Array.isArray(children) ? children : [children]
  // An element has its children, a component gets them when it asks.
  const inside = typeof kind === 'string' || kind === Fragment ? list : { default: () => list }
  return createVNode(
    kind,
    key === undefined ? props : { ...props, key },
    children === undefined && kind !== Fragment ? null : inside,
  )
}

export { jsx as jsxs }
