import type { Scenario } from '../scenario.ts';
import { GRAND_SCENARIOS } from './grand.ts';
import { HERZ_SCENARIOS } from './herz.ts';
import { KARO_SCENARIOS } from './karo.ts';
import { KONTRA_SCENARIOS } from './kontra.ts';
import { KREUZ_SCENARIOS } from './kreuz.ts';
import { OUVERT_SCENARIOS } from './ouvert.ts';
import { PIK_SCENARIOS } from './pik.ts';
import { RAMSCH_SCENARIOS } from './ramsch.ts';

/** All puzzles in course order. */
export const SCENARIOS: readonly Scenario[] = [
  ...KARO_SCENARIOS,
  ...HERZ_SCENARIOS,
  ...PIK_SCENARIOS,
  ...KREUZ_SCENARIOS,
  ...KONTRA_SCENARIOS,
  ...GRAND_SCENARIOS,
  ...OUVERT_SCENARIOS,
  ...RAMSCH_SCENARIOS,
];
