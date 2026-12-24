export * from './handcount.ts';
export { SimpleAi } from './simple.ts';
export * from './types.ts';

import { SimpleAi } from './simple.ts';
import type { Ai } from './types.ts';

/** The computer player used by the app. Replaced by the searching player running in a worker. */
export const createAi = (): Ai => new SimpleAi();
