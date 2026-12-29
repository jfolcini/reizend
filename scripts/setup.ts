/**
 * Installs the tools that do not come from npm: the Python packages of tools/requirements.txt into .venv, and release
 * binaries of tools/binaries.json into .cache/tools. Nothing outside this folder is touched, nothing is installed that
 * does not match its checksum, and nothing may run code while it is being installed. CI uses the same script.
 *
 *   node scripts/setup.ts                    what `npm run check` needs
 *   node scripts/setup.ts lychee …           only these: python, or a name from tools/binaries.json
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import path from 'node:path'
import process from 'node:process'

import binaries from '../tools/binaries.json' with { type: 'json' }
import { isMain } from './is-main.ts'

const root = path.resolve(import.meta.dirname, '..')
const venv = path.join(root, '.venv')
const cache = path.join(root, '.cache/tools')

const run = (command: string, args: readonly string[]): void => {
  execFileSync(command, args, { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] })
}
const sha256 = (file: string): string =>
  createHash('sha256').update(readFileSync(file)).digest('hex')

interface Installation {
  what: string
  program: string
  /** The file in which the last run has left the state. */
  note: string
  /** Changes whenever there is something else to install. */
  state: string
}

/** Does the work only if the program is missing or was installed from another state. */
export function once({ what, program, note, state }: Installation, work: () => void): void {
  // The note alone proves nothing: it stays when somebody deletes the program.
  if (existsSync(program) && existsSync(note) && readFileSync(note, 'utf8') === state) {
    console.log(`${what}: up to date`)
    return
  }
  work()
  writeFileSync(note, state)
  console.log(`${what}: installed`)
}

function python(): void {
  const requirements = path.join(root, 'tools/requirements.txt')
  const program = path.join(venv, 'bin/python')
  const note = path.join(venv, 'installed.sha256')
  once({ what: 'Python tools', program, note, state: sha256(requirements) }, () => {
    rmSync(venv, { recursive: true, force: true })
    run('python3', ['-m', 'venv', venv])
    run(program, [
      ...['-m', 'pip', 'install', '--quiet', '--disable-pip-version-check'],
      // Wheels only: a source package would run its own setup code, and its build tools would come without a checksum.
      ...['--require-hashes', '--only-binary', ':all:', '--requirement', requirements],
    ])
  })
}

/** The file called `name` somewhere below `folder`. */
const find = (folder: string, name: string): string | undefined => {
  const file = readdirSync(folder, { recursive: true, encoding: 'utf8' }).find(
    (f) => path.basename(f) === name,
  )
  return file && path.join(folder, file)
}

function binary(name: string): void {
  const tool = Object.entries(binaries).find(([n]) => n === name)?.[1]
  if (!tool)
    throw new Error(
      `Unknown tool "${name}". There are: python, ${Object.keys(binaries).join(', ')}.`,
    )
  const platform = `${process.platform}-${process.arch}`
  const file = Object.entries(tool.files).find(([p]) => p === platform)?.[1]
  if (!file) throw new Error(`tools/binaries.json has no ${name} for ${platform}.`)
  mkdirSync(cache, { recursive: true })
  const program = path.join(cache, name)
  once(
    { what: `${name} ${tool.version}`, program, note: `${program}.sha256`, state: file.sha256 },
    () => {
      const folder = mkdtempSync(path.join(cache, 'download-'))
      try {
        const download = path.join(folder, path.basename(file.url))
        // curl and not fetch(), because curl follows the proxy settings of the machine.
        run('curl', [
          '--fail',
          '--silent',
          '--show-error',
          '--location',
          '--proto',
          '=https',
          '--output',
          download,
          file.url,
        ])
        const got = sha256(download)
        if (got !== file.sha256)
          throw new Error(
            `${file.url}\n  should have SHA-256 ${file.sha256}\n  but has        ${got}`,
          )
        if (download.endsWith('.tar.gz')) run('tar', ['-xzf', download, '-C', folder])
        const found = download.endsWith('.tar.gz') ? find(folder, name) : download
        if (found === undefined) throw new Error(`There is no "${name}" in ${file.url}.`)
        chmodSync(found, 0o755)
        renameSync(found, program)
      } finally {
        rmSync(folder, { recursive: true, force: true })
      }
    },
  )
}

if (isMain(import.meta.url)) {
  const wanted = process.argv.slice(2)
  for (const name of wanted.length > 0 ? wanted : ['python', 'actionlint'])
    if (name === 'python') python()
    else binary(name)
}
