/**
 * Looks at the finished pages in dist/ the way a suspicious reader would. Is each as light as agreed? Does its security
 * policy fit what is in it? Does anything point to the outside, or to nowhere?
 *
 *   node scripts/build.ts && node scripts/check-pages.ts
 */
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { gzipSync } from 'node:zlib'

import { contentSecurityPolicy } from './csp.ts'
import { isMain } from './is-main.ts'

/**
 * What a phone may have to download, in KB after gzip. A little above the size on the day the number was written; raise
 * one only together with the reason for it. Fonts are about 130 KB of every page, and Vue about 25.
 */
const BUDGET: Readonly<Record<string, number>> = {
  // All lessons are part of the trainer.
  index: 655,
  karo: 225,
  herz: 230,
  pik: 245,
  kreuz: 240,
  kontra: 240,
  grand: 255,
  ouvert: 250,
  ramsch: 235,
}

/** A page of scripts/build.ts, taken apart again. */
interface Page {
  head: string
  policy: string | undefined
  style: string
  markup: string
  script: string
}

export function takeApart(html: string): Page | null {
  const m =
    /^<!DOCTYPE html>\n<html lang="en">\n<head>(?<head>.*?)<style>(?<style>.*?)<\/style>\n<\/head>\n<body[^>]*>\n<div id="root">(?<markup>.*)<\/div>\n<script type="module">(?<script>.*)<\/script>\n<\/body>\n<\/html>\n$/s.exec(
      html,
    )?.groups
  if (!m) return null
  const head = m['head'] ?? ''
  return {
    head,
    policy: /<meta http-equiv="Content-Security-Policy" content="([^"]*)">/.exec(head)?.[1],
    style: m['style'] ?? '',
    markup: m['markup'] ?? '',
    script: m['script'] ?? '',
  }
}

/** Everything that is wrong with a page. `pages` are the names of all pages of the build. */
// oxlint-disable-next-line eslint/complexity -- a list of independent checks
export function problems(name: string, html: string, pages: ReadonlySet<string>): string[] {
  const page = takeApart(html)
  if (!page) return ['does not look like a page of scripts/build.ts']
  const out: string[] = []

  const size = Math.ceil(gzipSync(html, { level: 9 }).length / 1024)
  const budget = BUDGET[name]
  if (budget === undefined) out.push(`has no size budget (it weighs ${size} KB after gzip)`)
  else if (size > budget) out.push(`weighs ${size} KB after gzip, agreed were ${budget}`)

  if (page.policy === undefined) out.push('has no Content-Security-Policy')
  else if (page.policy !== contentSecurityPolicy(page))
    out.push('has a Content-Security-Policy that does not fit its content')

  if (/<(?:script|iframe|object|embed|link|base|form)\b/i.test(page.markup))
    out.push('has an element in its text that the policy forbids')
  for (const [, handler] of page.markup.matchAll(/<[a-z][^>]*?\s(on[a-z]+)=/gi))
    out.push(`has an inline ${handler} handler`)
  for (const [, address = ''] of page.head.matchAll(/\shref="([^"]*)"/g))
    if (!address.startsWith('data:')) out.push(`loads ${address} in its head`)
  if (!page.head.includes('<link rel="icon"'))
    out.push('has no icon, so every browser asks the server for one')
  for (const [, address] of page.style.matchAll(/(?:url\(|@import)\s*["']?([^"')\s]+)/g))
    if (!address?.startsWith('data:')) out.push(`loads ${address} in a style`)
  for (const [, address = ''] of page.markup.matchAll(/\s(?:src|srcset|poster|data)="([^"]*)"/g))
    if (!address.startsWith('data:')) out.push(`loads ${address}`)

  const ids = new Set([...page.markup.matchAll(/\sid="([^"]*)"/g)].map((m) => m[1]))
  for (const [, address = ''] of page.markup.matchAll(/\shref="([^"]*)"/g)) {
    const [file = '', anchor] = address.split('#')
    if (file === '') {
      // The trainer uses "#…" for its screens; there the addresses are checked in tests/app-logic.test.tsx.
      if (name !== 'index' && !ids.has(anchor))
        out.push(`links to #${anchor}, which is not on the page`)
    } else if (!/^\.\/[a-z]+\.html$/.test(file) || !pages.has(file.slice(2, -'.html'.length)))
      out.push(`links to ${address}, which is not one of the pages`)
  }
  return [...new Set(out)]
}

function main(): number {
  const dist = path.resolve(import.meta.dirname, '..', 'dist')
  const names = readdirSync(dist)
    .filter((f) => f.endsWith('.html'))
    .map((f) => path.basename(f, '.html'))
  const missing = Object.keys(BUDGET).filter((n) => !names.includes(n))
  const found = [
    ...missing.map((n) => `${n}.html is missing`),
    ...names.flatMap((n) =>
      problems(n, readFileSync(path.join(dist, `${n}.html`), 'utf8'), new Set(names)).map(
        (p) => `${n}.html ${p}`,
      ),
    ),
  ]
  for (const f of found) console.error(f)
  if (found.length === 0) console.log(`${names.length} pages: size, policy and links are fine`)
  return found.length === 0 ? 0 : 1
}

if (isMain(import.meta.url)) process.exitCode = main()
