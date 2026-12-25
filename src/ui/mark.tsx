/** What became of an answer: a check mark, a cross, or a wave for "playable". So nobody has to tell red from green. */
export type Verdict = 'right' | 'okay' | 'wrong';

const PATH: Record<Verdict, string> = {
  right: 'M4.500 12.800l5 5L19.500 6.500',
  okay: 'M4.500 13.800c2.500-4.300 5-4.300 7.500-1.800s5 2.500 7.500-1.800',
  wrong: 'M6 6l12 12M18 6 6 18',
};
const SAID: Record<Verdict, string> = { right: 'right answer', okay: 'playable', wrong: 'wrong' };

export const AnswerMark = ({ is }: { is: Verdict }) => (
  <svg class={`amark is-${is}`} viewBox="0 0 24 24" role="img" aria-label={SAID[is]}>
    <path d={PATH[is]} />
  </svg>
);
