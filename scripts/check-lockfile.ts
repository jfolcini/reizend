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
/** package.json, as far as it matters here. */
export interface Manifest {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}
export interface LockedPackage extends Manifest {
  name?: string;
  version?: string;
  resolved?: string;
  integrity?: string;
  link?: boolean;
  /** Said to come inside the tarball of another package. If it is not in there, npm fetches it like any other. */
  inBundle?: boolean;
}

/**
 * Entries that would be findings, by their place in the lockfile, with the reason why they may stay. Two kinds need one:
 * an alias, a package in the folder of another name, because the code that imports it does not say what it gets; and a
 * package inside the tarball of another one, because it has no address and no checksum of its own.
 */
const EXCEPTIONS: Readonly<Record<string, string>> = {};

/** What npm calls the file of a package: the scope is only part of the folder. */
const tarball = (name: string, version: string): string =>
  `${REGISTRY}${name}/-/${name.split('/').at(-1)}-${version}.tgz`;

/** Everything in a lockfile that nobody should have to trust. */
export function problems(lock: Lockfile, exceptions = EXCEPTIONS): string[] {
  if (lock.lockfileVersion !== 3) return [`lockfile version ${lock.lockfileVersion}, expected 3`];
  const out: string[] = [];
  for (const [place, p] of Object.entries(lock.packages ?? {})) {
    // The first entry is the project itself, see `wishes`.
    if (place === '') continue;
    const folder = place.split('node_modules/').at(-1) ?? place;
    const name = p.name ?? folder;
    if (!Object.hasOwn(exceptions, place)) {
      if (name !== folder) out.push(`${place} holds another package, ${name}`);
      if (p.inBundle) out.push(`${place} comes inside another package`);
    }
    if (p.inBundle && p.resolved === undefined) continue;
    if (p.link) out.push(`${name} is a link to a folder`);
    else if (p.resolved === undefined) out.push(`${name} does not say where it comes from`);
    else if (p.resolved !== tarball(name, p.version ?? ''))
      out.push(`${name}@${p.version} comes from ${p.resolved}`);
    if (!p.link && !/^sha512-[A-Za-z0-9+/]{86}==$/.test(p.integrity ?? ''))
      out.push(`${name} has no SHA-512 checksum`);
  }
  return out;
}

const asked = (m: Manifest = {}): Record<string, string> => ({ ...m.dependencies, ...m.devDependencies });

/** What package.json asks for has to be one exact version, and the one that the lockfile was made for: npm accepts less. */
export function wishes(manifest: Manifest, lock: Lockfile): string[] {
  const locked = asked(lock.packages?.['']);
  return Object.entries(asked(manifest)).flatMap(([name, version]) => {
    if (!/^\d+\.\d+\.\d+$/.test(version))
      return [`package.json asks for ${name} "${version}" instead of one exact version`];
    if (locked[name] === version) return [];
    return [`package.json asks for ${name} ${version}, the lockfile for ${locked[name] ?? 'nothing'}`];
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const read = (name: string): unknown =>
    JSON.parse(readFileSync(path.resolve(import.meta.dirname, '..', name), 'utf8'));
  const lock = read('package-lock.json') as Lockfile;
  const found = [...wishes(read('package.json') as Manifest, lock), ...problems(lock)];
  for (const f of found) console.error(f);
  if (found.length === 0)
    console.log(
      `${Object.keys(lock.packages ?? {}).length - 1} packages, all from ${REGISTRY} with a checksum`,
    );
  process.exitCode = found.length === 0 ? 0 : 1;
}
