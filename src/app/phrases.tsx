/** The phrasebook: what they say at the table, the vocabulary, the numbers of the auction, a few sentences. */
import './phrases.css'
import { shallowRef, type VNodeChild } from 'vue'

import {
  BID_MEANS,
  SENTENCES,
  type Sentence,
  SOUNDS,
  TERM_GROUPS,
  TERMS,
  type Term,
} from '../content/glossary.ts'
import { LABELS, type LabelText } from '../content/labels.ts'
import { type Cue, SAYINGS, type Saying } from '../content/sayings.ts'
import { BIDS, germanNumber, spokenBid } from '../engine/index.ts'
import { Both, Label } from '../ui/both.tsx'
import { component, type Screen, type Slotted } from '../ui/component.ts'
import { Plain, Scope, textBetween } from '../ui/gloss.tsx'
import { SpeakButton } from '../ui/speak.tsx'
import { DRILLS } from './drills/index.tsx'
import { lower } from './learn-next.ts'
import { CardNames } from './phrases-cards.tsx'
import { Icon } from './shell-icons.tsx'
import { hashOf, PARTS, type Part } from './shell-route.ts'
import { text } from './shell-text.tsx'
import { OptionsLink } from './shell.tsx'

export type SayGroup = 'table' | 'auction' | 'naming' | 'alone' | 'defense' | 'result' | 'pub'
type Named = readonly [en: string, de: string]
export const SAY_GROUPS: readonly { id: SayGroup; title: Named; short?: Named }[] = [
  {
    id: 'table',
    title: ['Dealing, waiting, wondering', 'Geben, warten, staunen'],
    short: ['Dealing', 'Geben'],
  },
  {
    id: 'auction',
    title: ['Bidding and the skat', 'Reizen und Skat'],
    short: ['Bidding', 'Reizen'],
  },
  { id: 'naming', title: ['Naming the game', 'Das Spiel ansagen'] },
  { id: 'alone', title: ['Playing alone', 'Allein spielen'] },
  { id: 'defense', title: ['Defending', 'Gegenspiel'] },
  { id: 'result', title: ['The result', 'Das Ergebnis'] },
  {
    id: 'pub',
    title: ['Kontra, Re and Ramsch', 'Kontra, Re und Ramsch'],
    short: ['Kontra, Ramsch', 'Kontra, Ramsch'],
  },
]

const BY_CUE: Record<Cue, SayGroup> = {
  dealing: 'table',
  slow: 'table',
  'open-bidding': 'auction',
  pass: 'auction',
  'others-bid': 'auction',
  'take-skat': 'auction',
  discard: 'auction',
  'weak-hand': 'auction',
  'strong-hand': 'auction',
  'hand-game': 'naming',
  'game-diamonds': 'naming',
  'game-hearts': 'naming',
  'game-spades': 'naming',
  'game-clubs': 'naming',
  'game-grand': 'naming',
  'game-null': 'naming',
  'game-open': 'naming',
  'draw-trump': 'alone',
  'side-ace': 'alone',
  'king-falls': 'alone',
  'old-man': 'alone',
  'big-trick': 'alone',
  'sure-win': 'alone',
  smear: 'defense',
  'late-big-trick': 'defense',
  'lead-long': 'defense',
  'lead-short': 'defense',
  'second-hand': 'defense',
  'fulls-gone': 'defense',
  tie: 'result',
  schneider: 'result',
  'just-made-it': 'result',
  lost: 'result',
  score: 'result',
  kontra: 'pub',
  re: 'pub',
  ramsch: 'pub',
  'ramsch-trick': 'pub',
  'ramsch-lost': 'pub',
  march: 'pub',
}
/** Where the first cue would put a saying in the wrong drawer, or where it has none. */
const BY_ID: Readonly<Record<string, SayGroup>> = {
  'grand-aesse': 'defense',
  'neun-aufmachen': 'defense',
  'langsam-lang': 'defense',
  waldfee: 'table',
}
export const groupOf = (s: Saying): SayGroup =>
  BY_ID[s.id] ?? (s.cues[0] ? BY_CUE[s.cues[0]] : 'table')

const UMLAUT: Record<string, string> = { ä: 'ae', ö: 'oe', ü: 'ue' }

