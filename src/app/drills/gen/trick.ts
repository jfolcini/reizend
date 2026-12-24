/** Level 1: tricks to read, taken from the widget of the first lesson and sorted by difficulty. */
import { GRAND, isJack, isTrump } from '../../../engine/index.ts';
import { type TrickQuestion, trickQuestion } from '../../../ui/widgets/WhoTakesIt.tsx';
import { int, stream } from './common.ts';

/** Step 1: suits and single trumps. Step 2: jacks join in. Step 3: several trumps, and Grand. */
export function trickToRead(seed: number, step: number): TrickQuestion {
  const r = stream('who-takes-it', seed);
  for (;;) {
    const q = trickQuestion(int(r, 1, 1e6));
    const trumps = q.cards.filter((c) => isTrump(c, q.game)).length;
    const jacks = q.cards.filter(isJack).length;
    if (step <= 1) {
      if (q.game !== GRAND && jacks === 0 && trumps <= 1) return q;
    } else if (step === 2) {
      if (q.game !== GRAND && jacks >= 1) return q;
    } else if (q.game === GRAND || trumps >= 2) return q;
  }
}
