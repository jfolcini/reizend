/**
 * Fuzzing: changes texts at random and watches which code they reach, so that it finds its way into every branch by itself.
 * What is fuzzed, and what has to be true for every text, is in tests/fuzz/targets.ts.
 *
 *   node scripts/fuzz.ts                       a minute for each target
 *   node scripts/fuzz.ts --seconds=600 markup  ten minutes for one of them
 *   node scripts/fuzz.ts --keep                adds what has reached new code to tests/fuzz/corpus, as little as possible
 *
 * A text that breaks a promise is written to reports/fuzz/<target>/crash-…. Put it into tests/fuzz/corpus/<target> under
 * a name that says what is wrong with it: from then on every test run tries it.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { parseArgs } from 'node:util';
import { build } from 'esbuild';

const root = path.resolve(import.meta.dirname, '..');
const jazzer = path.join(root, 'node_modules/@jazzer.js/core/dist/cli.js');
const corpus = path.join(root, 'tests/fuzz/corpus');
/** Every target has a corpus; tests/fuzz.test.ts sees to that. */
const TARGETS = readdirSync(corpus);

/** One file with all the code of a target: the fuzzer puts its counters into JavaScript only, and only file by file. */
async function bundle(target: string): Promise<string> {
  const outfile = path.join(root, '.cache/fuzz', `${target}.mjs`);
  await build({
    stdin: {
      contents: `import { TARGETS } from './tests/fuzz/targets.ts';
        export const fuzz = (data) => TARGETS[${JSON.stringify(target)}](data.toString('utf8'));`,
      resolveDir: root,
    },
    outfile,
    bundle: true,
    format: 'esm',
    platform: 'node',
    jsx: 'automatic',
    jsxImportSource: 'preact',
    loader: { '.css': 'empty' },
    sourcemap: 'inline',
    logLevel: 'error',
  });
  return outfile;
}

/** Runs the fuzzer in its own process. True if every text has kept the promises. */
function run(file: string, folders: readonly string[], engine: readonly string[]): boolean {
  const args = [jazzer, file, ...folders, '--sync', '-i', '.cache/fuzz', '--', ...engine];
  return spawnSync(process.execPath, args, { cwd: root, stdio: 'inherit' }).status === 0;
}

async function fuzz(target: string, seconds: string, keep: boolean): Promise<boolean> {
  const file = await bundle(target);
  const known = path.join(corpus, target);
  const found = path.join(root, '.cache/fuzz/corpus', target);
  const broken = path.join(root, 'reports/fuzz', target);
  for (const folder of [found, broken]) mkdirSync(folder, { recursive: true });
  const ok = run(
    file,
    [found, known],
    [
      `-max_total_time=${seconds}`,
      `-artifact_prefix=${broken}/`,
      // Five seconds for one text are a bug as well: somebody would sit in front of a dead page.
      '-timeout=5',
      '-max_len=4096',
      '-print_final_stats=1',
    ],
  );
  // Only what reaches another branch. How often a loop has turned is no reason to keep a text for ever.
  return ok && (!keep || run(file, [known, found], ['-merge=1', '-use_counters=0']));
}

const { values, positionals } = parseArgs({
  options: { seconds: { type: 'string', default: '60' }, keep: { type: 'boolean', default: false } },
  allowPositionals: true,
});
const unknown = positionals.filter((t) => !TARGETS.includes(t));
if (unknown.length > 0) throw new Error(`No target ${unknown.join(', ')}. There are ${TARGETS.join(', ')}.`);

const failed: string[] = [];
for (const target of positionals.length > 0 ? positionals : TARGETS) {
  console.log(`\n== ${target}`);
  if (!(await fuzz(target, values.seconds, values.keep))) failed.push(target);
}
if (failed.length > 0) {
  console.error(`\nBroken promises: ${failed.join(', ')}. The texts are in reports/fuzz.`);
  process.exitCode = 1;
}
