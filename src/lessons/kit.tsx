/** Building blocks shared by all lessons. Text inside is plain JSX; strings from data go through <T>. */
import '../ui/styles.css';
import { type ComponentChildren, createContext } from 'preact';
import { useContext, useEffect, useMemo, useState } from 'preact/hooks';
import type { CountedThing } from '../content/labels.ts';
import { inlineTitle, LEVELS, type LevelId, level } from '../content/levels.ts';
import { saying } from '../content/sayings.ts';
import { type Card, parseCards, type Suit } from '../engine/cards.ts';
import { Both, Label, Nth } from '../ui/both.tsx';
import { GermanLetters, Hand, SUIT_PATH } from '../ui/cards.tsx';
import { useFocusOn } from '../ui/focus.ts';
import { ControlsOnTop } from '../ui/GameStepper.tsx';
import { GermanWords, Glossed, Plain, Scope } from '../ui/gloss.tsx';
import { AnswerMark } from '../ui/mark.tsx';
import { quizOrder } from '../ui/mixed.ts';
import { rich, T } from '../ui/rich.tsx';
import { SpeakButton } from '../ui/speak.tsx';
import { LevelWords, wordsOf } from './level-words.tsx';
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

/** Changes the letters on all cards, or shows and hides the German words. The trainer brings its own settings for both. */
export const SetLetters = createContext<(german: boolean) => void>(() => {});
export const SetGermanWords = createContext<(shown: boolean) => void>(() => {});

/** A choice that is kept in this browser, if it lets us. `yes` and `no` are what is written down. */
function useKept(key: string, yes: string, no: string, first: boolean): [boolean, (x: boolean) => void] {
  const [value, setValue] = useState(first);
  useEffect(() => {
    try {
      const kept = localStorage.getItem(key);
      if (kept === yes || kept === no) setValue(kept === yes);
    } catch {
      /* no storage here: the switch still works for this visit */
    }
  }, [key, yes, no]);
  const set = (x: boolean): void => {
    setValue(x);
    try {
      localStorage.setItem(key, x ? yes : no);
    } catch {
      /* see above */
    }
  };
  return [value, set];
}

/** What a lesson on a page of its own asks and remembers by itself. */
function OwnChoices({ children }: { children: ComponentChildren }) {
  const [letters, setLetters] = useKept('reizend-letters', 'de', 'en', false);
  const [words, setWords] = useKept('reizend-words', 'shown', 'hidden', true);
  return (
    <GermanLetters.Provider value={letters}>
      <SetLetters.Provider value={setLetters}>
        <GermanWords.Provider value={words}>
          <SetGermanWords.Provider value={setWords}>{children}</SetGermanWords.Provider>
        </GermanWords.Provider>
      </SetLetters.Provider>
    </GermanLetters.Provider>
  );
}

interface TwoWaysProps {
  label: string;
  value: boolean;
  set: (x: boolean) => void;
  choices: readonly (readonly [value: boolean, text: ComponentChildren])[];
}

const TwoWays = ({ label, value, set, choices }: TwoWaysProps) => (
  <fieldset class="seg two-ways" aria-label={label}>
    {choices.map(([x, text]) => (
      <button key={String(x)} type="button" aria-pressed={value === x} onClick={() => set(x)}>
        {text}
      </button>
    ))}
  </fieldset>
);

/** J Q K A or B D K A, for every card on the page. */
export const LettersSwitch = () => (
  <TwoWays
    label="Letters on the cards"
    value={useContext(GermanLetters)}
    set={useContext(SetLetters)}
    choices={[
      [false, 'J Q K A'],
      [true, 'B D K A'],
    ]}
  />
);

/** The German words in the texts, for whoever knows them by now. */
export const WordsSwitch = () => (
  <TwoWays
    label="German words in the text"
    value={useContext(GermanWords)}
    set={useContext(SetGermanWords)}
    choices={[
      [true, <Label en="Shown" />],
      [false, <Label en="Hidden" />],
    ]}
  />
);

export interface LessonProps {
  id: LevelId;
  /** One or two sentences under the title. */
  lead: ComponentChildren;
  /** The picture beside the title: something to look at or to try at once. */
  hero: ComponentChildren;
  toc: Contents;
  children: ComponentChildren;
}

/** Which lesson this is and what it contains, for the parts of it. */
const Around = createContext<{ id: LevelId; toc: Contents }>({ id: 'karo', toc: [] });

/** The words of the level stand before the beer mat. */
const withWords = (id: LevelId, toc: Contents): Contents =>
  toc.flatMap((entry) =>
    entry[0] === 'mat' && wordsOf(id).length > 0 ? [['words', 'New words', 'Neue Wörter'], entry] : [entry],
  );

