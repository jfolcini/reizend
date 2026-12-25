/** Runs one exercise: questions from seeds, the streak, the difficulty, and the next question ready in advance. */
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { progress, recordDrill } from '../progress.ts';
import { type Climb, climb, firstStep, type Outcome } from './climb.ts';
import type { DrillId } from './info.ts';

/** Every exercise can be started at a given question; used by tests and for looking at one closely. */
export interface DrillProps {
  seed?: number;
  step?: number;
}

export interface Spec<Q, J> {
  id: DrillId;
  /** What makes each step what it is, a few words. */
  steps: readonly string[];
  make: (seed: number, step: number) => Q;
  /** An opinion that takes time to form, usually the computer player's. */
  judge?: (q: Q) => Promise<J>;
  /** Is this worth asking, now that the opinion is known? Only consulted while there is time to look further. */
  worth?: (q: Q, j: J, step: number) => boolean;
  /** How many questions to look at before settling for the last one. */
  tries?: number;
}

interface Item<Q, J> {
  seed: number;
  step: number;
  q: Q;
  judged: J | null;
  wait: Promise<J> | null;
}

export interface Run<Q, J = null> {
  id: DrillId;
  steps: readonly string[];
  /** Number of the question, from 1. Use it as a key: a new question starts with a clean screen. */
  n: number;
  q: Q;
  /** The slow opinion, or null while it is being formed. */
  judged: J | null;
  step: number;
  /** Set for one question after the difficulty changed: +1 harder, -1 easier. */
  moved: number;
  streak: number;
  best: number;
  outcome: Outcome | null;
  answer: (o: Outcome) => void;
  next: () => void;
  /** Goes on at another step, with a new question. */
  jump: (step: number) => void;
}

function create<Q, J>(spec: Spec<Q, J>, seed: number, step: number): Item<Q, J> {
  const q = spec.make(seed, step);
  const item: Item<Q, J> = { seed, step, q, judged: null, wait: null };
  if (spec.judge) {
    item.wait = spec.judge(q);
    void item.wait.then((j) => {
      item.judged = j;
    });
  }
  return item;
}

export function useRun<Q, J = null>(spec: Spec<Q, J>, start: DrillProps = {}): Run<Q, J> {
  const steps = spec.steps.length;
  const [ladder, setLadder] = useState<Climb>(() => ({
    step: Math.min(steps, start.step ?? firstStep(progress().drills[spec.id]?.best ?? 0, steps)),
    run: 0,
    misses: 0,
  }));
  const [n, setN] = useState(1);
  const [streak, setStreak] = useState(0);
  const [best, setBest] = useState(() => progress().drills[spec.id]?.best ?? 0);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [moved, setMoved] = useState(0);
  const [, refresh] = useState(0);

  const now = useRef<Item<Q, J> | null>(null);
  now.current ??= create(spec, start.seed ?? Math.floor(Math.random() * 2 ** 30), ladder.step);
  const ahead = useRef<Item<Q, J> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const alive = useRef(true);
  const item = now.current;

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  // Show the opinion as soon as it is there, unless the question has changed in the meantime. It may have come
  // between rendering and this effect, so ask again in any case.
  useEffect(() => {
    if (!item.wait) return;
    void item.wait.then(() => {
      if (alive.current && now.current === item) refresh((x) => x + 1);
    });
  }, [item]);

  /** Looks for the next question while the feedback is being read. */
  const prepare = useCallback(
    async (seed: number, step: number): Promise<void> => {
      for (let i = 0; i < (spec.tries ?? 3); i++) {
        const found = create(spec, seed + i, step);
        // Something to go on with at once, even if a better one may still turn up.
        ahead.current = found;
        if (!found.wait || !spec.worth) return;
        const j = await found.wait;
        if (!alive.current || ahead.current !== found || spec.worth(found.q, j, step)) return;
      }
    },
    [spec],
  );

  const answer = (o: Outcome): void => {
    if (outcome) return;
    const to = climb(ladder, o, steps);
    const row = o === 'right' ? streak + 1 : o === 'wrong' ? 0 : streak;
    setOutcome(o);
    setMoved(to.step - ladder.step);
    setLadder(to);
    setStreak(row);
    setBest(Math.max(best, row));
    // "Playable" is neither a hit nor a miss, so it leaves no trace in the statistics.
    if (o !== 'close') recordDrill(spec.id, o === 'right', row);
    // Some questions take a phone half a second to find: not while the reason is coming into view.
    timer.current = setTimeout(() => void prepare(item.seed + 1, to.step), 600);
  };

  const next = (): void => {
    if (!outcome) return;
    if (timer.current) clearTimeout(timer.current);
    now.current = ahead.current ?? create(spec, item.seed + 1, ladder.step);
    ahead.current = null;
    setOutcome(null);
    setN(n + 1);
  };

  const jump = (step: number): void => {
    if (step === item.step && !outcome) return;
    if (timer.current) clearTimeout(timer.current);
    now.current = create(spec, item.seed + 1, step);
    ahead.current = null;
    setLadder({ step, run: 0, misses: 0 });
    setOutcome(null);
    setN(n + 1);
  };

  return {
    id: spec.id,
    steps: spec.steps,
    n,
    q: item.q,
    judged: item.judged,
    // While the feedback is shown, the caption still belongs to the question that was answered.
    step: item.step,
    moved: outcome ? moved : 0,
    streak,
    best,
    outcome,
    answer,
    next,
    jump,
  };
}
