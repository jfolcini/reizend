/** All styles end up in one page, so a class name may only mean one thing. */
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

const src = path.resolve(import.meta.dirname, '../src')
const sheets = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) =>
  f.endsWith('.css'),
)
const css = (file: string): string =>
  readFileSync(path.join(src, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
/** Without the blocks that only change something for certain sizes of the screen: those may stand in a file of their own. */
function forEverySize(text: string): string {
  let out = ''
  let rest = text
  for (
    let at = rest.search(/@(media|container)/);
    at >= 0;
    at = rest.search(/@(media|container)/)
  ) {
    out += rest.slice(0, at)
    let depth = 0
    let end = rest.indexOf('{', at)
    do {
      if (rest[end] === '{') depth++
      if (rest[end] === '}') depth--
      end++
    } while (depth > 0)
    rest = rest.slice(end)
  }
  return out + rest
}
const selectors = (text: string): string[] =>
  [...text.matchAll(/([^{};]+)\{/g)]
    .map((m) => m[1]!.trim())
    .filter((s) => !s.startsWith('@'))
    .flatMap((s) => s.split(',').map((x) => x.trim()))

describe('stylesheets', () => {
  it('define every class in one place', () => {
    const owners = new Map<string, Set<string>>()
    for (const file of sheets)
      for (const s of selectors(forEverySize(css(file))))
        if (/^\.[\w-]+$/.test(s)) owners.set(s, (owners.get(s) ?? new Set()).add(file))
    const shared = [...owners]
      .filter(([, files]) => files.size > 1)
      .map(([s, files]) => [s, ...files])
    expect(shared).toEqual([])
  })

  it('reach the lessons and the trainer in the same order, through one file', () => {
    const listed = [...css('ui/styles.css').matchAll(/@import '\.\/([^']+)'/g)].map(
      (m) => `ui/${m[1]}`,
    )
    expect(listed[0]).toBe('ui/base.css')
    expect([...listed, 'ui/styles.css'].toSorted()).toEqual(
      sheets.filter((f) => f.startsWith('ui/')).toSorted(),
    )
    const users = readdirSync(src, { recursive: true, encoding: 'utf8' })
      .filter((f) => /\.tsx?$/.test(f))
      .filter((f) =>
        /import '[^']*ui\/(?!styles)[\w/]*\.css'/.test(readFileSync(path.join(src, f), 'utf8')),
      )
    expect(users).toEqual([])
  })
})
