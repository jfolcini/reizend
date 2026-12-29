/** Building blocks shared by all lessons. Text inside is plain JSX; strings from data go through <T>. */
import '../ui/styles.css'
import { computed, type ShallowRef, shallowRef, type VNodeChild } from 'vue'

import type { CountedThing } from '../content/labels.ts'
import { inlineTitle, LEVELS, type LevelId, level } from '../content/levels.ts'
import { saying } from '../content/sayings.ts'
import type { Word } from '../content/words.ts'
import { parseCards, type Suit } from '../engine/cards.ts'
import { Both, Label, Nth } from '../ui/both.tsx'
import { GermanLetters, Hand } from '../ui/cards.tsx'
import { component, type Slotted, whenDrawn } from '../ui/component.ts'
import { useFocusOn } from '../ui/focus.ts'
import { ControlsOnTop } from '../ui/GameStepper.tsx'
import { GermanWords, Glossed, glossed, LongText, Plain, Scope } from '../ui/gloss.tsx'
import { AnswerMark } from '../ui/mark.tsx'
import { quizOrder } from '../ui/mixed.ts'
import { rich, T } from '../ui/rich.tsx'
import { shared } from '../ui/shared.ts'
import { SpeakButton } from '../ui/speak.tsx'
import { SUIT_PATH } from '../ui/suit-shapes.ts'
import { LevelWords, wordsOf } from './level-words.tsx'
import { type Contents, Where } from './place.ts'

const SUIT_OF_LEVEL: Partial<Record<LevelId, Suit>> = { karo: 0, herz: 1, pik: 2, kreuz: 3 }

export const LevelMark = ({ id }: { id: LevelId }) => {
  const s = SUIT_OF_LEVEL[id]
  if (s === undefined) return <>{level(id).de.charAt(0)}</>
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={SUIT_PATH[s]} />
    </svg>
  )
}

/** Whoever keeps a choice of the reader. Where nobody does, there is no switch for it. */
type Keeper = ((x: boolean) => void) | null
/** Changes the letters on all cards, or shows and hides the German words. The trainer brings its own settings for both. */
export const SetLetters = shared<Keeper>(null)
export const SetGermanWords = shared<Keeper>(null)

/** A choice that is kept in this browser, if it lets us. `yes` and `no` are what is written down. */
function useKept(
  key: string,
  yes: string,
  no: string,
  first: boolean,
): [Readonly<ShallowRef<boolean>>, (x: boolean) => void] {
  const value = shallowRef(first)
  whenDrawn([], () => {
    try {
      const kept = localStorage.getItem(key)
      if (kept === yes || kept === no) value.value = kept === yes
    } catch {
      /* no storage here: the switch still works for this visit */
    }
  })
  const set = (x: boolean): void => {
    value.value = x
    try {
      localStorage.setItem(key, x ? yes : no)
    } catch {
      /* see above */
    }
  }
  return [value, set]
}

/** What a lesson on a page of its own asks and remembers by itself. */
const OwnChoices = component((_props: object, { slots }: Slotted) => {
  const [letters, setLetters] = useKept('reizend-letters', 'de', 'en', false)
  const [words, setWords] = useKept('reizend-words', 'shown', 'hidden', true)
  GermanLetters.share(() => letters.value)
  SetLetters.share(() => setLetters)
  GermanWords.share(() => words.value)
  SetGermanWords.share(() => setWords)
  return () => slots.default?.()
})

interface TwoWaysProps {
  label: string
  /** Its name in German, where the name stands above the switch. */
  de?: string | false
  value: boolean
  set: Keeper
  choices: readonly { is: boolean; text: VNodeChild }[]
}

const TwoWays = ({ label, de, value, set, choices }: TwoWaysProps) =>
  set && (
    <fieldset class="seg two-ways" aria-label={de ? undefined : label}>
      {de && (
        <legend class="cap">
          <Both en={label} de={de} side />
        </legend>
      )}
      {choices.map(({ is, text }) => (
        <button key={String(is)} type="button" aria-pressed={value === is} onClick={() => set(is)}>
          {text}
        </button>
      ))}
    </fieldset>
  )

/** J Q K A or B D K A, for every card on the page. */
export const LettersSwitch = () => (
  <TwoWays
    label="Letters on the cards"
    value={GermanLetters.use()}
    set={SetLetters.use()}
    choices={[
      { is: false, text: 'J Q K A' },
      { is: true, text: 'B D K A' },
    ]}
  />
)

/** The German words in the texts, for whoever knows them by now. At the top of a lesson no sentence introduces it. */
export const WordsSwitch = component(
  (props: { onTop?: boolean }) => () => {
    const { onTop = false } = props
    return (
      <TwoWays
        label="German words in the text"
        de={onTop && 'Deutsche Wörter im Text'}
        value={GermanWords.use()}
        set={SetGermanWords.use()}
        choices={[
          { is: true, text: <Label en="Shown" /> },
          { is: false, text: <Label en="Hidden" /> },
        ]}
      />
    )
  },
  ['onTop'],
)

