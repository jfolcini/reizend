/**
 * Everything a push has to pass, fast parts first. The workflows in .github run the same groups of the same list, so
 * what is green here is green there, and there is nothing to keep in step.
 *
 *   node scripts/check.ts                 all groups but the last, which is for once a week
 *   node scripts/check.ts code lab        these groups
 *   node scripts/check.ts --fix [groups]  lets the tools repair what they can repair by themselves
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
  fix?: string
}

export const CHECKS: Readonly<Record<string, readonly Check[]>> = {
  code: [
    { name: 'format, lint, layers', run: 'biome ci .', fix: 'biome check --write .' },
    { name: 'types', run: 'tsc -b' },
    { name: 'lint with types', run: 'oxlint --type-aware', fix: 'oxlint --type-aware --fix' },
    { name: 'unused code', run: 'knip' },
    { name: 'copied code', run: 'jscpd .' },
  ],
  repo: [
    { name: 'spelling', run: 'typos' },
    { name: 'Markdown', run: 'rumdl check .', fix: 'rumdl fmt .' },
    {
      name: 'shell scripts',
      run: 'shellcheck lab/*.sh && shfmt -d lab/*.sh',
      fix: 'shfmt -w lab/*.sh',
    },
    { name: 'workflows', run: 'actionlint' },
    { name: 'security of the workflows', run: 'zizmor --no-progress --persona=auditor .' },
    { name: 'lockfile', run: 'node scripts/check-lockfile.ts' },
    { name: 'secrets, whole history', run: 'betterleaks git . --no-banner --redact' },
  ],
  network: [
    { name: 'known holes in what we ship', run: 'npm audit --omit=dev' },
    { name: 'known holes in our tools', run: 'npm audit --audit-level=high' },
    { name: 'signatures of the packages', run: 'npm audit signatures' },
  ],
  lab: [
    { name: 'Python format', run: 'ruff format --check lab', fix: 'ruff format lab' },
    { name: 'Python lint', run: 'ruff check lab', fix: 'ruff check --fix lab' },
    { name: 'Python types', run: 'mypy --config-file lab/pyproject.toml lab' },
    {
      name: 'C format',
      run: 'clang-format --dry-run --Werror lab/*.c lab/*.h',
      fix: 'clang-format -i lab/*.c lab/*.h',
    },
    { name: 'C without warnings, tests with sanitizers', run: 'lab/run.sh check' },
    { name: 'C analysis', run: 'lab/run.sh analyze' },
  ],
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
const ONLY_BY_NAME: readonly string[] = ['browsers']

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
      fix: { type: 'boolean', default: false },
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
    positionals.length === 0 ? !ONLY_BY_NAME.includes(g) : positionals.includes(g),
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
      const command = values.fix ? c.fix : c.run
      if (command !== undefined && !passes(c.name, command)) failed.push(c.name)
    }
  }
  if (failed.length > 0) console.log(`\n${failed.length} failed: ${failed.join('; ')}`)
  return failed.length > 0 ? 1 : 0
}

if (isMain(import.meta.url)) process.exitCode = main()
