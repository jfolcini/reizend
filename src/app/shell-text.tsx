/** Text from data files, with the tiny markup of ui/rich.tsx and proper quotation marks. */
import { rich } from '../ui/rich.tsx';

/** Turns typewriter quotes and apostrophes into printed ones. */
export const smart = (s: string): string =>
  s.replace(/"([^"]*)"/g, '“$1”').replace(/(\p{L})'(\p{L})/gu, '$1’$2');

export const text = (s: string) => rich(smart(s));
