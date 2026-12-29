/** The programs that guard the project have to be guarded too: each of them must see what it is there to see. */
import { createHash } from 'node:crypto'
import { mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

import { beforeAll, describe, expect, it, onTestFinished, vi } from 'vitest'

import { buildPage, PAGES, type PageOptions } from '../scripts/build.ts'
import {
  type LockedPackage,
  type Lockfile,
  problems as lockProblems,
  wishes,
} from '../scripts/check-lockfile.ts'
import { problems as pageProblems, takeApart } from '../scripts/check-pages.ts'
import { newest } from '../scripts/check-pins.ts'
import { checkScenario, choose, type Report, summary } from '../scripts/check-scenarios.ts'
import { CHECKS } from '../scripts/check.ts'
import { isConventional } from '../scripts/conventional-commit.ts'
import { contentSecurityPolicy, styleAttributes } from '../scripts/csp.ts'
import { isMain } from '../scripts/is-main.ts'
import { TURNS, turnOf, weekOf } from '../scripts/mutate-in-turn.ts'
import { once } from '../scripts/setup.ts'
import { SCENARIOS } from '../src/content/scenarios/index.ts'

const root = path.resolve(import.meta.dirname, '..')
const sha256 = (s: string): string => `'sha256-${createHash('sha256').update(s).digest('base64')}'`

describe('a script', () => {
  it('knows that it was started by hand, also through a link, and that a test only imports it', () => {
    const script = path.join(root, 'scripts', 'check-lockfile.ts')
    const url = pathToFileURL(script).href
    const dir = mkdtempSync(path.join(tmpdir(), 'reizend-link-'))
    onTestFinished(() => rmSync(dir, { recursive: true }))
    symlinkSync(root, path.join(dir, 'link'))
    expect(isMain(url, script)).toBe(true)
    expect(isMain(url, path.join(dir, 'link', 'scripts', 'check-lockfile.ts'))).toBe(true)
    expect(isMain(url, path.join(root, 'scripts', 'check.ts'))).toBe(false)
    expect(isMain(url)).toBe(false)
  })
})

describe('mutation tests in turn', () => {
  it('come round to every file that Stryker is allowed to change, and to each of them once', async () => {
    // A string, because the configuration is no TypeScript and has no types.
    const config: string = '../stryker.config.mjs'
    const { default: stryker } = (await import(config)) as { default: { mutate: string[] } }
    const [engine, , table] = stryker.mutate
    expect(engine).toBe('src/engine/*.ts')
    const files = readdirSync(path.join(root, 'src', 'engine')).filter((f) => f !== 'index.ts')
    expect(new Set(TURNS.flat())).toEqual(new Set([...files.map((f) => `src/engine/${f}`), table]))
    expect(new Set(TURNS.flat()).size).toBe(TURNS.flat().length)
  })

  it('change on Mondays', () => {
    const turn = (day: string): string => turnOf(weekOf(Date.parse(`${day}T04:00:00Z`)))
    expect(turn('2026-12-28')).toBe(turn('2027-01-03'))
    expect(turn('2027-01-04')).not.toBe(turn('2027-01-03'))
    expect(new Set(['04', '11', '18', '25'].map((d) => turn(`2027-01-${d}`))).size).toBe(4)
  })
})

describe('security policy', () => {
  const parts = { script: '\nrun()\n', style: '\nb{}\n', markup: '<i>x</i>' }

  it('allows exactly the script and the style of the page', () => {
    const policy = contentSecurityPolicy(parts)
    expect(policy).toContain(`script-src ${sha256(parts.script)};`)
    expect(policy).toContain(`style-src ${sha256(parts.style)};`)
    expect(policy).toMatch(/^default-src 'none';/)
  })

  it('never falls back to allowing everything inline', () => {
    expect(contentSecurityPolicy({ ...parts, markup: '<i style="color:red">x</i>' })).not.toContain(
      'unsafe-inline',
    )
  })

  it('knows a style attribute by the text the browser sees', () => {
    const markup = `<i style="--a:&quot;x&quot;">1</i><b style="left:1px">2</b><b style="left:1px">3</b>`
    expect(styleAttributes(markup)).toEqual(['--a:"x"', 'left:1px'])
    expect(contentSecurityPolicy({ ...parts, markup })).toContain(
      `'unsafe-hashes' ${sha256('--a:"x"')} ${sha256('left:1px')}`,
    )
  })
})

describe('a built page', () => {
  const links = Object.fromEntries(Object.keys(PAGES).map((id) => [id, `./${id}.html`]))
  const options: PageOptions = { links, policy: true, minify: true }
  const pages = new Set(Object.keys(PAGES))
  let html = ''
  beforeAll(async () => {
    html = await buildPage('ramsch', options)
  })
  const found = (change: (html: string) => string): string[] =>
    pageProblems('ramsch', change(html), pages)

  it('passes its own check', () => {
    expect(found((h) => h)).toEqual([])
    expect(takeApart(html)?.script).toContain('getElementById("root")')
  })

  it('has no policy as an artifact, because the host adds scripts', async () => {
    expect(await buildPage('ramsch', { ...options, policy: false })).not.toContain(
      'Content-Security-Policy',
    )
  })

  it.each<[string, (html: string) => string, RegExp]>([
    [
      'a changed script',
      (h) => h.replace('<script type="module">', '<script type="module">alert(1);'),
      /Policy that does not fit/,
    ],
    ['a changed style', (h) => h.replace('<style>\n', '<style>\n\n'), /Policy that does not fit/],
    [
      'a missing policy',
      (h) => h.replace(/<meta http-equiv[^>]*>/, ''),
      /no Content-Security-Policy/,
    ],
    [
      'a script from elsewhere',
      (h) =>
        h.replace('<div id="root">', '<div id="root"><script src="https://a.b/c.js"></script>'),
      /loads https:\/\/a\.b\/c\.js/,
    ],
    [
      'a font from elsewhere',
      (h) => h.replace('<style>', '<style>@import "https://a.b/f.css";'),
      /loads https:\/\/a\.b\/f\.css in a style/,
    ],
    [
      'an icon from elsewhere',
      (h) =>
        h.replace(/<link rel="icon" href="[^"]*">/, '<link rel="icon" href="https://a.b/i.png">'),
      /loads https:\/\/a\.b\/i\.png in its head/,
    ],
    ['no icon', (h) => h.replace(/<link rel="icon"[^>]*>/, ''), /has no icon/],
    [
      'an inline handler',
      (h) => h.replace('<div id="root">', '<div id="root"><b onclick="x()">x</b>'),
      /inline onclick/,
    ],
    [
      'a link to a section that is not there',
      (h) => h.replace('<div id="root">', '<div id="root"><a href="#nowhere">x</a>'),
      /#nowhere, which is not on the page/,
    ],
    [
      'a link to a page that is not there',
      (h) => h.replace('<div id="root">', '<div id="root"><a href="./bauer.html">x</a>'),
      /bauer\.html, which is not one of the pages/,
    ],
    [
      'a page that has grown',
      (h) =>
        h.replace(
          '<style>',
          `<!--${Array.from({ length: 40_000 }, (_, i) => sha256(String(i))).join('')}--><style>`,
        ),
      /weighs \d+ KB/,
    ],
  ])('is caught with %s', (_, change, complaint) => {
    expect(found(change).join('\n')).toMatch(complaint)
  })

  it('is not built for a name that does not exist', async () => {
    await expect(buildPage('bauer', options)).rejects.toThrow('There is no page "bauer"')
  })
})

describe('lockfile check', () => {
  const good: LockedPackage = {
    version: '1.2.3',
    resolved: 'https://registry.npmjs.org/@a/b/-/b-1.2.3.tgz',
    integrity: `sha512-${'A'.repeat(86)}==`,
  }
  const alias: LockedPackage = {
    ...good,
    name: 'c',
    resolved: 'https://registry.npmjs.org/c/-/c-1.2.3.tgz',
  }
  const bundled: LockedPackage = { version: '1.2.3', inBundle: true }
  const lock = (p: LockedPackage, top: LockedPackage = {}): Lockfile => ({
    lockfileVersion: 3,
    packages: { '': top, 'node_modules/@a/b': p },
  })

  it('accepts packages from the registry with a checksum', () => {
    expect(lockProblems(lock(good))).toEqual([])
  })

  it.each<[string, LockedPackage, RegExp]>([
    [
      'another server',
      { ...good, resolved: 'https://registry.npmjs.com/@a/b/-/b-1.2.3.tgz' },
      /comes from https:\/\/registry\.npmjs\.com/,
    ],
    [
      'plain http',
      { ...good, resolved: 'http://registry.npmjs.org/@a/b/-/b-1.2.3.tgz' },
      /comes from http:/,
    ],
    [
      'another package under the same name',
      { ...good, resolved: 'https://registry.npmjs.org/evil/-/evil-1.2.3.tgz' },
      /comes from .*evil/,
    ],
    [
      'another version than it says',
      { ...good, resolved: 'https://registry.npmjs.org/@a/b/-/b-1.2.4.tgz' },
      /comes from .*1\.2\.4/,
    ],
    [
      'a git address',
      { ...good, resolved: 'git+ssh://git@github.com/a/b.git#1' },
      /comes from git/,
    ],
    ['no address', { version: '1.2.3', integrity: good.integrity ?? '' }, /does not say where/],
    ['no checksum', { version: '1.2.3', resolved: good.resolved ?? '' }, /no SHA-512/],
    ['an old checksum', { ...good, integrity: 'sha1-2jmj7l5rSw0yVb/vlWAYkK/YBwk=' }, /no SHA-512/],
    ['a link to a folder', { link: true, resolved: '../b' }, /link to a folder/],
    ['an alias', alias, /^node_modules\/@a\/b holds another package, c$/],
    ['a package inside another one', bundled, /^node_modules\/@a\/b comes inside another package$/],
  ])('complains about %s', (_, p, complaint) => {
    expect(lockProblems(lock(p)).join('\n')).toMatch(complaint)
  })

  it('lets an alias and a bundled package pass if somebody has written down why, but not their addresses', () => {
    const why = { 'node_modules/@a/b': 'reason' }
    expect(lockProblems(lock(alias), why)).toEqual([])
    expect(lockProblems(lock(bundled), why)).toEqual([])
    const elsewhere = { ...good, resolved: 'https://a.b/c.tgz' }
    for (const p of [
      { ...alias, ...elsewhere },
      { ...bundled, ...elsewhere },
    ])
      expect(lockProblems(lock(p), why).join('\n')).toMatch(/comes from https:\/\/a\.b\/c\.tgz$/)
  })

  it('wants exact versions in package.json, and the same ones in both files', () => {
    const made = lock(good, { devDependencies: { '@a/b': '1.2.3' } })
    expect(wishes({ devDependencies: { '@a/b': '1.2.3' } }, made)).toEqual([])
    expect(wishes({ devDependencies: { '@a/b': '^1.2.3' } }, made)).toEqual([
      'package.json asks for @a/b "^1.2.3" instead of one exact version',
    ])
    expect(wishes({ dependencies: { '@a/b': '1.2.4' } }, made)).toEqual([
      'package.json asks for @a/b 1.2.4, the lockfile for 1.2.3',
    ])
    expect(wishes({ dependencies: { c: '1.0.0' } }, made)).toEqual([
      'package.json asks for c 1.0.0, the lockfile for nothing',
    ])
  })
})

describe('setup of the tools', () => {
  it('installs again when the program is gone or was made from something else', () => {
    const folder = mkdtempSync(path.join(tmpdir(), 'setup-'))
    const said = vi.spyOn(console, 'log').mockImplementation(() => undefined)
    onTestFinished(() => {
      said.mockRestore()
      rmSync(folder, { recursive: true })
    })
    const program = path.join(folder, 'tool')
    const install = (state: string): string => {
      once({ what: 'tool', program, note: `${program}.sha256`, state }, () => {
        writeFileSync(program, state)
      })
      return readFileSync(program, 'utf8')
    }
    expect([install('1'), install('1'), install('2')]).toEqual(['1', '1', '2'])
    rmSync(program)
    expect(install('2')).toBe('2')
    expect(said.mock.calls.flat()).toEqual([
      'tool: installed',
      'tool: up to date',
      'tool: installed',
      'tool: installed',
    ])
  })
})

describe('comparison of old pins', () => {
  const tags = (...names: string[]): string =>
    names.map((n) => `0123abcd\trefs/tags/${n}\n`).join('')

  it('finds the newest release by number, not by alphabet', () => {
    expect(newest(tags('v1.9.0', 'v1.10.0', 'v1.2.30'), 'v')).toBe('1.10.0')
    expect(newest(tags('v22.9.0', 'v22.24.0', 'v22.3.0'), 'v')).toBe('22.24.0')
  })

  it('skips release candidates and tags of other parts of the project', () => {
    const list = tags(
      'lychee-v0.24.2',
      'lychee-v0.25.0-rc.1',
      'lychee-lib-v0.26.0',
      'v9.9.9',
      'nightly',
    )
    expect(newest(list, 'lychee-v')).toBe('0.24.2')
  })

  it('says so when there is nothing', () => {
    expect(newest('', 'v')).toBeNull()
  })
})

describe('the hook for the message of a commit', () => {
  it('wants a kind and an empty line before the text', () => {
    for (const good of [
      'fix: a card',
      'feat(coach)!: a reason\n\nWhy.',
      "Merge branch 'x'",
      'fixup! fix: a',
    ])
      expect(isConventional(good), good).toBe(true)
    for (const bad of ['A card', 'Docs a card', 'fix: a card\nWhy.', 'Merger of cards', ''])
      expect(isConventional(bad), bad).toBe(false)
  })

  it('reads past what git drops', () => {
    expect(isConventional('# Please enter\nfix: a card\n# On branch main\n')).toBe(true)
  })
})

describe('check of the puzzles', () => {
  it('takes names of levels and of puzzles, and every puzzle without a name', () => {
    const level = SCENARIOS.filter((s) => s.level === 'kontra')
    const one = SCENARIOS.find((s) => s.level !== 'kontra')!
    expect(choose(SCENARIOS, [])).toEqual(SCENARIOS)
    expect(choose(SCENARIOS, ['kontra'])).toEqual(level)
    expect(choose(SCENARIOS, ['kontra', one.id])).toEqual([one, ...level])
  })

  it('does not pass when it has nothing to check', () => {
    expect(() => choose(SCENARIOS, ['kontra', 'kontre'])).toThrow(
      'There is no level and no puzzle "kontre".',
    )
    expect(() => choose([], [])).toThrow('There are no puzzles to check.')
  })

  it('judges every kind of puzzle, except those with answers in words', () => {
    const oneOfEach = new Map(SCENARIOS.map((s) => [s.kind, s]))
    const judged = [...oneOfEach.values()]
      .filter((s) => checkScenario(s, { samples: 1, quick: true }).rows.length > 0)
      .map((s) => s.kind)
    expect(judged.toSorted()).toEqual(['bid', 'discard', 'kontra', 'play', 'push'])
  }, 120_000)

  it('says how many it could not judge', () => {
    const report = (kind: Report['kind'], ...problems: string[]): Report => ({
      id: 'a',
      level: 'karo',
      kind,
      problems,
      notes: [],
      rows: [],
      samples: 0,
    })
    expect(summary([report('bid'), report('play', 'x')])).toBe('2 puzzles, 1 with problems')
    expect(summary([report('bid'), report('choice'), report('choice')])).toBe(
      '3 puzzles, 0 with problems, 2 only checked for form (answers in words cannot be played out)',
    )
  })
})

describe('the one command', () => {
  it('is what the workflows run, every group exactly once', () => {
    const groups = ['ci', 'lab', 'weekly'].flatMap((name) => {
      const workflow = readFileSync(path.join(root, `.github/workflows/${name}.yml`), 'utf8')
      return [...workflow.matchAll(/node scripts\/check\.ts ([a-z ]+)$/gm)].flatMap((m) =>
        (m[1] ?? '').split(' '),
      )
    })
    expect(groups.toSorted()).toEqual(Object.keys(CHECKS).toSorted())
  })
})