export interface LessonProps {
  id: LevelId
  /** One or two sentences under the title. */
  lead: VNodeChild
  /** The picture beside the title: something to look at or to try at once. */
  hero: VNodeChild
  toc: Contents
}

/** Which lesson this is and what it contains, for the parts of it. */
const Around = shared<{ id: LevelId; toc: Contents }>({ id: 'karo', toc: [] })

/** The words of the level stand before the beer mat. */
const withWords = (id: LevelId, toc: Contents): Contents =>
  toc.flatMap((entry) =>
    entry[0] === 'mat' && wordsOf(id).length > 0
      ? [['words', 'New words', 'Neue Wörter'], entry]
      : [entry],
  )

export const Lesson = component(
  (props: LessonProps, { slots }: Slotted) => {
    const place = Where.follow()
    const toc = computed(() => withWords(props.id, props.toc))
    ControlsOnTop.share(() => true)
    Around.share(() => ({ id: props.id, toc: toc.value }))
    return () => {
      const { id, lead, hero } = props
      const frame = (
        <Frame id={id} lead={lead} hero={hero} toc={toc.value}>
          {slots.default?.()}
        </Frame>
      )
      return place.value.Head ? frame : <OwnChoices>{frame}</OwnChoices>
    }
  },
  ['id', 'lead', 'hero', 'toc'],
)

/** The bar of a page of its own: home, and the way to all other levels. */
function Bar({ id }: { id: LevelId }) {
  const place = Where.use()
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
  )
}

/** A link to a section of this lesson. */
export function SectionLink({ to }: { to: string }, { slots }: Slotted) {
  const place = Where.use()
  return (
    <a
      href={place.section(to)}
      onClick={(e) => {
        if (!place.jump) return
        e.preventDefault()
        place.jump(to)
      }}
    >
      {slots.default?.()}
    </a>
  )
}

/** A link to a screen of the trainer; plain text as long as there is no trainer. */
export function TrainerLink({ to }: { to: string }, { slots }: Slotted) {
  const href = Where.use().trainer(to)
  return href ? <a href={href}>{slots.default?.()}</a> : <>{slots.default?.()}</>
}

/** A link to another lesson; plain text as long as that one is not published. */
export function LevelLink({ to }: { to: LevelId }, { slots }: Slotted) {
  const href = Where.use().lesson(to)
  return href ? <a href={href}>{slots.default?.()}</a> : <>{slots.default?.()}</>
}

function Frame({ id, lead, hero, toc }: LessonProps, { slots }: Slotted) {
  const l = level(id)
  const { Head } = Where.use()
  return (
    <LongText knows={KNOWN[id]}>
      <div class={`lesson lv-${id}`} id="top">
        {Head ? <Head contents={toc} /> : <Bar id={id} />}
        <Scope class="hero">
          <div class="wrap">
            <div>
              <h1 lang="de">{l.de}</h1>
              <p class="title">
                <Both en={`Level ${l.n} of ${LEVELS.length}: ${inlineTitle(l)}`} de={l.titleDe} />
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
            {!Head && <WordsSwitch onTop />}
          </div>
        </nav>
        {/* inside the trainer the screen around it is the main part already */}
        {Head ? slots.default?.() : <main>{slots.default?.()}</main>}
        <Onward id={id} />
      </div>
    </LongText>
  )
}

/** Level → does its reader know a word from an earlier one? Always the same function, or the text would begin anew. */
const KNOWN = Object.fromEntries(
  LEVELS.map((l) => [l.id, (word: Word) => level(word.level).n < l.n]),
) as Record<LevelId, (word: Word) => boolean>

function Onward({ id }: { id: LevelId }) {
  const l = level(id)
  const next = LEVELS[l.n]
  const place = Where.use()
  // On a page of its own the trainer cannot see that the lesson has been read, so the way there says it.
  const practice = place.trainer(`${place.Head ? 'train' : 'read'}-${id}`)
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
  )
}

const PracticeLevel = ({ n }: { n: number }) => (
  <Both en={`Practice level ${n}`} de={`Stufe ${n} üben`} />
)

/** What the section is about, in the two words that the contents have for it. */
function Topic({ of }: { of: string }) {
  const [, en, de = en] = Around.use().toc.find(([anchor]) => anchor === of) ?? []
  if (!en || !de) return null
  return (
    <p class="topic">
      <Both en={en} de={de} side />
    </p>
  )
}

