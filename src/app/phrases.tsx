/** The phrasebook: what they say at the table, the vocabulary, the numbers of the auction, a few sentences. */
import './phrases.css';
import type { ComponentChildren } from 'preact';
import { useRef, useState } from 'preact/hooks';
import {
  BID_MEANS,
  SENTENCES,
  type Sentence,
  SOUNDS,
  TERM_GROUPS,
  TERMS,
  type Term,
} from '../content/glossary.ts';
import { type Cue, SAYINGS, type Saying } from '../content/sayings.ts';
import { BIDS, germanNumber, spokenBid } from '../engine/index.ts';
import { SpeakButton } from '../ui/speak.tsx';
import { DRILLS } from './drills/index.tsx';
import { OptionsLink } from './shell.tsx';
import { Icon } from './shell-icons.tsx';
import type { Part } from './shell-route.ts';
import { text } from './shell-text.tsx';

export type SayGroup = 'table' | 'auction' | 'naming' | 'alone' | 'defense' | 'result' | 'pub';
export const SAY_GROUPS: readonly { id: SayGroup; title: string; short: string }[] = [
  { id: 'table', title: 'Dealing, waiting, wondering', short: 'Dealing' },
  { id: 'auction', title: 'Bidding and the skat', short: 'Bidding' },
  { id: 'naming', title: 'Naming the game', short: 'Naming the game' },
  { id: 'alone', title: 'Playing alone', short: 'Playing alone' },
  { id: 'defense', title: 'Defending', short: 'Defending' },
  { id: 'result', title: 'The result', short: 'The result' },
  { id: 'pub', title: 'Kontra, Re and Ramsch', short: 'Kontra, Ramsch' },
];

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
};
/** Where the first cue would put a saying in the wrong drawer, or where it has none. */
const BY_ID: Readonly<Record<string, SayGroup>> = {
  'grand-aesse': 'defense',
  'neun-aufmachen': 'defense',
  'langsam-lang': 'defense',
  waldfee: 'table',
};
export const groupOf = (s: Saying): SayGroup => BY_ID[s.id] ?? (s.cues[0] ? BY_CUE[s.cues[0]] : 'table');

const UMLAUT: Record<string, string> = { ä: 'ae', ö: 'oe', ü: 'ue' };

/** Every word of the query has to appear somewhere: "hören", "hoeren" and "horen" all find "hören". */
export function matches(query: string, ...fields: (string | undefined)[]): boolean {
  const lower = (s: string): string => s.toLowerCase().replace(/ß/g, 'ss').replace(/\*/g, '');
  const written = lower(fields.filter(Boolean).join(' '));
  const spelled = written.replace(/[äöü]/g, (c) => UMLAUT[c]!);
  const bare = written.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return lower(query)
    .split(/\s+/)
    .every((w) => written.includes(w) || spelled.includes(w) || bare.includes(w));
}

const HEAD: Record<Part, { de: string; en: string }> = {
  sayings: { de: 'Sprüche', en: 'What they say at the table, and what they mean by it' },
  words: { de: 'Wörter', en: 'The words of the game, literally where that helps' },
  numbers: { de: 'Zahlen', en: 'The auction as you will hear it' },
  sentences: { de: 'Sätze', en: 'Enough German for one evening' },
};
const TABS: readonly [Part, string][] = [
  ['sayings', 'Sayings'],
  ['words', 'Words'],
  ['numbers', 'Numbers'],
  ['sentences', 'Sentences'],
];

/** The last search and filter stay while the app is open. */
let lastQuery = '';
type Kind = 'all' | 'advice' | 'music';
let lastKind: Kind = 'all';