/** Every word of the query has to appear somewhere: "hören", "hoeren" and "horen" all find "hören". */
export function matches(query: string, ...fields: (string | undefined)[]): boolean {
  const simple = (s: string): string => s.toLowerCase().replace(/ß/g, 'ss').replace(/\*/g, '')
  const written = simple(fields.filter(Boolean).join(' '))
  const spelled = written.replace(/[äöü]/g, (c) => UMLAUT[c]!)
  const bare = written.normalize('NFD').replace(/[\u0300-\u036F]/g, '')
  return simple(query)
    .split(/\s+/)
    .every((w) => written.includes(w) || spelled.includes(w) || bare.includes(w))
}

const HEAD: Record<Part, { de: string; en: string }> = {
  sayings: { de: 'Sprüche', en: 'What they say at the table, and what they mean by it' },
  words: { de: 'Wörter', en: 'The words of the game, literally where that helps' },
  cards: { de: 'Karten', en: 'Suits and ranks, and how a card is called' },
  numbers: { de: 'Zahlen', en: 'The auction as you will hear it' },
  sentences: { de: 'Sätze', en: 'Enough German for one evening' },
}
const TABS: Record<Part, LabelText> = {
  sayings: 'Sayings',
  words: 'Words',
  cards: 'Cards',
  numbers: 'Numbers',
  sentences: 'Sentences',
}

/** The last search and filter stay while the app is open. */
let lastQuery = ''
type Kind = 'all' | 'advice' | 'music'
let lastKind: Kind = 'all'

export const PhrasesScreen = component(
  (props: { part: Part }) => {
    const q = shallowRef(lastQuery)
    const input = shallowRef<HTMLInputElement | null>(null)
    return () => {
      const { part } = props
      const change = (x: string): void => {
        lastQuery = x
        q.value = x
      }
      const h = HEAD[part]
      const Body = BODY[part]
      return (
        <div class="phr">
          <div class="phr-top">
            <header class="field-head">
              <h1 lang="de">{h.de}</h1>
              <Scope as="p">{h.en}</Scope>
              <OptionsLink />
            </header>
            <div class="phr-search">
              <Icon name="search" />
              <input
                id="phrase-search"
                ref={input}
                type="search"
                value={q.value}
                onInput={(e) => change((e.currentTarget as HTMLInputElement).value)}
                placeholder="German or English"
                aria-label="Search sayings, words, numbers and sentences"
                autocomplete="off"
                autocapitalize="off"
                spellcheck={false}
              />
              {q.value && (
                <button
                  type="button"
                  class="iconbtn"
                  aria-label="Clear the search"
                  onClick={() => {
                    change('')
                    input.value?.focus()
                  }}
                >
                  <Icon name="close" />
                </button>
              )}
            </div>
          </div>
          <nav class="phr-tabs" aria-label="Parts of the phrasebook">
            {PARTS.map((id) => (
              <a
                key={id}
                href={hashOf({ at: 'phrases', part: id })}
                aria-current={id === part && !q.value.trim() ? 'page' : undefined}
                onClick={() => change('')}
              >
                <Label en={TABS[id]} />
              </a>
            ))}
          </nav>
          <div class="a-sheet">{q.value.trim() ? <Found q={q.value.trim()} /> : <Body />}</div>
        </div>
      )
    }
  },
  ['part'],
)

/** What an entry means: it stands under its German, so it needs no other. */
const English = (_props: object, { slots }: Slotted) => (
  <p class="ph-en">
    <Plain>{text(textBetween(slots))}</Plain>
  </p>
)

function SayingItem({ s }: { s: Saying }) {
  return (
    <li class="ph">
      <SpeakButton text={s.de} label={`Hear it in German: ${s.de}`} />
      <q lang="de">{s.de}</q>
      <English>{s.en}</English>
      <p class="ph-note">{text(s.means)}</p>
      <p class="ph-tags">
        <span class={s.advice ? 'is-advice' : 'is-music'}>
          {s.advice ? <Both {...ADVICE} side /> : <Both {...MUSIC} side />}
        </span>
        {s.coarse && (
          <span class="is-coarse">
            <Both en="Coarse" de="Derb" side />
          </span>
        )}
      </p>
    </li>
  )
}
const ADVICE = { en: 'Real advice', de: 'Ernst gemeint' }
const MUSIC = { en: 'Table music', de: 'Begleitmusik' }