/** A section with a readable column. Put <Say> right after the paragraph it belongs to. */
export const Section = (
  {
    id,
    title,
  }: {
    id: string
    title: string
  },
  { slots }: Slotted,
) => (
  <Scope as="section" class="sec" id={id}>
    <div class="wrap">
      <div class="col">
        <Topic of={id} />
        <h2>{title}</h2>
        {slots.default?.()}
      </div>
    </div>
  </Scope>
)

/** A figure on the brown table, wider than the text on big screens. */
export const Table = (
  {
    caption,
    wide,
  }: {
    caption?: VNodeChild
    wide?: boolean
  },
  { slots }: Slotted,
) => (
  <Glossed>
    <figure class={wide ? 'wide' : undefined}>
      <div class="table">{slots.default?.()}</div>
      {caption && <figcaption style={{ marginTop: '10px' }}>{caption}</figcaption>}
    </figure>
  </Glossed>
)

/** A German saying from the approved list, on a beer mat. */
export function Say({ id }: { id: string }, { slots }: Slotted) {
  const s = saying(id)
  return (
    <aside class="say">
      <SpeakButton text={s.de} label={`Hear it in German: ${s.de}`} />
      <q lang="de">{s.de}</q>
      <p class="lit">
        <Plain>{s.en}</Plain>
      </p>
      <p class="means">
        <Glossed>{slots.default?.() ?? s.means}</Glossed>
      </p>
      {s.coarse && <p class="coarse">Coarse, and very common.</p>}
    </aside>
  )
}

/** First-person thoughts of a good player. */
export const Think = (
  {
    title = <Both en="How a player thinks" de="So denkt ein Spieler" side />,
  }: {
    title?: VNodeChild
  },
  { slots }: Slotted,
) => (
  <div class="think">
    <h3>{title}</h3>
    <Glossed>{slots.default?.()}</Glossed>
  </div>
)

/** A technique for keeping the state of play in mind. */
export const Keep = ({ title }: { title: string }, { slots }: Slotted) => (
  <div class="keep">
    <h3>{title}</h3>
    <Glossed>{slots.default?.()}</Glossed>
  </div>
)

/** What one says at the table: in German, what it means, how it sounds, and a button that says it. */
export const Sentences = ({
  lines,
}: {
  lines: readonly (readonly [de: string, en: string, sound: string])[]
}) => (
  <table class="facts words">
    <tbody>
      {lines.map(([de, en, sound]) => (
        <tr key={de}>
          <td lang="de">
            <b>{de}</b>
          </td>
          <td>
            {en}
            <small>{sound}</small>
          </td>
          <td class="r">
            <SpeakButton text={de} />
          </td>
        </tr>
      ))}
    </tbody>
  </table>
)

/** Extra material that most readers may skip: closed until somebody wants it. */
export const Fold = (
  {
    title,
  }: {
    title: VNodeChild
  },
  { slots }: Slotted,
) =>
  glossed(
    <details class="fold">
      <summary>{title}</summary>
      <div>{slots.default?.()}</div>
    </details>,
  )

/** A place to stop: what comes next is useful, but not needed yet. */
export function Pause({ id, title }: { id: LevelId; title: string }, { slots }: Slotted) {
  const practice = Where.use().trainer(`train-${id}`)
  return (
    <aside class="pause">
      <h3>{title}</h3>
      <p>
        <Glossed>{slots.default?.()}</Glossed>
      </p>
      {practice && (
        <a class="btn" href={practice}>
          <PracticeLevel n={level(id).n} />
        </a>
      )}
    </aside>
  )
}

export interface MatProps {
  title: string
  en?: string
  sub?: string
  lines: readonly string[]
}

/**
 * The end of a level: the words it has added, then all of it on one beer mat, with its title in English under it. Strings use
 * the tiny markup of <T>.
 */
export const Mat = (props: MatProps) => {
  const { id } = Around.use()
  return (
    <>
      {wordsOf(id).length > 0 && (
        <Section id="words" title="How you say it at the table">
          <LevelWords id={id} />
        </Section>
      )}
      <OnTheMat {...props} />
    </>
  )
}

const OnTheMat = ({ title, en, sub, lines }: MatProps) => (
  <Scope class="matband" id="mat">
    <div class="wrap">
      <div class="mat">
        <h2 lang="de">{title}</h2>
        {en && <p class="mat-en">{en}</p>}
        <p class="sub">
          {sub ??
            'The level on one beer mat. If it does not fit on a beer mat, it is too complicated.'}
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
)

export interface Question {
  q: string
  /** Cards to show above the options, e.g. "CJ H10 HA". */
  cards?: string
  options: string[]
  /** Index of the right option. */
  answer: number
  why: string
}

