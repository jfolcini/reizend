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
const rising = (options: readonly string[]): boolean => {
  const values = options.map((o) => Number.parseFloat(o.replace(/^\*+/, '')));
  return values.every((v, i) => Number.isFinite(v) && (i === 0 || v > values[i - 1]!));
};

/**
 * The order of the answers for a whole quiz. The right one takes every place about equally often and never the same
 * place twice in a row if that can be helped, so nobody gets through by always tapping the third.
 */
export function quizOrder(
  questions: readonly { q: string; options: readonly string[]; answer: number }[],
): number[][] {
  const used: number[] = [];
  const count = (place: number): number => used[place] ?? 0;
  const take = (place: number): void => {
    used[place] = count(place) + 1;
  };
  // Questions with rising numbers cannot be moved, so the others are arranged around them.
  for (const x of questions) if (rising(x.options)) take(x.answer);
  let last = -1;
  return questions.map(({ q, options, answer }) => {
    if (rising(options)) {
      last = answer;
      return options.map((_, k) => k);
    }
    const order = mixed(q, options.length, options.length);
    const place = [...order].sort(
      (a, b) => count(a) + (a === last ? 1 : 0) - (count(b) + (b === last ? 1 : 0)),
    )[0]!;
    take(place);
    last = place;
    const others = order.filter((k) => k !== answer);
    return [...others.slice(0, place), answer, ...others.slice(place)];
  });
}
