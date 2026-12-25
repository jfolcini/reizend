/** What a puzzle has to say after the answer: the verdict, the reasons, and what was hidden. */
import type { ComponentChildren, Ref } from 'preact';
import { useState } from 'preact/hooks';
import { level } from '../content/levels.ts';
import type { Scenario } from '../content/scenario.ts';
import { type GameState, viewOf } from '../engine/index.ts';
import { Say } from '../lessons/kit.tsx';
import { Both, Label } from '../ui/both.tsx';
import { glossed } from '../ui/gloss.tsx';
import { Ask } from './ask.tsx';
import { describePosition } from './describe.ts';
import { levelSteps } from './learn-next.ts';
import { useProgress } from './progress.ts';
import type { Answer, Judged } from './scenario-judge.ts';
import { PickText, plainAnswer, plainPick, twoCards } from './scenario-words.tsx';
import { CONTENT } from './shell.tsx';
import { Icon } from './shell-icons.tsx';
import { LevelMat } from './shell-tally.tsx';
import { text } from './shell-text.tsx';
import type { Verdict } from './train-select.ts';

/** An answer that has been given, and what it was worth. */
export interface Given {
  answer: Answer;
  judged: Judged;
  /** It has earned a stroke on the mat of the level. */
  stroke: boolean;
}

const VERDICT: Record<Verdict, readonly [en: string, de: string]> = {
  best: ['That is the one.', 'Genau richtig.'],
  fine: ['Good enough, but there is better.', 'Geht auch, es gibt Besseres.'],
  bad: ['Not this one.', 'Das nicht.'],
};
const NOT_LIKE_THIS = ['Not like this.', 'So nicht.'] as const;

/** Right or wrong, why, and what would have been better. The keyboard goes on from the heading. */
export function VerdictText({
  s,
  g,
  given: { judged, stroke },
  heading,
}: {
  s: Scenario;
  g: GameState;
  given: Given;
  heading: Ref<HTMLHeadingElement>;
}) {
  const { verdict, why, best } = judged;
  const [en, de] = twoCards(s) && verdict === 'bad' ? NOT_LIKE_THIS : VERDICT[verdict];
  return (
    <>
      {stroke && <Stroke s={s} />}
      <h2 class={`is-${verdict}`} ref={heading} tabIndex={-1}>
        <Both en={en} de={de} side />
      </h2>
      <p>{text(why)}</p>
      {verdict !== 'best' && (
        <p>
          <b>
            <Both en="Better:" de="Besser:" side /> <PickText s={s} o={best} g={g} />
            {/[.?]$/.test(best.pick) ? '' : '.'}
          </b>{' '}
          {text(best.why)}
        </p>
      )}
    </>
  );
}

/** The mat of the level, with one stroke more than before. */
function Stroke({ s }: { s: Scenario }) {
  const steps = levelSteps(s.level, useProgress(), CONTENT);
  const done = steps.filter((x) => x.state === 'done').length;
  return (
    <LevelMat
      id={s.level}
      steps={steps}
      fresh={s.id}
      label={`One more stroke on the mat: ${done} of ${steps.length} in level ${level(s.level).n}.`}
    />
  );
}

/** Everything below the verdict. */
export function Reasons({
  s,
  g,
  given,
  open,
  onOpen,
  onWatch,
  again,
  children,
}: {
  s: Scenario;
  g: GameState;
  given: Given;
  /** Are the other hands on the table? */
  open: boolean;
  onOpen: () => void;
  /** Starts the rest of the deal, if there is one and it is not running. */
  onWatch: (() => void) | null;
  again: () => void;
  /** The takeaway. It comes from outside, so that the scope around knows which words have their German in it. */
  children: ComponentChildren;
}) {
  return (
    <>
      <Others s={s} g={g} judged={given.judged} />
      <Thoughts think={s.think} />
      <p class="keep pz-keep">{children}</p>
      {s.say && <Say id={s.say} />}
      <section class="pz-more">
        <h3>
          <Both en="Look behind the cards" de="In die Karten schauen" side />
        </h3>
        <div class="a-row">
          <button type="button" class="btn" aria-pressed={open} onClick={onOpen}>
            <Label en={open ? 'Hide their cards' : 'Show all cards'} />
          </button>
          {onWatch && (
            <button type="button" class="btn" onClick={onWatch}>
              <Label en="Watch the rest" />
            </button>
          )}
          <a class="btn" href={`#play-${s.id}`}>
            <Label en="Play it out" />
          </a>
          <button type="button" class="btn" onClick={again}>
            <Label en="Solve it again" />
          </button>
        </div>
      </section>
      <Ask key={s.id} facts={() => facts(s, g, given)} />
    </>
  );
}

/** What speaks against the choices the learner did not make. */
function Others({ s, g, judged }: { s: Scenario; g: GameState; judged: Judged }) {
  const rest = s.options.filter((o) => o !== judged.option && o !== judged.best);
  if (!rest.length) return null;
  return glossed(
    <details class="pz-others">
      <summary>
        <Both en="What about the others?" de="Und die anderen?" side />
        <Icon name="next" />
      </summary>
      <dl>
        {rest.map((o) => (
          <div key={o.pick}>
            <dt>
              <PickText s={s} o={o} g={g} />
              {o.verdict !== 'bad' && (
                <span class="pz-tag">
                  {o.verdict === 'best' ? (
                    <Both en="as good" de="genauso gut" side />
                  ) : (
                    <Both en="playable" de="geht auch" side />
                  )}
                </span>
              )}
            </dt>
            <dd>{text(o.why)}</dd>
          </div>
        ))}
      </dl>
    </details>,
  );
}

/** How a good player gets there, one thought at a time, so that the reader can run ahead. */
function Thoughts({ think }: { think: readonly string[] }) {
  const [shown, setShown] = useState(1);
  return (
    <div class="think">
      <h3>
        <Both en="How a player gets there" de="So denkt ein Spieler" side />
      </h3>
      <ol aria-live="polite">
        {think.slice(0, shown).map((t) => (
          <li key={t}>{text(t)}</li>
        ))}
      </ol>
      {shown < think.length && (
        <button type="button" class="btn" onClick={() => setShown(shown + 1)}>
          <Label en="Next thought" />
        </button>
      )}
    </div>
  );
}

/** What Claude gets to know when the learner asks a question of their own. */
function facts(s: Scenario, g: GameState, { answer, judged }: Given): string {
  const how = { best: 'right', fine: 'playable', bad: 'wrong' }[judged.verdict];
  return [
    describePosition(viewOf(g, 0)),
    `The question of the puzzle: ${s.question}`,
    `The learner chose: ${plainAnswer(s, answer, g)} (${how}).`,
    `Best choice: ${plainPick(s, judged.best, g)}. Why: ${judged.best.why}`,
    `Takeaway: ${s.takeaway}`,
  ].join('\n');
}
