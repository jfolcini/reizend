/** Building blocks shared by all lessons. Text inside is plain JSX; strings from data go through <T>. */
import '../ui/styles.css';
import { type ComponentChildren, createContext } from 'preact';
import { useContext, useEffect, useMemo, useState } from 'preact/hooks';
import { saying } from '../content/sayings.ts';
import { type Card, parseCards, type Suit } from '../engine/cards.ts';
import { GermanLetters, Hand, SUIT_PATH } from '../ui/cards.tsx';
import { useFocusOn } from '../ui/focus.ts';
import { ControlsOnTop } from '../ui/GameStepper.tsx';
import { Glossed, Plain, Scope } from '../ui/gloss.tsx';
import { AnswerMark } from '../ui/mark.tsx';
import { quizOrder } from '../ui/mixed.ts';
import { rich, T } from '../ui/rich.tsx';
import { SpeakButton } from '../ui/speak.tsx';
import { inlineTitle, LEVELS, type LevelId, level } from './levels.ts';
import { type Contents, Where } from './place.ts';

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

/** Changes the letters on all cards. The trainer brings its own setting, a page of its own keeps one here. */
export const SetLetters = createContext<(german: boolean) => void>(() => {});
const LETTERS = 'reizend-letters';

/** The letters on all cards of the page. The choice is kept in this browser, if it lets us. */
function useLetters(): [boolean, (german: boolean) => void] {
  const [german, setGerman] = useState(false);
  useEffect(() => {
    try {
      if (localStorage.getItem(LETTERS) === 'de') setGerman(true);
    } catch {
      /* no storage here: the switch still works for this visit */
    }
  }, []);
  const set = (x: boolean): void => {
    setGerman(x);
    try {
      localStorage.setItem(LETTERS, x ? 'de' : 'en');
    } catch {
      /* see above */
    }
  };
  return [german, set];
}

/** J Q K A or B D K A, for every card on the page. */
export function LettersSwitch() {
  const german = useContext(GermanLetters);
  const set = useContext(SetLetters);
  return (
    <fieldset class="seg letters" aria-label="Letters on the cards">
      <button type="button" aria-pressed={!german} onClick={() => set(false)}>
        J Q K A
      </button>
      <button type="button" aria-pressed={german} onClick={() => set(true)}>
        B D K A
      </button>
    </fieldset>
  );
}

export interface LessonProps {
  id: LevelId;
  /** One or two sentences under the title. */
  lead: ComponentChildren;
  /** The picture beside the title: something to look at or to try at once. */
  hero: ComponentChildren;
  toc: Contents;
  children: ComponentChildren;
}

export function Lesson(props: LessonProps) {
  const inTrainer = !!useContext(Where).Head;
  return (
    <ControlsOnTop.Provider value={true}>
      {inTrainer ? (
        <Frame {...props} />
      ) : (
        <OwnLetters>
          <Frame {...props} />
        </OwnLetters>
      )}
    </ControlsOnTop.Provider>
  );
}

function OwnLetters({ children }: { children: ComponentChildren }) {
  const [german, setGerman] = useLetters();
  return (
    <GermanLetters.Provider value={german}>
      <SetLetters.Provider value={setGerman}>{children}</SetLetters.Provider>
    </GermanLetters.Provider>
  );
}