/** What comes after a round. An exercise in the middle of the page sends its reader on, the quiz at the end to the table. */
export function afterwards(right: number, asked: number, again: boolean, midway: boolean): string {
  if (right === asked) {
    if (again) return 'Now you have all of them.'
    return midway ? 'All right. Read on.' : 'Nothing to add. Go and play.'
  }
  if (right >= asked * 0.7)
    return midway
      ? 'Good enough to read on.'
      : 'Good enough to sit down at a table. The ones you missed will come up there.'
  return midway
    ? 'Read the explanations once more, then try again.'
    : 'Read the beer mat once more, then try again. It is quicker the second time.'
}

interface ScoreProps {
  asked: number
  missed: readonly number[]
  all: readonly number[]
  midway: boolean
  start: (which: readonly number[]) => void
  head: ShallowRef<HTMLParagraphElement | null>
}

/** How a round has gone, and what can be asked again. */
function Score({ asked, missed, all, midway, start, head }: ScoreProps) {
  const right = asked - missed.length
  return (
    <Scope class="quiz">
      <div aria-live="polite">
        <p class="q" ref={head} tabindex={-1}>
          {right} of {asked} right.
        </p>
        <p class="fb">{afterwards(right, asked, asked < all.length, midway)}</p>
      </div>
      <div class="next">
        {missed.length > 0 && right > 0 && (
          <button type="button" class="btn primary" onClick={() => start(missed)}>
            {missed.length === 1 ? (
              <Both en="Ask me that one again" de="Diese Frage noch einmal" />
            ) : (
              <Both
                en={`Ask me those ${missed.length} again`}
                de={`Diese ${missed.length} noch einmal`}
              />
            )}
          </button>
        )}
        <button type="button" class="btn" onClick={() => start(all)}>
          {missed.length > 0 ? <Both en="All again" de="Alle noch einmal" /> : <Label en="Again" />}
        </button>
      </div>
    </Scope>
  )
}

/**
 * Multiple choice, one at a time, with the reason after every answer. Exercises in the middle of a page bring a title
 * of their own; without one it is the quiz at the end.
 */
export const Quiz = component(
  (props: { questions: readonly Question[]; title?: CountedThing }) => {
    const orders = computed(() => quizOrder(props.questions))
    const all = computed(() => props.questions.map((_, k) => k))
    /** What is asked in this round: everything, or only what was missed before. */
    const round = shallowRef<readonly number[]>(all.value)
    const i = shallowRef(0)
    const picked = shallowRef<number | null>(null)
    const missed = shallowRef<readonly number[]>([])
    const isDone = (): boolean => picked.value !== null
    const head = useFocusOn<HTMLParagraphElement>(
      () => `${round.value.join()}/${i.value}`,
      () => true,
      true,
    )
    const onward = useFocusOn<HTMLButtonElement>(() => `${i.value}/${isDone()}`, isDone)
    return () => {
      const { questions, title } = props
      const done = picked.value !== null
      const start = (which: readonly number[]): void => {
        round.value = which
        i.value = 0
        picked.value = null
        missed.value = []
      }
      const n = round.value[i.value]
      if (n === undefined)
        return (
          <Score
            asked={round.value.length}
            missed={missed.value}
            all={all.value}
            midway={!!title}
            start={start}
            head={head}
          />
        )
      const q = questions[n]!
      const pick = (k: number): void => {
        picked.value = k
        if (k !== q.answer) missed.value = [...missed.value, n]
      }
      return (
        <Scope class="quiz" page={`${round.value.join()}/${i.value}`}>
          <p class="count num">
            <Nth what={title ?? 'Question'} n={i.value + 1} of={round.value.length} side />
          </p>
          <p class="q" ref={head} tabindex={-1}>
            {rich(q.q)}
          </p>
          {q.cards && (
            <div class="cards">
              <Hand cards={parseCards(q.cards)} size={66} align="left" />
            </div>
          )}
          <div class="opts">
            {orders.value[n]!.map((k) => {
              const mark = !done
                ? null
                : k === q.answer
                  ? 'right'
                  : k === picked.value
                    ? 'wrong'
                    : null
              return (
                <button
                  type="button"
                  key={`${n}-${k}`}
                  class={`opt${mark ? ` ${mark}` : ''}`}
                  disabled={done}
                  onClick={() => pick(k)}
                >
                  <span>{rich(q.options[k]!)}</span>
                  {mark && <AnswerMark is={mark} />}
                </button>
              )
            })}
          </div>
          <div aria-live="polite">
            {done && (
              <p class="fb">
                <b class={picked.value === q.answer ? '' : 'no'}>
                  <Label en={picked.value === q.answer ? 'Right.' : 'Not quite.'} side />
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
                i.value += 1
                picked.value = null
              }}
            >
              <Label en={i.value + 1 < round.value.length ? 'Next question' : 'See the result'} />
            </button>
          )}
        </Scope>
      )
    }
  },
  ['questions', 'title'],
)
