/**
 * Just enough of an HTML parser for what Vue writes on the server, and a browser when it is asked for `outerHTML`:
 * well-formed, attributes in double quotes.
 */
export interface Element {
  tag: string
  attrs: Readonly<Record<string, string>>
  children: (Element | string)[]
}

const VOID = new Set(['input', 'br', 'hr', 'img', 'meta', 'link'])
const ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  '#39': "'",
  nbsp: '\u00A0',
}
const decode = (s: string): string =>
  s.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, name: string) => ENTITIES[name]!)

export function parseHtml(html: string): Element {
  const root: Element = { tag: '#root', attrs: {}, children: [] }
  const open = [root]
  // Vue marks the ends of its lists with comments, in the browser as well.
  for (const [, close, tag, attrs, alone, text] of html
    .replaceAll(/<!--.*?-->/gs, '')
    .matchAll(/<(\/)?([\w:-]+)((?:\s+[\w:@-]+(?:="[^"]*")?)*)\s*(\/)?>|([^<]+)/g)) {
    const parent = open.at(-1)!
    if (text !== undefined) parent.children.push(decode(text))
    else if (close) {
      const last = open.pop()!
      if (last.tag !== tag) throw new Error(`</${tag}> closes <${last.tag}>`)
    } else {
      const element: Element = { tag: tag!, attrs: attributes(attrs ?? ''), children: [] }
      parent.children.push(element)
      if (!alone && !VOID.has(tag!)) open.push(element)
    }
  }
  if (open.length !== 1) throw new Error(`<${open.at(-1)!.tag}> is never closed`)
  return root
}

const attributes = (text: string): Record<string, string> =>
  Object.fromEntries(
    [...text.matchAll(/([\w:@-]+)(?:="([^"]*)")?/g)].map(([, name, value]) => [
      name!,
      decode(value ?? ''),
    ]),
  )

export const hasClass = (e: Element, name: string): boolean =>
  (e.attrs['class'] ?? '').split(' ').includes(name)
