/**
 * Dependabot raises the versions of packages and actions, but it cannot read tools/binaries.json and .node-version. This
 * compares them with the newest tags on GitHub and says what is behind. That is a warning, not an error: an old linter is no
 * danger, and a release of yesterday should wait a week anyway. Runs once a week, see .github/workflows/weekly.yml.
 *
 *   node scripts/check-pins.ts
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import binaries from '../tools/binaries.json' with { type: 'json' };

type Version = readonly [number, number, number];

const parse = (text: string): Version | null => {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(text);
  return m && [Number(m[1]), Number(m[2]), Number(m[3])];
};
const compare = (a: Version, b: Version): number => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

/** The highest finished version among the lines of `git ls-remote --tags`. */
export function newest(lines: string, prefix: string): string | null {
  const found = lines
    .split('\n')
    .map((l) => l.split('refs/tags/')[1] ?? '')
    .filter((tag) => tag.startsWith(prefix))
    .map((tag) => parse(tag.slice(prefix.length)))
    .filter((v) => v !== null)
    .sort(compare);
  return found.at(-1)?.join('.') ?? null;
}

function main(): void {
  const node = readFileSync(path.resolve(import.meta.dirname, '../.node-version'), 'utf8').trim();
  const pins = [
    // Within the major version: moving to the next one is a decision, not an update.
    {
      name: 'Node.js (.node-version)',
      version: node,
      tags: `https://github.com/nodejs/node v${parse(node)?.[0]}.`,
    },
    ...Object.entries(binaries).map(([name, b]) => ({ name: `${name} (tools/binaries.json)`, ...b })),
  ];
  for (const { name, version, tags } of pins) {
    const [repository = '', filter = ''] = tags.split(' ');
    const prefix = filter.replace(/\d+\.$/, '');
    const lines = execFileSync('git', ['ls-remote', '--tags', '--refs', repository, `${filter}*`], {
      encoding: 'utf8',
    });
    const latest = newest(lines, prefix);
    if (latest === version) console.log(`${name} ${version} is up to date`);
    // GitHub shows a line that starts like this on the page of the run.
    else console.log(`::warning title=Old pin::${name} is ${version}, the newest release is ${latest}`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