const Sayings = component(() => {
  const kind = shallowRef<Kind>(lastKind)
  const root = shallowRef<HTMLDivElement | null>(null)
  return () => {
    const pick = (k: Kind): void => {
      lastKind = k
      kind.value = k
    }
    const shown = SAYINGS.filter(
      (s) => kind.value === 'all' || s.advice === (kind.value === 'advice'),
    )
    const advice = SAYINGS.filter((s) => s.advice).length
    const jump = (id: SayGroup): void => {
      root.value?.querySelector(`[data-group="${id}"]`)?.scrollIntoView({ block: 'start' })
    }
    return (
      <div ref={root}>
        <div class="phr-tools">
          <fieldset class="seg">
            <legend class="vh">Which sayings</legend>
            {(
              [
                ['all', { en: 'All', de: 'Alle' }, SAYINGS.length],
                ['advice', ADVICE, advice],
                ['music', MUSIC, SAYINGS.length - advice],
              ] as const
            ).map(([k, { en, de }, n]) => (
              <button key={k} type="button" aria-pressed={kind.value === k} onClick={() => pick(k)}>
                <Both en={`${en} ${n}`} de={de} />
              </button>
            ))}
          </fieldset>
          <nav class="phr-jump" aria-label="Situations">
            {SAY_GROUPS.map(({ id, title, short: [en, de] = title }) => (
              <button key={id} type="button" onClick={() => jump(id)}>
                <Both en={en} de={de} />
              </button>
            ))}
          </nav>
        </div>
        {SAY_GROUPS.map((x) => {
          const list = shown.filter((s) => groupOf(s) === x.id)
          if (list.length === 0) return null
          return (
            <Scope as="section" key={x.id} data-group={x.id}>
              <Head en={x.title[0]} de={x.title[1]} />
              <ul class="phs">
                {list.map((s) => (
                  <SayingItem key={s.id} s={s} />
                ))}
              </ul>
            </Scope>
          )
        })}
      </div>
    )
  }
})

const Head = ({ en, de }: { en: string; de: string }) => (
  <h2 class="a-h">
    <Both en={en} de={de} side />
  </h2>
)

/** What the voice should say for an entry: "mit, ohne" with a pause, never the brackets around it. */
function TermItem({ t }: { t: Term }) {
  return (
    <li class="ph is-term">
      <SpeakButton text={t.de} />
      <p class="ph-de">
        <span lang="de">{t.de}</span>
        {t.also && (
          <small>
            also <span lang="de">{t.also}</span>
          </small>
        )}
      </p>
      <English>{t.en}</English>
      {t.note && <p class="ph-note">{text(t.note)}</p>}
      {t.lit && (
        <p class="ph-note">
          Literally: <Plain>{text(t.lit)}</Plain>.
        </p>
      )}
    </li>
  )
}

const Words = () => (
  <>
    {TERM_GROUPS.map((g) => (
      <Scope as="section" key={g.id}>
        <Head en={g.title} de={g.de} />
        <ul class="phs three">
          {TERMS.filter((t) => t.group === g.id).map((t) => (
            <TermItem key={t.de} t={t} />
          ))}
        </ul>
      </Scope>
    ))}
  </>
)

/** As far as the auction goes on a normal evening. */
const HEARD = BIDS.filter((b) => b <= 72)

function BidRow({ n }: { n: number }) {
  const short = spokenBid(n)
  const full = germanNumber(n)
  return (
    <li class="ph-bid">
      <span class="ph-bid-n num">{n}</span>
      <span class="ph-bid-de" lang="de">
        {short}
        {full !== short && <small>{full}</small>}
        {SOUNDS[short] && <small lang="en">{SOUNDS[short]}</small>}
      </span>
      <span class="ph-bid-is">{BID_MEANS[n] ? text(BID_MEANS[n]) : ''}</span>
      <SpeakButton text={short} label={`Hear ${n} in German`} />
    </li>
  )
}

