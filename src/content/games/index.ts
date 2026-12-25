import type { Walkthrough } from '../walkthrough.ts';
import { FIRST_GAME } from './first-game.ts';
import { GRAND_GAMES } from './grand.ts';
import { HERZ_GAMES } from './herz.ts';
import { KONTRA_GAMES } from './kontra.ts';
import { KREUZ_GAMES } from './kreuz.ts';
import { OUVERT_GAMES } from './ouvert.ts';
import { PIK_GAMES } from './pik.ts';
import { RAMSCH_GAMES } from './ramsch.ts';

/** All annotated games in course order. */
export const GAMES: readonly Walkthrough[] = [
  FIRST_GAME,
  ...HERZ_GAMES,
  ...PIK_GAMES,
  ...KREUZ_GAMES,
  ...KONTRA_GAMES,
  ...GRAND_GAMES,
  ...OUVERT_GAMES,
  ...RAMSCH_GAMES,
];
