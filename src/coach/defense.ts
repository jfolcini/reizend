/** The rules of the defenders, first those about leads. */
import { ANSWERS } from './defenseFollow.ts';
import { LEADS } from './defenseLead.ts';
import type { Maxim } from './maxim.ts';

export const DEFENSE: readonly Maxim[] = [...LEADS, ...ANSWERS];
