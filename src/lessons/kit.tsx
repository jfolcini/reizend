/** Building blocks shared by all lessons. Text inside is plain JSX; strings from data go through <T>. */
import '../ui/base.css';
import './kit.css';
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { saying } from '../content/sayings.ts';
import { type Card, parseCards, type Suit } from '../engine/cards.ts';
import { Hand, SUIT_PATH } from '../ui/cards.tsx';
import { links } from '../ui/links.ts';
import { answerOrder } from '../ui/mixed.ts';
import { rich, T } from '../ui/rich.tsx';
import { SpeakButton } from '../ui/speak.tsx';
import { inlineTitle, LEVELS, type LevelId, level } from './levels.ts';

const SUIT_OF_LEVEL: Partial<Record<LevelId, Suit>> = { karo: 0, herz: 1, pik: 2, kreuz: 3 };

export const LevelMark = ({ id }: { id: LevelId }) => {
  const s = SUIT_OF_LEVEL[id];
  if (s === undefined) return <>{level(id).de.charAt(0)}</>;
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={SUIT_PATH[s]} />
    </svg>
  );
};

export interface LessonProps {
  id: LevelId;
  /** One or two sentences under the title. */
  lead: ComponentChildren;
  /** The picture beside the title: something to look at or to try at once. */
  hero: ComponentChildren;
  /** Section links: [anchor, label]. */
  toc: [string, string][];
  children: ComponentChildren;
}

export function Lesson({ id, lead, hero, toc, children }: LessonProps) {
  const l = level(id);
  return (
    <div class={`lv-${id}`} id="top">
      <header class="bar">
        <div class="wrap">
          <a class="home" href={links.index || '#top'} lang="de">
            Reizend
          </a>
          <nav class="steps" aria-label="Levels">
            {LEVELS.map((x) =>
              links[x.id] || x.id === id ? (
                <a
                  key={x.id}
                  href={x.id === id ? '#top' : links[x.id]}
                  aria-current={x.id === id ? 'page' : undefined}
                  aria-label={`Level ${x.n}: ${x.de}, ${x.title}`}
                >
                  <LevelMark id={x.id} />
                </a>
              ) : (
                <span key={x.id} title={`Level ${x.n}: ${x.de}, not published yet`}>
                  <LevelMark id={x.id} />
                </span>
              ),
            )}
          </nav>
        </div>
      </header>
      <div class="hero">
        <div class="wrap">
          <div>
            <h1 lang="de">{l.de}</h1>
            <p class="title">
              Level {l.n} of 7: {inlineTitle(l)}
            </p>
            <p class="lead">{lead}</p>
          </div>
          <div>{hero}</div>
        </div>
      </div>
      <nav class="toc" aria-label="Sections">
        <div class="wrap">
          {toc.map(([a, label]) => (
            <a key={a} href={`#${a}`}>
              {label}
            </a>
          ))}
        </div>
      </nav>
      <main>{children}</main>
      <Onward id={id} />
    </div>
  );
}

function Onward({ id }: { id: LevelId }) {
  const l = level(id);
  const next = LEVELS[l.n];
  return (
    <footer class="onward">
      <div class="wrap">
        <div>
          <h2>Now play it</h2>
          <p>
            {links.index
              ? 'Reading is a third of it. The trainer has drills, puzzles and full games for this level, with two computer players and a coach who explains.'
              : 'The trainer with drills, puzzles and computer opponents is being built. This page will link to it.'}
          </p>
        </div>
        <div class="row">
          {links.index && (
            <a class="btn primary" href={`${links.index}#train-${id}`}>
              Practice level {l.n}
            </a>
          )}
          {next && links[next.id] && (
            <a class="btn" href={links[next.id]}>
              Next: {next.de}, {inlineTitle(next)}
            </a>
          )}
        </div>
      </div>
    </footer>
  );
}

/** A section with a readable column. Put <Say> right after the paragraph it belongs to. */
export const Section = ({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ComponentChildren;
}) => (
  <section class="sec" id={id}>
    <div class="wrap">
      <div class="col">
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  </section>
);

/** A figure on the brown table, wider than the text on big screens. */
export const Table = ({
  children,
  caption,
  wide,
}: {
  children: ComponentChildren;
  caption?: ComponentChildren;
  wide?: boolean;
}) => (
  <figure class={wide ? 'wide' : undefined}>
    <div class="table">{children}</div>
    {caption && <figcaption style={{ marginTop: '10px' }}>{caption}</figcaption>}
  </figure>
);

/** A German saying from the approved list, on a beer mat. */
export function Say({ id, children }: { id: string; children?: ComponentChildren }) {
  const s = saying(id);
  return (
    <aside class="say">
      <SpeakButton text={s.de} label={`Hear it in German: ${s.de}`} />
      <q lang="de">{s.de}</q>
      <p class="lit">{s.en}</p>
      <p class="means">{children ?? s.means}</p>
      {s.coarse && <p class="coarse">Coarse, and very common.</p>}
    </aside>
  );
}

