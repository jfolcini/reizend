/** The memory test: one question on a slip of paper in the middle of the table, then the truth. */
import { useEffect, useRef } from 'preact/hooks';
import { cardText } from '../../engine/index.ts';
import { rich } from '../../ui/rich.tsx';
import type { Table } from './table.ts';

export function Quiz({ table }: { table: Table }) {
  const quiz = table.state.quiz!;
  const { q, picked } = quiz;
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current?.focus({ preventScroll: true }), []);
  return (
    <div class="pl-quiz" ref={box} tabIndex={-1} role="group" aria-label="Memory test">
      <p class="q">{rich(q.text)}</p>
      {picked === null ? (
        <>
          <div class={`pl-answers n${q.options.length}`}>
            {q.options.map((o, i) => (
              <button type="button" key={o.text} class="on-card" onClick={() => table.answer(i)}>
                {o.card === undefined ? o.text : rich(cardText(o.card))}
              </button>
            ))}
          </div>
          <button type="button" class="pl-skip" onClick={() => table.closeQuiz()}>
            Skip
          </button>
        </>
      ) : (
        <div aria-live="polite">
          <p>
            <b class={picked === q.answer ? 'good' : 'bad'}>{picked === q.answer ? 'Right.' : 'No.'}</b>{' '}
            {rich(q.truth)}
          </p>
          <button type="button" class="btn primary" onClick={() => table.closeQuiz()}>
            Play on
          </button>
        </div>
      )}
    </div>
  );
}