function Numbers() {
  const drill = DRILLS.find((d) => d.id === 'spoken-bids')
  const chant = 'Mit zwei, Spiel drei, Hand vier, mal Kreuz zwölf: achtundvierzig.'
  return (
    <>
      <Scope as="section">
        <Head en="One calls, one answers" de="Einer sagt, einer hört" />
        <p class="a-p">
          The caller says a number, the listener says <i lang="de">ja</i> or <i lang="de">weg</i>.
          Twenty, thirty and forty are mostly dropped, because everybody knows where the auction
          stands: after <i lang="de">zwanzig</i> come <i lang="de">zwo</i>, <i lang="de">null</i>{' '}
          and <i lang="de">vier</i>. Twenty-two is <i lang="de">zwo</i>, rarely{' '}
          <i lang="de">zwei</i>, which sounds too much like <i lang="de">drei</i>.
        </p>
        {drill && (
          <p class="phr-go">
            <a class="btn" href={`#drill-${drill.id}`}>
              <Both en={`Practice: ${lower(drill.title)}`} de={`Üben: ${drill.titleDe}`} />
            </a>
          </p>
        )}
      </Scope>
      <Scope as="section">
        <Head en="The ladder up to 72" de="Die Reizwerte bis 72" />
        <p class="a-p">
          On the right: what usually stands behind a number when somebody stops there, with the
          matadors. “♦ with/without 1” is diamonds with one or without one. The respelling is rough:
          “kh” as in Scottish loch, “ch” as in huge.
        </p>
        <ol class="ph-bids">
          {HEARD.map((n) => (
            <BidRow key={n} n={n} />
          ))}
        </ol>
      </Scope>
      <Scope as="section">
        <Head en="The value is a chant" de="Den Spielwert ausrechnen" />
        <ul class="phs">
          <li class="ph to-say">
            <SpeakButton text={chant} label="Hear the chant" />
            <q lang="de">{chant}</q>
            <English>With two, game three, hand four, times clubs twelve: forty-eight.</English>
            <p class="ph-note">
              A running count. Everything after the jacks adds one, and the last number is
              multiplied by the suit: 4 × 12.
            </p>
          </li>
        </ul>
      </Scope>
    </>
  )
}

const SentenceItem = ({ s }: { s: Sentence }) => (
  <li class="ph to-say">
    <SpeakButton text={s.de} />
    <q lang="de">{s.de}</q>
    <English>{s.en}</English>
    {s.when && <p class="ph-note">{text(s.when)}</p>}
  </li>
)

const Sentences = () => (
  <>
    {SENTENCES.map((g) => (
      <Scope as="section" key={g.title}>
        <Head en={g.title} de={g.de} />
        <ul class="phs">
          {g.list.map((s) => (
            <SentenceItem key={s.de} s={s} />
          ))}
        </ul>
      </Scope>
    ))}
  </>
)

function Found({ q }: { q: string }) {
  const sayings = SAYINGS.filter((s) => matches(q, s.de, s.en, s.means))
  const terms = TERMS.filter((t) => matches(q, t.de, t.also, t.en, t.note, t.lit))
  const bids = HEARD.filter((n) => matches(q, String(n), spokenBid(n), germanNumber(n)))
  const sentences = SENTENCES.flatMap((g) => g.list).filter((s) => matches(q, s.de, s.en, s.when))
  const total = sayings.length + terms.length + bids.length + sentences.length
  const part = (title: LabelText, n: number, body: VNodeChild): VNodeChild =>
    n > 0 && (
      <Scope as="section">
        <Head en={title} de={LABELS[title]} />
        {body}
      </Scope>
    )
  return (
    <>
      <p class="a-p" aria-live="polite">
        {total === 0
          ? `Nothing with “${q}” in it. Try a shorter piece of the word, in German or English.`
          : `${total} ${total === 1 ? 'entry' : 'entries'} with “${q}”`}
      </p>
      {part(
        'Words',
        terms.length,
        <ul class="phs three">
          {terms.map((t) => (
            <TermItem key={t.de} t={t} />
          ))}
        </ul>,
      )}
      {part(
        'Sayings',
        sayings.length,
        <ul class="phs">
          {sayings.map((s) => (
            <SayingItem key={s.id} s={s} />
          ))}
        </ul>,
      )}
      {part(
        'Numbers',
        bids.length,
        <ol class="ph-bids">
          {bids.map((n) => (
            <BidRow key={n} n={n} />
          ))}
        </ol>,
      )}
      {part(
        'Sentences',
        sentences.length,
        <ul class="phs">
          {sentences.map((s) => (
            <SentenceItem key={s.de} s={s} />
          ))}
        </ul>,
      )}
    </>
  )
}

const BODY: Record<Part, Screen> = {
  sayings: Sayings,
  words: Words,
  cards: CardNames,
  numbers: Numbers,
  sentences: Sentences,
}
