/**
 * The hook for the message of a commit, as in agaric: the first line has to be a Conventional Commit
 * (https://www.conventionalcommits.org), and an empty line has to follow before any text. Merges and `fixup!` pass.
 *
 *   node scripts/conventional-commit.ts <file with the message>
 */
import { readFileSync } from 'node:fs'
import process from 'node:process'

import { isMain } from './is-main.ts'

const TYPES = 'build|chore|ci|docs|feat|fix|perf|refactor|revert|style|test'
const EXEMPT = /^(?:merge\b|(?:amend|fixup|squash)! )/i
const CONVENTIONAL = new RegExp(
  `^(?:${TYPES})(?:\\([\\p{L}\\p{N}_ :,\\-/.#]+\\))?!?: .+(?:\\n(?:\\n|$)|$)`,
  'iu',
)

export function isConventional(written: string): boolean {
  const message = written
    // What git drops itself: the comparison that `commit -v` appends, and comments.
    .replace(/^# -{24} >8 -{24}\n[^]*/m, '')
    .replace(/^#.*\n?/gm, '')
  return EXEMPT.test(message) || CONVENTIONAL.test(message)
}

if (isMain(import.meta.url) && !isConventional(readFileSync(process.argv[2] ?? '', 'utf8'))) {
  console.error(
    'The message should start with "type(scope): what is different", the scope optional,',
  )
  console.error(`and an empty line before any text. Types: ${TYPES.replaceAll('|', ', ')}.`)
  process.exitCode = 1
}