export function PhrasesScreen({ part }: { part: Part }) {
  const [q, setQ] = useState(lastQuery);
  const input = useRef<HTMLInputElement>(null);
  const change = (x: string): void => {
    lastQuery = x;
    setQ(x);
  };
  const h = HEAD[part];
  return (
    <div class="phr">
      <div class="phr-top">
        <header class="field-head">
          <h1 lang="de">{h.de}</h1>
          <p>{h.en}</p>
          <OptionsLink />
        </header>
        <div class="phr-search">
          <Icon name="search" />
          <input
            id="phrase-search"
            ref={input}
            type="search"
            value={q}
            onInput={(e) => change(e.currentTarget.value)}
            placeholder="German or English"
            aria-label="Search sayings, words, numbers and sentences"
            autocomplete="off"
            autocapitalize="off"
            spellcheck={false}
          />
          {q && (
            <button
              type="button"
              class="iconbtn"
              aria-label="Clear the search"
              onClick={() => {
                change('');
                input.current?.focus();
              }}
            >
              <Icon name="close" />
            </button>
          )}
        </div>
      </div>
      <nav class="phr-tabs" aria-label="Parts of the phrasebook">
        {TABS.map(([id, label]) => (
          <a
            key={id}
            href={id === 'sayings' ? '#phrases' : `#phrases-${id}`}
            aria-current={id === part && !q.trim() ? 'page' : undefined}
            onClick={() => change('')}
          >
            {label}
          </a>
        ))}
      </nav>
      <div class="a-sheet">
        {q.trim() ? (
          <Found q={q.trim()} />
        ) : part === 'sayings' ? (
          <Sayings />
        ) : part === 'words' ? (
          <Words />
        ) : part === 'numbers' ? (
          <Numbers />
        ) : (
          <Sentences />
        )}
      </div>
    </div>
  );
}

function SayingItem({ s }: { s: Saying }) {
  return (
    <li class="ph">
      <SpeakButton text={s.de} label={`Hear it in German: ${s.de}`} />
      <q lang="de">{s.de}</q>
      <p class="ph-en">{text(s.en)}</p>
      <p class="ph-note">{text(s.means)}</p>
      <p class="ph-tags">
        <span class={s.advice ? 'is-advice' : 'is-music'}>{s.advice ? 'Real advice' : 'Table music'}</span>
        {s.coarse && <span class="is-coarse">Coarse</span>}
      </p>
    </li>
  );
}

