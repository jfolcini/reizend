/**
 * Reads package-lock.json as if somebody else had written it. npm installs whatever the lockfile says, so an entry
 * that quietly points to another server or another package is the easiest way into this project, and the hardest to see
 * in a change of 2,000 lines.
 *
 *   node scripts/check-lockfile.ts
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const REGISTRY = 'https://registry.npmjs.org/';

export interface Lockfile {
  lockfileVersion?: number;
  packages?: Record<string, LockedPackage>;
}
export interface LockedPackage {
  name?: string;
  version?: string;
  resolved?: string;
  integrity?: string;
  link?: boolean;
  /** Comes inside the tarball of another package and is covered by its checksum. */
  inBundle?: boolean;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

/** What npm calls the file of a package: the scope is only part of the folder. */
const tarball = (name: string, version: string): string =>
  `${REGISTRY}${name}/-/${name.split('/').at(-1)}-${version}.tgz`;

/** Everything in a lockfile that nobody should have to trust. */
export function problems(lock: Lockfile): string[] {
  if (lock.lockfileVersion !== 3) return [`lockfile version ${lock.lockfileVersion}, expected 3`];
  const out: string[] = [];
  for (const [place, p] of Object.entries(lock.packages ?? {})) {
    if (place === '') {
      for (const [name, range] of Object.entries({ ...p.dependencies, ...p.devDependencies }))
        if (!/^\d+\.\d+\.\d+$/.test(range))
          out.push(`package.json asks for ${name} "${range}" instead of one exact version`);
      continue;
    }
    const name = p.name ?? place.split('node_modules/').at(-1) ?? place;
    if (p.inBundle) continue;
    if (p.link) out.push(`${name} is a link to a folder`);
    else if (p.resolved === undefined) out.push(`${name} does not say where it comes from`);
    else if (p.resolved !== tarball(name, p.version ?? ''))
      out.push(`${name}@${p.version} comes from ${p.resolved}`);
    if (!p.link && !/^sha512-[A-Za-z0-9+/]{86}==$/.test(p.integrity ?? ''))
      out.push(`${name} has no SHA-512 checksum`);
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const lock = JSON.parse(
    readFileSync(path.resolve(import.meta.dirname, '..', 'package-lock.json'), 'utf8'),
  ) as Lockfile;
  const found = problems(lock);
  for (const f of found) console.error(f);
  if (found.length === 0)
    console.log(
      `${Object.keys(lock.packages ?? {}).length - 1} packages, all from ${REGISTRY} with a checksum`,
    );
  process.exitCode = found.length === 0 ? 0 : 1;
}
