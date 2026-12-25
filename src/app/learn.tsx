/** The path: one beer mat per level on the table, and one clear suggestion what to do next. */
import type { LabelText } from '../content/labels.ts';
import { inlineTitle, LEVELS, type Level } from '../lessons/levels.ts';
import { Both, Label } from '../ui/both.tsx';
import { PlayingCard } from '../ui/cards.tsx';
import { Scope } from '../ui/gloss.tsx';
import { type Content, countWord, lessonHref, levelSteps, nextStep, type Step } from './learn-next.ts';
import { type Progress, useProgress } from './progress.ts';
import { CONTENT, OptionsLink } from './shell.tsx';
import { Icon } from './shell-icons.tsx';
import { Coaster, LevelMat } from './shell-tally.tsx';
import { text } from './shell-text.tsx';
import { startOver } from './train-select.ts';

/** Quoted words in the level descriptions are German. */
const german = (s: string) => text(s.replace(/"([^"]+)"/g, '*$1*'));
/** What you can do after a level. */
export const promise = (l: Level) => german(l.promise);

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

const nothingYet = (p: Progress): boolean =>
  Object.keys(p.done).length +
    Object.keys(p.missed).length +
    Object.keys(p.drills).length +
    Object.keys(p.reading).length +
    p.games.length ===
  0;

export function PathScreen({ content = CONTENT, now = Date.now() }: { content?: Content; now?: number }) {
  const p = useProgress();
  const next = nextStep(p, content, now);
  const first = nothingYet(p);
  const l = LEVELS.find((x) => x.id === next.level)!;
  return (
    <Scope class="path">
      <div class="path-top">
        <header class="path-head">
          <p class="path-brand" lang="de">
            Reizend
          </p>
          <OptionsLink />
          <h1 class={first ? '' : 'known'}>Learn Skat in English, the way your German friends play it</h1>
        </header>
        <section class={`path-next lv-${next.level}`} aria-label="What to do next">
          <div class="path-jacks" aria-hidden="true">
            {[31, 23, 15, 7].map((c) => (
              <PlayingCard key={c} c={c} />
            ))}
          </div>
          <Coaster class="path-nextmat">
            <h2>{next.titleDe ? <Both en={next.title} de={next.titleDe} /> : next.title}</h2>
            <p>{german(next.text)}</p>
            <a
              class="btn primary"
              href={next.href}
              onClick={() => {
                if (next.href === '#mixed') startOver();
              }}
            >
              <Both en={next.action} de={next.actionDe} />
            </a>
            {first && next.kind === 'lesson' && <span class="path-min">{l.minutes} minutes</span>}
          </Coaster>
        </section>
        {first && (
          <p class="path-legend">
            {cap(countWord(LEVELS.length))} levels, {countWord(LEVELS.length)} beer mats. Every lesson, game,
            drill and puzzle you finish is one stroke on its mat.
          </p>
        )}
      </div>
      <ol class="path-stops" aria-label="All levels">
        {LEVELS.map((x) => (
          <Stop key={x.id} l={x} steps={levelSteps(x.id, p, content)} />
        ))}
      </ol>
    </Scope>
  );
}

const COUNTED: readonly (readonly [Step['kind'], en: [string, string], de: [string, string]])[] = [
  ['puzzle', ['puzzle', 'puzzles'], ['Aufgabe', 'Aufgaben']],
  ['drill', ['drill', 'drills'], ['Übung', 'Übungen']],
  ['game', ['game', 'games'], ['Spiel', 'Spiele']],
];

/** "2 of 6 puzzles, 1 of 3 drills"; before the first stroke just "6 puzzles, 3 drills". In both languages. */
export function progressText(steps: readonly Step[]): { en: string; de: string } {
  const begun = steps.some((s) => s.state !== 'new' && s.kind !== 'lesson');
  const parts = COUNTED.flatMap(([kind, en, de]) => {
    const all = steps.filter((s) => s.kind === kind);
    if (!all.length) return [];
    const done = all.filter((s) => s.state === 'done').length;
    const form = all.length === 1 ? 0 : 1;
    return {
      en: `${begun ? `${done} of ` : ''}${all.length} ${en[form]}`,
      de: `${begun ? `${done} von ` : ''}${all.length} ${de[form]}`,
    };
  });
  return { en: parts.map((x) => x.en).join(', '), de: parts.map((x) => x.de).join(', ') };
}

const READ = {
  new: 'Read',
  begun: 'Go on',
  missed: 'Read',
  done: 'Read again',
} as const satisfies Record<Step['state'], LabelText>;

function Stop({ l, steps }: { l: Level; steps: readonly Step[] }) {
  const done = steps.filter((s) => s.state === 'done').length;
  const missed = steps.filter((s) => s.state === 'missed').length;
  const count = progressText(steps);
  const lesson = steps.find((s) => s.kind === 'lesson')?.state ?? 'new';
  return (
    <li class={`path-stop lv-${l.id}`}>
      <LevelMat id={l.id} steps={steps} label={`${done} of ${steps.length} strokes on the mat`} />
      <div class="path-text">
        <h2>
          <span lang="de">{l.de}</span>
          <small>
            <Both en={`Level ${l.n}: ${inlineTitle(l)}`} de={`Stufe ${l.n}: ${l.titleDe}`} />
          </small>
        </h2>
        <p>{promise(l)}</p>
        {count.en && (
          <p class="path-count num">
            {done === steps.length ? (
              <Both en={`A full mat: ${done} strokes`} de={`Der Deckel ist voll: ${done} Striche`} />
            ) : (
              <Both
                en={`${count.en}${missed > 0 ? `, ${missed} to win back` : ''}`}
                de={`${count.de}${missed > 0 ? `, ${missed} zurückzuholen` : ''}`}
              />
            )}
          </p>
        )}
      </div>
      <div class="path-go">
        <a class="btn" href={lessonHref(l.id)}>
          <Label en={READ[lesson]} />
          <span class="vh"> level {l.n}</span>
        </a>
        <a class="btn" href={`#train-${l.id}`}>
          <Label en="Practice" />
          <span class="vh"> level {l.n}</span>
          <Icon name="next" />
        </a>
      </div>
    </li>
  );
}