function Sayings() {
  const [kind, setKind] = useState<Kind>(lastKind);
  const root = useRef<HTMLDivElement>(null);
  const pick = (k: Kind): void => {
    lastKind = k;
    setKind(k);
  };
  const shown = SAYINGS.filter((s) => kind === 'all' || s.advice === (kind === 'advice'));
  const advice = SAYINGS.filter((s) => s.advice).length;
  const jump = (id: SayGroup): void => {
    root.current?.querySelector(`[data-group="${id}"]`)?.scrollIntoView({ block: 'start' });
  };
  return (
    <div ref={root}>
      <div class="phr-tools">
        <fieldset class="seg">
          <legend class="vh">Which sayings</legend>
          {(
            [
              ['all', `All ${SAYINGS.length}`],
              ['advice', `Real advice ${advice}`],
              ['music', `Table music ${SAYINGS.length - advice}`],
            ] as [Kind, string][]
          ).map(([k, label]) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => pick(k)}>
              {label}
            </button>
          ))}
        </fieldset>
        <nav class="phr-jump" aria-label="Situations">
          {SAY_GROUPS.map((x) => (
            <button key={x.id} type="button" onClick={() => jump(x.id)}>
              {x.short}
            </button>
          ))}
        </nav>
      </div>
      {SAY_GROUPS.map((x) => {
        const list = shown.filter((s) => groupOf(s) === x.id);
        if (!list.length) return null;
        return (
          <section key={x.id} data-group={x.id}>
            <h2 class="a-h">{x.title}</h2>
            <ul class="phs">
              {list.map((s) => (
                <SayingItem key={s.id} s={s} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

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
      <p class="ph-en">{text(t.en)}</p>
      {t.note && <p class="ph-note">{text(t.note)}</p>}
      {t.lit && <p class="ph-note">Literally: {text(t.lit)}.</p>}
    </li>
  );
}

const Words = () => (
  <>
    {TERM_GROUPS.map((g) => (
      <section key={g.id}>
        <h2 class="a-h">{g.title}</h2>
        <ul class="phs three">
          {TERMS.filter((t) => t.group === g.id).map((t) => (
            <TermItem key={t.de} t={t} />
          ))}
        </ul>
      </section>
    ))}
  </>
);

/** As far as the auction goes on a normal evening. */
const HEARD = BIDS.filter((b) => b <= 72);

function BidRow({ n }: { n: number }) {
  const short = spokenBid(n);
  const full = germanNumber(n);
  return (
    <li class="ph-bid">
      <span class="ph-bid-n num">{n}</span>
      <span class="ph-bid-de" lang="de">
        {short}
        {full !== short && <small>{full}</small>}
        {SOUNDS[short] && <small lang="en">{SOUNDS[short]}</small>}
      </span>
      <span class="ph-bid-is">{BID_MEANS[n] ? text(BID_MEANS[n]!) : ''}</span>
      <SpeakButton text={short} label={`Hear ${n} in German`} />
    </li>
  );
}

function Numbers() {
  const drill = DRILLS.find((d) => d.id === 'spoken-bids');
  const chant = 'Mit zwei, Spiel drei, Hand vier, mal Kreuz zwölf: achtundvierzig.';
  return (
    <>
      <section>
        <h2 class="a-h">One calls, one answers</h2>
        <p class="a-p">
          The caller says a number, the listener says <i lang="de">ja</i> or <i lang="de">weg</i>. The tens
          are mostly dropped, because everybody knows where the auction stands: after <i lang="de">zwanzig</i>{' '}
          come <i lang="de">zwo</i>, <i lang="de">null</i> and <i lang="de">vier</i>. Twenty-two is{' '}
          <i lang="de">zwo</i>, rarely <i lang="de">zwei</i>, which sounds too much like <i lang="de">drei</i>
          .
        </p>
        {drill && (
          <p class="phr-go">
            <a class="btn" href={`#drill-${drill.id}`}>
              Practice: {drill.title.charAt(0).toLowerCase() + drill.title.slice(1)}
            </a>
          </p>
        )}
      </section>
      <section>
        <h2 class="a-h">The ladder up to 72</h2>
        <p class="a-p">
          On the right: what usually stands behind a number when somebody stops there, with the matadors. “♦
          with/without 1” is diamonds with one or without one. The respelling is rough: “kh” as in Scottish
          loch, “ch” as in huge.
        </p>
        <ol class="ph-bids">
          {HEARD.map((n) => (
            <BidRow key={n} n={n} />
          ))}
        </ol>
      </section>
      <section>
        <h2 class="a-h">The value is a chant</h2>
        <ul class="phs">
          <li class="ph to-say">
            <SpeakButton text={chant} label="Hear the chant" />
            <q lang="de">{chant}</q>
            <p class="ph-en">With two, game three, hand four, times clubs twelve: forty-eight.</p>
            <p class="ph-note">
              A running count. Everything after the jacks adds one, and the last number is multiplied by the
              suit: 4 × 12.
            </p>
          </li>
        </ul>
      </section>
    </>
  );
}

const SentenceItem = ({ s }: { s: Sentence }) => (
  <li class="ph to-say">
    <SpeakButton text={s.de} />
    <q lang="de">{s.de}</q>
    <p class="ph-en">{s.en}</p>
    {s.when && <p class="ph-note">{text(s.when)}</p>}
  </li>
);

const Sentences = () => (
  <>
    {SENTENCES.map((g) => (
      <section key={g.title}>
        <h2 class="a-h">{g.title}</h2>
        <ul class="phs">
          {g.list.map((s) => (
            <SentenceItem key={s.de} s={s} />
          ))}
        </ul>
      </section>
    ))}
  </>
);

function Found({ q }: { q: string }) {
  const sayings = SAYINGS.filter((s) => matches(q, s.de, s.en, s.means));
  const terms = TERMS.filter((t) => matches(q, t.de, t.also, t.en, t.note, t.lit));
  const bids = HEARD.filter((n) => matches(q, String(n), spokenBid(n), germanNumber(n)));
  const sentences = SENTENCES.flatMap((g) => g.list).filter((s) => matches(q, s.de, s.en, s.when));
  const total = sayings.length + terms.length + bids.length + sentences.length;
  const part = (title: string, n: number, body: ComponentChildren): ComponentChildren =>
    n > 0 && (
      <section>
        <h2 class="a-h">{title}</h2>
        {body}
      </section>
    );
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
  );
}
