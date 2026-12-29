/**
 * Everything a push has to pass, fast parts first. What only reads the code is in prek.toml, so that git can run it too. The
 * workflows in .github run the same groups of the same list: what is green here is green there.
 *
 *   node scripts/check.ts                 all groups but the last, which is for once a week
 *   node scripts/check.ts code lab        these groups
 *   node scripts/check.ts --list          what there is
 *
 * What each tool guards, and what to do when it complains, is in docs/tooling.md.
 */
import { spawnSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { parseArgs } from 'node:util'

import { isMain } from './is-main.ts'

interface Check {
  name: string
  run: string
}

export const CHECKS: Readonly<Record<string, readonly Check[]>> = {
  code: [
    { name: 'hooks of a commit', run: 'prek run --all-files --show-diff-on-failure' },
    {
      name: 'hooks of a push',
      run: 'SKIP=no-commit-to-branch prek run --all-files --hook-stage pre-push',
    },
    { name: 'secrets, whole history', run: 'gitleaks git . --no-banner --redact' },
  ],
  network: [
    { name: 'known holes in what we ship', run: 'npm audit --omit=dev' },
    { name: 'known holes in our tools', run: 'npm audit --audit-level=high' },
    { name: 'signatures of the packages', run: 'npm audit signatures' },
  ],
  lab: [{ name: 'C programs', run: 'prek run --all-files --hook-stage manual' }],
  test: [
    { name: 'unit tests', run: 'vitest run' },
    { name: 'build', run: 'node scripts/build.ts' },
    { name: 'pages: size, policy, links', run: 'node scripts/check-pages.ts' },
    { name: 'pages: valid HTML', run: 'html-validate dist/*.html' },
  ],
  browser: [
    { name: 'build', run: 'node scripts/build.ts' },
    { name: 'everything on a phone', run: 'playwright test --project=phone' },
  ],
  browsers: [
    { name: 'build', run: 'node scripts/build.ts' },
    { name: 'every device, Chrome, Safari, Firefox', run: 'playwright test' },
  ],
}
/** These need browsers that nobody has on the desk, and half an hour. They run when they are asked for by name. */
const ONLY_BY_NAME: ReadonlySet<string> = new Set(['browsers'])

const root = path.resolve(import.meta.dirname, '..')
// Tools whose checksum was verified come first: a package may bring a command of the same name.
const folders = ['.cache/tools', '.venv/bin', 'node_modules/.bin'].map((f) => path.join(root, f))
const env = {
  // Which browsers `browsers` starts. With ENGINES=Firefox in front of the command it is only that one.
  ENGINES: 'all',
  ...process.env,
  PATH: [...folders, process.env['PATH']].join(path.delimiter),
}

/** Runs one command, quietly if all is well. Returns whether it is. */
function passes(name: string, command: string): boolean {
  const start = performance.now()
  // This Node.js, not whatever a package calls "node".
  const ours = command.replace(/\bnode (?=scripts\/)/g, `"${process.execPath}" `)
  const r = spawnSync(ours, { cwd: root, env, shell: 'bash', encoding: 'utf8', maxBuffer: 2 ** 28 })
  const seconds = ((performance.now() - start) / 1000).toFixed(1)
  const ok = r.status === 0
  console.log(`${ok ? '✓' : '✗'} ${name.padEnd(44)} ${seconds.padStart(6)} s`)
  if (!ok) {
    console.log(`\n$ ${command}\n${r.stdout}${r.stderr}`)
    // 127 is the answer of the shell when it cannot find a command.
    if (r.status === 127)
      console.log('Is the tool installed? `npm ci && npm run setup` installs all of them.\n')
  }
  summary(`| ${ok ? '✅' : '❌'} | ${name} | \`${command}\` | ${seconds} s |`)
  return ok
}

/** GitHub shows this text on the page of the run. */
function summary(line: string): void {
  const file = process.env['GITHUB_STEP_SUMMARY']
  if (file) appendFileSync(file, `${line}\n`)
}

function main(): number {
  const { values, positionals } = parseArgs({
    options: {
      list: { type: 'boolean', default: false },
    },
    allowPositionals: true,
  })
  const unknown = positionals.filter((g) => !Object.hasOwn(CHECKS, g))
  if (unknown.length > 0) {
    console.error(
      `No group "${unknown.join('", "')}". There are: ${Object.keys(CHECKS).join(', ')}.`,
    )
    return 2
  }
  const groups = Object.entries(CHECKS).filter(([g]) =>
    positionals.length === 0 ? !ONLY_BY_NAME.has(g) : positionals.includes(g),
  )
  if (values.list) {
    for (const [group, checks] of groups)
      console.log(`${group}\n${checks.map((c) => `  ${c.name.padEnd(44)} ${c.run}`).join('\n')}`)
    return 0
  }
  summary('| | check | command | time |\n|---|---|---|---:|')
  const failed: string[] = []
  for (const [group, checks] of groups) {
    console.log(`\n${group}`)
    for (const c of checks) {
      if (!passes(c.name, c.run)) failed.push(c.name)
    }
  }
  if (failed.length > 0) console.log(`\n${failed.length} failed: ${failed.join('; ')}`)
  return failed.length > 0 ? 1 : 0
}

if (isMain(import.meta.url)) process.exitCode = main()
