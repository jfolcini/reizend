/** The memory test: one question on a slip of paper in the middle of the table, then the truth. */
import { useEffect, useRef } from 'preact/hooks';
import { cardText } from '../../engine/index.ts';
import { Both } from '../../ui/both.tsx';
import { Scope } from '../../ui/gloss.tsx';
import { rich } from '../../ui/rich.tsx';
import type { Table } from './table.ts';

export function Quiz({ table }: { table: Table }) {
  const quiz = table.state.quiz!;
  const { q, picked } = quiz;
  const box = useRef<HTMLDivElement>(null);
  // The buttons go when one of them has been pressed, and the reading goes on in the box.
  useEffect(() => box.current?.focus({ preventScroll: true }), [picked]);
  return (
    <div class="pl-quiz" ref={box} tabIndex={-1} role="group" aria-label="Memory test">
      <Scope as="p" class="q">
        {rich(q.text)}
      </Scope>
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
            <Both side en="Skip" de="weiter" />
          </button>
        </>
      ) : (
        <div>
          <Scope as="p">
            <b class={picked === q.answer ? 'good' : 'bad'}>
              <Both
                side
                en={picked === q.answer ? 'Right.' : 'No.'}
                de={picked === q.answer ? 'Richtig.' : 'Nein.'}
              />
            </b>{' '}
            {rich(q.truth)}
          </Scope>
          <button type="button" class="btn primary" onClick={() => table.closeQuiz()}>
            <Both side en="Play on" de="weiterspielen" />
          </button>
        </div>
      )}
    </div>
  );
}
