import type { ComponentType } from 'preact';
import type { LevelId } from '../../lessons/levels.ts';

export interface Drill {
  id: string;
  level: LevelId;
  /** Sentence case, two to five words. */
  title: string;
  /** What it trains, one line. */
  blurb: string;
  Component: ComponentType;
}

/** Endless exercises, in course order. */
export const DRILLS: readonly Drill[] = [];
