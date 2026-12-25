import type { ComponentType } from 'preact';
import type { LevelId } from '../../lessons/levels.ts';
import { type DrillId, INFO } from './info.ts';
import type { DrillProps } from './run.ts';
import { IsItWatertight, WhichGame } from './screens/grand.tsx';
import { HowHigh, NumbersByEar, WhatIsItWorth, WithOrWithout } from './screens/herz.tsx';
import { AddPoints, WhatMayYouPlay, WhoTakesTheTrick } from './screens/karo.tsx';
import { FirstLead, SmearOrSave, WhoHasNoneLeft } from './screens/kontra.tsx';
import { PlanFor61, RunningCount, TrumpCountdown } from './screens/kreuz.tsx';
import { LastThree, RebuildTheHand, WhatTheBidGivesAway } from './screens/ouvert.tsx';
import { IsItAGame, WhatToPutAway } from './screens/pik.tsx';
import { KontraOrNot, WhichCardIsTheDanger } from './screens/ramsch.tsx';

export interface Drill {
  id: string;
  level: LevelId;
  /** Sentence case, two to five words. */
  title: string;
  /** What it trains, one line. */
  blurb: string;
  Component: ComponentType<DrillProps>;
}

const SCREENS: Record<DrillId, ComponentType<DrillProps>> = {
  'who-takes-it': WhoTakesTheTrick,
  'legal-cards': WhatMayYouPlay,
  'add-points': AddPoints,
  matadors: WithOrWithout,
  'game-value': WhatIsItWorth,
  'spoken-bids': NumbersByEar,
  'how-high': HowHigh,
  'is-it-a-game': IsItAGame,
  'what-to-put-away': WhatToPutAway,
  'trump-countdown': TrumpCountdown,
  'running-points': RunningCount,
  'plan-61': PlanFor61,
  'first-lead': FirstLead,
  'smear-or-save': SmearOrSave,
  'who-is-void': WhoHasNoneLeft,
  'grand-or-suit': WhichGame,
  watertight: IsItWatertight,
  'stops-at': WhatTheBidGivesAway,
  'rebuild-the-hand': RebuildTheHand,
  'last-three': LastThree,
  'kontra-or-not': KontraOrNot,
  'which-card-is-the-danger': WhichCardIsTheDanger,
};

/** Endless exercises, in course order. */
export const DRILLS: readonly Drill[] = INFO.map((d) => ({ ...d, Component: SCREENS[d.id] }));
