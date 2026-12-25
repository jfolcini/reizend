/** The questions about one card, dealt and counted out in advance by scripts/deal-drills.ts. */
import firstLead from '../../../data/drills/first-lead.json' with { type: 'json' };
import leadNoTrump from '../../../data/drills/lead-no-trump.json' with { type: 'json' };
import smearOrSave from '../../../data/drills/smear-or-save.json' with { type: 'json' };
import { type CardQuestion, drawn } from './gen/cards.ts';

export type StackId = 'first-lead' | 'smear-or-save' | 'lead-no-trump';

/** How the answers of a step held when every question was counted once more with other random numbers. */
interface Again {
  questions: number;
  /** Layouts per question at least: ten times as many for a Null, and two and a half times as many where it was close. */
  layouts: number;
  /** Questions in which a right card became a wrong one or the other way round, or the best card was no longer right. */
  changed: number;
  /** Questions in which the verdict on any card moved, if only from "right" to "playable". */
  moved: number;
}

export interface Stack {
  about: string;
  /** One entry per step. */
  again: readonly Again[];
  /** The questions of each step, one line of text for each, see `fromLine`. */
  steps: readonly (readonly string[])[];
}

export const STACKS: Readonly<Record<StackId, Stack>> = {
  'first-lead': firstLead,
  'smear-or-save': smearOrSave,
  'lead-no-trump': leadNoTrump,
};

/** Makes the questions of an exercise. The next seed takes the next one from the stack of this step. */
export const fromStack =
  (id: StackId) =>
  (seed: number, step: number): CardQuestion => {
    const { steps } = STACKS[id];
    return drawn(steps[Math.min(step, steps.length) - 1]!, seed);
  };
