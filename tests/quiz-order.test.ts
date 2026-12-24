import { expect, it } from 'vitest';
import { answerOrder } from '../src/ui/mixed.ts';

it('leaves rising numbers in order and mixes everything else, always the same way', () => {
  expect(answerOrder('With two. How high?', ['18', '27', '36', '72'])).toEqual([0, 1, 2, 3]);
  expect(answerOrder('How often?', ['*21* points', '*25* points'])).toEqual([0, 1]);
  const options = ['The spade', 'It makes no difference', 'The heart'];
  const first = answerOrder('Which one?', options);
  expect([...first].sort()).toEqual([0, 1, 2]);
  expect(answerOrder('Which one?', options)).toEqual(first);
});

it('spreads the right answers over the places', () => {
  const place = [0, 0, 0];
  for (let i = 0; i < 600; i++) place[answerOrder(`Question number ${i}?`, ['a', 'b', 'c']).indexOf(1)]!++;
  for (const n of place) expect(n).toBeGreaterThan(150);
});