/** First-person thoughts of a good player. */
export const Think = ({
  title = 'How a player thinks',
  children,
}: {
  title?: string;
  children: ComponentChildren;
}) => (
  <div class="think">
    <h3>{title}</h3>
    {children}
  </div>
);

/** A technique for keeping the state of play in mind. */
export const Keep = ({ title, children }: { title: string; children: ComponentChildren }) => (
  <div class="keep">
    <h3>{title}</h3>
    {children}
  </div>
);

/** The whole level on one beer mat. Strings use the tiny markup of <T>. */
export const Mat = ({ title, sub, lines }: { title: string; sub?: string; lines: string[] }) => (
  <div class="matband" id="mat">
    <div class="wrap">
      <div class="mat">
        <h2 lang="de">{title}</h2>
        <p class="sub">
          {sub ?? 'The level on one beer mat. If it does not fit on a beer mat, it is too complicated.'}
        </p>
        <ul>
          {lines.map((x) => (
            <li key={x}>
              <T>{x}</T>
            </li>
          ))}
        </ul>
      </div>
    </div>
  </div>
);

export interface Question {
  q: string;
  /** Cards to show above the options, e.g. "CJ H10 HA". */
  cards?: string;
  options: string[];
  /** Index of the right option. */
  answer: number;
  why: string;
}

/** Multiple choice, one at a time, with the reason after every answer. */
export function Quiz({ questions, title = 'Question' }: { questions: readonly Question[]; title?: string }) {
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  if (i >= questions.length)
    return (
      <div class="quiz" aria-live="polite">
        <p class="q">
          {score} of {questions.length} right.
        </p>
        <p class="fb">
          {score === questions.length
            ? 'Nothing to add. Go and play.'
            : score >= questions.length * 0.7
              ? 'Good enough to sit down at a table. The ones you missed will come up there.'
              : 'Read the beer mat once more, then try again. It is quicker the second time.'}
        </p>
        <button
          type="button"
          class="btn next"
          onClick={() => {
            setI(0);
            setPicked(null);
            setScore(0);
          }}
        >
          Again
        </button>
      </div>
    );
  const q = questions[i]!;
  const done = picked !== null;
  return (
    <div class="quiz">
      <p class="count num">
        {title} {i + 1} of {questions.length}
      </p>
      <p class="q">{rich(q.q)}</p>
      {q.cards && (
        <div class="cards">
          <Hand cards={parseCards(q.cards)} size={66} align="left" />
        </div>
      )}
      <div class="opts">
        {answerOrder(q.q, q.options).map((k) => (
          <button
            type="button"
            key={`${i}-${k}`}
            class={`opt${done && k === q.answer ? ' right' : ''}${done && k === picked && k !== q.answer ? ' wrong' : ''}`}
            disabled={done}
            onClick={() => {
              setPicked(k);
              if (k === q.answer) setScore(score + 1);
            }}
          >
            <span>{rich(q.options[k]!)}</span>
          </button>
        ))}
      </div>
      <div aria-live="polite">
        {done && (
          <>
            <p class="fb">
              <b class={picked === q.answer ? '' : 'no'}>{picked === q.answer ? 'Right.' : 'Not quite.'}</b>{' '}
              {rich(q.why)}
            </p>
            <button
              type="button"
              class="btn primary next"
              onClick={() => {
                setI(i + 1);
                setPicked(null);
              }}
            >
              {i + 1 < questions.length ? 'Next question' : 'See result'}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export interface PickCardProps {
  /** What the reader should decide. */
  prompt: ComponentChildren;
  hand: string;
  /** Card code → what a good player says about that choice. `best` marks the answer(s). */
  answers: Record<string, { best?: boolean; text: string }>;
  /** Said for any card without an entry. */
  otherwise: string;
  size?: number;
}

/** "What would you play?" – tap a card of the hand and read why (or why not). */
export function PickCard({ prompt, hand, answers, otherwise, size = 66 }: PickCardProps) {
  const cards = parseCards(hand);
  const [c, setC] = useState<Card | null>(null);
  const byCard = new Map(Object.entries(answers).map(([k, v]) => [parseCards(k)[0]!, v]));
  const a = c === null ? null : (byCard.get(c) ?? { text: otherwise });
  return (
    <div class="quiz">
      <div class="q">{prompt}</div>
      <div class="cards">
        <Hand cards={cards} size={size} onPick={setC} picked={c === null ? [] : [c]} align="left" />
      </div>
      <div aria-live="polite">
        {a ? (
          <p class="fb">
            <b class={a.best ? '' : 'no'}>{a.best ? 'Yes.' : 'Think again.'}</b> {rich(a.text)}
          </p>
        ) : (
          <p class="fb cap">Tap the card you would play.</p>
        )}
      </div>
    </div>
  );
}
