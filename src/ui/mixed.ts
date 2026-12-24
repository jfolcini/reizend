/** Answers in an order that looks random and never changes: nobody learns "it is usually the second one". */
import { rng, shuffled } from '../engine/index.ts';

export function mixed(id: string, step: number, n: number): number[] {
  let h = step + 1;
  for (const ch of id) h = (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0;
  return shuffled(
    Array.from({ length: n }, (_, k) => k),
    rng(h),
  );
}

/** Numbers going up are easier to read in order, so those stay as they are. */
export function answerOrder(question: string, options: readonly string[]): number[] {
  const values = options.map((o) => Number.parseFloat(o.replace(/^\*+/, '')));
  if (values.every((v, i) => Number.isFinite(v) && (i === 0 || v > values[i - 1]!)))
    return options.map((_, i) => i);
  return mixed(question, options.length, options.length);
}