export function Lesson(props: LessonProps) {
  const inTrainer = !!useContext(Where).Head;
  const { id } = props;
  const toc = useMemo(() => withWords(id, props.toc), [id, props.toc]);
  const frame = <Frame {...props} toc={toc} />;
  return (
    <ControlsOnTop.Provider value={true}>
      <Around.Provider value={{ id, toc }}>
        {inTrainer ? frame : <OwnChoices>{frame}</OwnChoices>}
      </Around.Provider>
    </ControlsOnTop.Provider>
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
export function TrainerLink({ to, children }: { to: string; children: ComponentChildren }) {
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
              <Both
                en={`Level ${l.n} of ${LEVELS.length}: ${inlineTitle(l)}`}
                de={`Stufe ${l.n} von ${LEVELS.length}: ${l.titleDe}`}
              />
            </p>
            <p class="lead">{lead}</p>
          </div>
          <div>{hero}</div>
        </div>
      </Scope>
      <nav class="toc" aria-label="Sections">
        <div class="wrap">
          {toc.map(([a, label, de = label]) => (
            <SectionLink key={a} to={a}>
              <Both en={label} de={de} />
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
      <Scope class="wrap">
        <div>
          <h2>
            <Both en="Now play it" de="Jetzt wird gespielt" side />
          </h2>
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
              <PracticeLevel n={l.n} />
            </a>
          )}
          {next && place.lesson(next.id) && (
            <a class="btn" href={place.lesson(next.id)}>
              <Both
                en={`Next: ${next.de}, ${inlineTitle(next)}`}
                de={`Weiter: ${next.de}, ${next.titleDe}`}
              />
            </a>
          )}
        </div>
        <div class="onward-choice">
          <p>Your friends’ cards say B and D where these say J and Q? Change all cards here:</p>
          <LettersSwitch />
        </div>
        <div class="onward-choice">
          <p>The German words in the text can go when you know them. The ones on buttons stay.</p>
          <WordsSwitch />
        </div>
      </Scope>
    </footer>
  );
}

const PracticeLevel = ({ n }: { n: number }) => <Both en={`Practice level ${n}`} de={`Stufe ${n} üben`} />;

/** What the section is about, in the two words that the contents have for it. */
function Topic({ of }: { of: string }) {
  const [, en, de = en] = useContext(Around).toc.find(([anchor]) => anchor === of) ?? [];
  if (!en || !de) return null;
  return (
    <p class="topic">
      <Both en={en} de={de} side />
    </p>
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
        <Topic of={id} />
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
  title = <Both en="How a player thinks" de="So denkt ein Spieler" side />,
  children,
}: {
  title?: ComponentChildren;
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
export const Fold = ({ title, children }: { title: ComponentChildren; children: ComponentChildren }) => (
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
          <PracticeLevel n={level(id).n} />
        </a>
      )}
    </aside>
  );
};

export interface MatProps {
  title: string;
  en?: string;
  sub?: string;
  lines: readonly string[];
}

/**
 * The end of a level: the words it has added, then all of it on one beer mat, with its title in English under it. Strings use
 * the tiny markup of <T>.
 */
export const Mat = (props: MatProps) => {
  const { id } = useContext(Around);
  return (
    <>
      {wordsOf(id).length > 0 && (
        <Section id="words" title="How you say it at the table">
          <LevelWords id={id} />
        </Section>
      )}
      <OnTheMat {...props} />
    </>
  );
};

const OnTheMat = ({ title, en, sub, lines }: MatProps) => (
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
export function Quiz({ questions, title }: { questions: readonly Question[]; title?: CountedThing }) {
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
            <Both
              en={`${score} of ${round.length} right.`}
              de={`${score} von ${round.length} richtig.`}
              side
            />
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
              {missed.length === 1 ? (
                <Both en="Ask me that one again" de="Diese Frage noch einmal" />
              ) : (
                <Both en={`Ask me those ${missed.length} again`} de={`Diese ${missed.length} noch einmal`} />
              )}
            </button>
          )}
          <button type="button" class="btn" onClick={() => start(questions.map((_, k) => k))}>
            {missed.length > 0 ? <Both en="All again" de="Alle noch einmal" /> : <Label en="Again" />}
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
        <Nth what={title ?? 'Question'} n={i + 1} of={round.length} side />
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
            <b class={picked === q.answer ? '' : 'no'}>
              <Label en={picked === q.answer ? 'Right.' : 'Not quite.'} side />
            </b>{' '}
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
          <Label en={i + 1 < round.length ? 'Next question' : 'See the result'} />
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
              <Label en={a.best ? 'Yes.' : a.fine ? 'Playable.' : 'Think again.'} side />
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