/** The bar of a page of its own: home, and the way to all other levels. */
function Bar({ id }: { id: LevelId }) {
  const place = useContext(Where);
  return (
    <header class="bar">
      <div class="wrap">
        <a class="home" href={place.trainer('path') || '#top'} lang="de">
          Reizend
        </a>
        <nav class="steps" aria-label="Levels">
          {LEVELS.map((x) =>
            place.lesson(x.id) || x.id === id ? (
              <a
                key={x.id}
                href={x.id === id ? '#top' : place.lesson(x.id)}
                aria-current={x.id === id ? 'page' : undefined}
                aria-label={`Level ${x.n}: ${x.de}, ${x.title}`}
                title={`Level ${x.n}: ${x.de}, ${inlineTitle(x)}`}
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
  );
}

/** A link to a section of this lesson. */
export function SectionLink({ to, children }: { to: string; children: ComponentChildren }) {
  const place = useContext(Where);
  return (
    <a
      href={place.section(to)}
      onClick={(e) => {
        if (!place.jump) return;
        e.preventDefault();
        place.jump(to);
      }}
    >
      {children}
    </a>
  );
}

/** A link to a screen of the trainer; plain text as long as there is no trainer. */
export function TrainerLink({ to, children }: { to: string; children: string }) {
  const href = useContext(Where).trainer(to);
  return href ? <a href={href}>{children}</a> : children;
}

/** A link to another lesson; plain text as long as that one is not published. */
export function LevelLink({ to, children }: { to: LevelId; children: string }) {
  const href = useContext(Where).lesson(to);
  return href ? <a href={href}>{children}</a> : children;
}

function Frame({ id, lead, hero, toc, children }: LessonProps) {
  const l = level(id);
  const { Head } = useContext(Where);
  return (
    <div class={`lesson lv-${id}`} id="top">
      {Head ? <Head contents={toc} /> : <Bar id={id} />}
      <Scope class="hero">
        <div class="wrap">
          <div>
            <h1 lang="de">{l.de}</h1>
            <p class="title">
              Level {l.n} of {LEVELS.length}: {inlineTitle(l)}
            </p>
            <p class="lead">{lead}</p>
          </div>
          <div>{hero}</div>
        </div>
      </Scope>
      <nav class="toc" aria-label="Sections">
        <div class="wrap">
          {toc.map(([a, label]) => (
            <SectionLink key={a} to={a}>
              {label}
            </SectionLink>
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
  const place = useContext(Where);
  const practice = place.trainer(`train-${id}`);
  return (
    <footer class="onward" id="onward">
      <div class="wrap">
        <div>
          <h2>Now play it</h2>
          <p>
            {!practice
              ? 'The trainer with drills, puzzles and computer opponents is being built. This page will link to it.'
              : `Reading is a third of it. ${
                  place.Head ? 'The other two are' : 'The trainer has'
                } drills, puzzles and full games for this level, with two computer players and a coach who explains.`}
          </p>
        </div>
        <div class="row">
          {practice && (
            <a class="btn primary" href={practice}>
              Practice level {l.n}
            </a>
          )}
          {next && place.lesson(next.id) && (
            <a class="btn" href={place.lesson(next.id)}>
              Next: {next.de}, {inlineTitle(next)}
            </a>
          )}
        </div>
        <div class="onward-letters">
          <p>Your friends’ cards say B and D where these say J and Q? Change all cards here:</p>
          <LettersSwitch />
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
  <Scope as="section" class="sec" id={id}>
    <div class="wrap">
      <div class="col">
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  </Scope>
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
  <Glossed>
    <figure class={wide ? 'wide' : undefined}>
      <div class="table">{children}</div>
      {caption && <figcaption style={{ marginTop: '10px' }}>{caption}</figcaption>}
    </figure>
  </Glossed>
);

/** A German saying from the approved list, on a beer mat. */
export function Say({ id, children }: { id: string; children?: ComponentChildren }) {
  const s = saying(id);
  return (
    <aside class="say">
      <SpeakButton text={s.de} label={`Hear it in German: ${s.de}`} />
      <q lang="de">{s.de}</q>
      <p class="lit">
        <Plain>{s.en}</Plain>
      </p>
      <p class="means">
        <Glossed>{children ?? s.means}</Glossed>
      </p>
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
    <Glossed>{children}</Glossed>
  </div>
);

/** A technique for keeping the state of play in mind. */
export const Keep = ({ title, children }: { title: string; children: ComponentChildren }) => (
  <div class="keep">
    <h3>{title}</h3>
    <Glossed>{children}</Glossed>
  </div>
);

/** Extra material that most readers may skip: closed until somebody wants it. */
export const Fold = ({ title, children }: { title: string; children: ComponentChildren }) => (
  <details class="fold">
    <summary>{title}</summary>
    <div>
      <Glossed>{children}</Glossed>
    </div>
  </details>
);

/** A place to stop: what comes next is useful, but not needed yet. */
export const Pause = ({
  id,
  title,
  children,
}: {
  id: LevelId;
  title: string;
  children: ComponentChildren;
}) => {
  const practice = useContext(Where).trainer(`train-${id}`);
  return (
    <aside class="pause">
      <h3>{title}</h3>
      <p>
        <Glossed>{children}</Glossed>
      </p>
      {practice && (
        <a class="btn" href={practice}>
          Practice level {level(id).n}
        </a>
      )}
    </aside>
  );
};

/** The whole level on one beer mat, with its title in English under it. Strings use the tiny markup of <T>. */
export const Mat = ({
  title,
  en,
  sub,
  lines,
}: {
  title: string;
  en?: string;
  sub?: string;
  lines: string[];
}) => (
  <Scope class="matband" id="mat">
    <div class="wrap">
      <div class="mat">
        <h2 lang="de">{title}</h2>
        {en && <p class="mat-en">{en}</p>}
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
  </Scope>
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

/**
 * Multiple choice, one at a time, with the reason after every answer. Exercises in the middle of a page bring a title
 * of their own; without one it is the quiz at the end.
 */
export function Quiz({ questions, title }: { questions: readonly Question[]; title?: string }) {
  const orders = useMemo(() => quizOrder(questions), [questions]);
  /** What is asked in this round: everything, or only what was missed before. */
  const [round, setRound] = useState<readonly number[]>(() => questions.map((_, k) => k));
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [missed, setMissed] = useState<readonly number[]>([]);
  const done = picked !== null;
  const head = useFocusOn<HTMLParagraphElement>(`${round.join()}/${i}`, true, true);
  const onward = useFocusOn<HTMLButtonElement>(`${i}/${done}`, done);
  const start = (which: readonly number[]): void => {
    setRound(which);
    setI(0);
    setPicked(null);
    setMissed([]);
  };
  if (i >= round.length) {
    const again = round.length < questions.length;
    const score = round.length - missed.length;
    return (
      <div class="quiz">
        <div aria-live="polite">
          <p class="q" ref={head} tabIndex={-1}>
            {score} of {round.length} right.
          </p>
          <p class="fb">
            {missed.length === 0
              ? again
                ? 'Now you have all of them.'
                : title
                  ? 'All right. Read on.'
                  : 'Nothing to add. Go and play.'
              : score >= round.length * 0.7
                ? title
                  ? 'Good enough to read on.'
                  : 'Good enough to sit down at a table. The ones you missed will come up there.'
                : title
                  ? 'Read the explanations once more, then try again.'
                  : 'Read the beer mat once more, then try again. It is quicker the second time.'}
          </p>
        </div>
        <div class="next">
          {missed.length > 0 && missed.length < round.length && (
            <button type="button" class="btn primary" onClick={() => start(missed)}>
              {missed.length === 1 ? 'Ask me that one again' : `Ask me those ${missed.length} again`}
            </button>
          )}
          <button type="button" class="btn" onClick={() => start(questions.map((_, k) => k))}>
            {missed.length > 0 ? 'All again' : 'Again'}
          </button>
        </div>
      </div>
    );
  }
  const n = round[i]!;
  const q = questions[n]!;
  return (
    <Scope class="quiz" page={`${round.join()}/${i}`}>
      <p class="count num">
        {title ?? 'Question'} {i + 1} of {round.length}
      </p>
      <p class="q" ref={head} tabIndex={-1}>
        {rich(q.q)}
      </p>
      {q.cards && (
        <div class="cards">
          <Hand cards={parseCards(q.cards)} size={66} align="left" />
        </div>
      )}
      <div class="opts">
        {orders[n]!.map((k) => {
          const mark = !done ? null : k === q.answer ? 'right' : k === picked ? 'wrong' : null;
          return (
            <button
              type="button"
              key={`${n}-${k}`}
              class={`opt${mark ? ` ${mark}` : ''}`}
              disabled={done}
              onClick={() => {
                setPicked(k);
                if (k !== q.answer) setMissed([...missed, n]);
              }}
            >
              <span>{rich(q.options[k]!)}</span>
              {mark && <AnswerMark is={mark} />}
            </button>
          );
        })}
      </div>
      <div aria-live="polite">
        {done && (
          <p class="fb">
            <b class={picked === q.answer ? '' : 'no'}>{picked === q.answer ? 'Right.' : 'Not quite.'}</b>{' '}
            {rich(q.why)}
          </p>
        )}
      </div>
      {done && (
        <button
          type="button"
          class="btn primary next"
          ref={onward}
          onClick={() => {
            setI(i + 1);
            setPicked(null);
          }}
        >
          {i + 1 < round.length ? 'Next question' : 'See result'}
        </button>
      )}
    </Scope>
  );
}

export interface PickCardProps {
  /** What the reader should decide. */
  prompt: ComponentChildren;
  hand: string;
  /** Card code → what a good player says about that choice. `best` marks the answer(s), `fine` a card that also works. */
  answers: Record<string, { best?: boolean; fine?: boolean; text: string }>;
  /** Said for any card without an entry. */
  otherwise: string;
  size?: number;
}

/** "What would you play?" – tap a card of the hand and read why (or why not). */
export function PickCard({ prompt, hand, answers, otherwise, size = 66 }: PickCardProps) {
  const cards = parseCards(hand);
  const [c, setC] = useState<Card | null>(null);
  const byCard = new Map(Object.entries(answers).map(([k, v]) => [parseCards(k)[0]!, v]));
  const a: PickCardProps['answers'][string] | null =
    c === null ? null : (byCard.get(c) ?? { text: otherwise });
  // Ten cards in one row leave a thumb 27 pixels on a phone, so big hands lie in two.
  const half = Math.ceil(cards.length / 2);
  const rows = cards.length > 7 ? [cards.slice(0, half), cards.slice(half)] : [cards];
  return (
    <Scope class="quiz">
      <div class="q">{prompt}</div>
      <div class={`cards${rows.length > 1 ? ' two-rows' : ''}`}>
        {rows.map((row, k) => (
          <Hand
            key={k}
            cards={row}
            size={size}
            onPick={setC}
            picked={row.filter((x) => x === c)}
            align="left"
            {...(rows.length > 1
              ? { label: k === 0 ? 'your cards, first row' : 'your cards, second row' }
              : {})}
          />
        ))}
      </div>
      <div aria-live="polite">
        {a ? (
          <p class="fb">
            <b class={a.best ? '' : a.fine ? 'okay' : 'no'}>
              {a.best ? 'Yes.' : a.fine ? 'Playable.' : 'Think again.'}
            </b>{' '}
            {rich(a.text)}
          </p>
        ) : (
          <p class="fb cap">Tap the card you would play.</p>
        )}
      </div>
    </Scope>
  );
}
