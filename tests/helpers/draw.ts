/** Components as HTML, at once: the function that comes with Vue answers with a promise, and most tests want to read a line. */
import { createSSRApp, Fragment, h, type VNode, type VNodeChild } from 'vue'
import { ssrRenderVNode } from 'vue/server-renderer'

type Part = string | readonly Part[] | Promise<unknown>

/** The marks around lists and empty places, by which Vue finds its way in the browser. Nobody reads them. */
const MARKS = /<!--[[\]]?-->/g

function flat(part: Part): string {
  if (typeof part === 'string') return part
  if (part instanceof Promise) throw new Error('A component wants to wait for something.')
  return part.map(flat).join('')
}

/** What the server writes for this, without the marks. Errors and warnings of Vue are thrown. */
export function renderToString(node: VNodeChild): string {
  const wrong: unknown[] = []
  const app = createSSRApp({})
  app.config.errorHandler = (e) => wrong.push(e)
  app.config.warnHandler = (message, _component, trace) => {
    wrong.push(new Error(`${message}\n${trace}`))
  }
  const root: VNode = h(Fragment, null, [node])
  root.appContext = app._context
  const parts: Part[] = []
  // A component gets its app from what is around it, so the outermost ones need something around them.
  const around = h({ render: () => root })
  around.appContext = app._context
  ssrRenderVNode((part: Part) => parts.push(part), around, null as never)
  const html = flat(parts)
  if (wrong.length > 0) throw wrong[0]
  return html.replaceAll(MARKS, '')
}
