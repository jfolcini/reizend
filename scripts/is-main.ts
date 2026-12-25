/**
 * Was this file started by hand, or only imported by a test? A checker that takes itself for imported does nothing and
 * reports success, so a path through a link has to lead to the same answer.
 */
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export function isMain(url: string, started = process.argv[1]): boolean {
  return started !== undefined && realpathSync(started) === realpathSync(fileURLToPath(url));
}
