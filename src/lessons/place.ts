/**
 * Where a lesson is being read: on a page of its own, or on a screen inside the trainer. Lessons ask here for every
 * address, so that the same text works in both places.
 */
import { type ComponentType, createContext } from 'preact';
import type { LevelId } from '../content/levels.ts';
import { links } from '../ui/links.ts';

/** Section links of a lesson: the anchor, and a label in both languages unless they share the word. */
export type Contents = readonly (readonly [anchor: string, label: string, de?: string])[];

export interface Place {
  /** Address of another lesson; empty if there is none yet. */
  lesson: (id: LevelId) => string;
  /** Address of a screen of the trainer, e.g. "train-karo"; empty if the trainer is not published. */
  trainer: (screen: string) => string;
  /** Address of a section of this lesson. */
  section: (anchor: string) => string;
  /** Goes to a section without leaving a trace in the history. On a page of its own the browser does it by itself. */
  jump?: (anchor: string) => void;
  /** The head of the screen, in place of the bar with the seven suits. */
  Head?: ComponentType<{ contents: Contents }>;
}

export const OWN_PAGE: Place = {
  lesson: (id) => links[id] ?? '',
  trainer: (screen) => (links['index'] ? `${links['index']}#${screen}` : ''),
  section: (anchor) => `#${anchor}`,
};

export const Where = createContext<Place>(OWN_PAGE);
