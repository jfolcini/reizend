/** The path: seven beer mats on the table, and one clear suggestion what to do next. */
import { inlineTitle, LEVELS, type Level } from '../lessons/levels.ts';
import { PlayingCard } from '../ui/cards.tsx';
import { type Content, lessonKey, levelSteps, nextStep, type Step } from './learn-next.ts';
import { markDone, type Progress, useProgress } from './progress.ts';
import { CONTENT, OptionsLink } from './shell.tsx';
import { Icon } from './shell-icons.tsx';
import { Coaster, LevelMat } from './shell-tally.tsx';
import { text } from './shell-text.tsx';
import { startOver } from './train-select.ts';

/** Quoted words in the level descriptions are German. */
const german = (s: string) => text(s.replace(/"([^"]+)"/g, '*$1*'));
/** What you can do after a level. */
export const promise = (l: Level) => german(l.promise);

const nothingYet = (p: Progress): boolean =>
  Object.keys(p.done).length +
    Object.keys(p.missed).length +
    Object.keys(p.drills).length +
    p.games.length ===
  0;

export function PathScreen({ content = CONTENT, now = Date.now() }: { content?: Content; now?: number }) {
  const p = useProgress();
  const next = nextStep(p, content, now);
  const first = nothingYet(p);
  const l = LEVELS.find((x) => x.id === next.level)!;
  return (
    <div class="path">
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
            <h2>{next.title}</h2>
            <p>{german(next.text)}</p>
            <a
              class="btn primary"
              href={next.href}
              onClick={() => {
                // Only after the browser has followed the link: marking redraws this card with the next address.
                if (next.kind === 'lesson') setTimeout(() => markDone(lessonKey(next.level)));
                if (next.href === '#mixed') startOver();
              }}
            >
              {next.action}
            </a>
            {next.kind === 'lesson' && l.n === 1 && <span class="path-min">{l.minutes} minutes</span>}
          </Coaster>
        </section>
        {first && (
          <p class="path-legend">
            Seven levels, seven beer mats. Every lesson, game, drill and puzzle you finish is one stroke on
            its mat.
          </p>
        )}
      </div>
      <ol class="path-stops" aria-label="The seven levels">
        {LEVELS.map((x) => (
          <Stop key={x.id} l={x} steps={levelSteps(x.id, p, content)} href={content.links[x.id] ?? ''} />
        ))}
      </ol>
    </div>
  );
}

/** "2 of 6 puzzles, 1 of 3 drills"; before the first stroke just "6 puzzles, 3 drills". */
export function progressText(steps: readonly Step[]): string {
  const begun = steps.some((s) => s.state !== 'new' && s.kind !== 'lesson');
  const part = (kind: Step['kind'], one: string, many: string): string | null => {
    const all = steps.filter((s) => s.kind === kind);
    if (!all.length) return null;
    const done = all.filter((s) => s.state === 'done').length;
    return `${begun ? `${done} of ` : ''}${all.length} ${all.length === 1 ? one : many}`;
  };
  return [
    part('puzzle', 'puzzle', 'puzzles'),
    part('drill', 'drill', 'drills'),
    part('game', 'game', 'games'),
  ]
    .filter(Boolean)
    .join(', ');
}

function Stop({ l, steps, href }: { l: Level; steps: readonly Step[]; href: string }) {
  const done = steps.filter((s) => s.state === 'done').length;
  const missed = steps.filter((s) => s.state === 'missed').length;
  const text = progressText(steps);
  const read = steps.some((s) => s.kind === 'lesson' && s.state === 'done');
  return (
    <li class={`path-stop lv-${l.id}`}>
      <LevelMat
        id={l.id}
        steps={steps}
        label={steps.length ? `${done} of ${steps.length} strokes on the mat` : `Level ${l.n}`}
      />
      <div class="path-text">
        <h2>
          <span lang="de">{l.de}</span>
          <small>
            Level {l.n}: {inlineTitle(l)}
          </small>
        </h2>
        <p>{promise(l)}</p>
        {text && (
          <p class="path-count num">
            {steps.length > 0 && done === steps.length ? `A full mat: ${done} strokes` : text}
            {missed > 0 && `, ${missed} to win back`}
          </p>
        )}
      </div>
      <div class="path-go">
        {href ? (
          <a class="btn" href={href} onClick={() => markDone(lessonKey(l.id))}>
            {read ? 'Read again' : 'Read'}
            <span class="vh"> level {l.n}</span>
          </a>
        ) : (
          <span class="path-soon">Lesson not published yet</span>
        )}
        <a class="btn" href={`#train-${l.id}`}>
          Practice<span class="vh"> level {l.n}</span>
          <Icon name="next" />
        </a>
      </div>
    </li>
  );
}
