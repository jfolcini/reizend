/** What can be chosen, at the table and on the options page: in both languages, with a line about the choice made. */
import type { Strength } from '../ai/types.ts'
import type { HouseRules } from '../engine/index.ts'
import { Both } from '../ui/both.tsx'
import { type Slotted } from '../ui/component.ts'
import { glossed } from '../ui/gloss.tsx'
import { playsPubRules } from './learn-next.ts'
import { Icon } from './play/icons.tsx'
import { type Settings, setSettings, progress } from './progress.ts'

export interface Choice<V extends string> {
  value: V
  label: string
  /** The same in German, unless it is the same word. */
  de?: string
  /** One line about the chosen option. */
  about: string
}

/** On the options page a choice is a row of the page, at the table a compact block of the form. */
const LOOK = {
  table: { box: 'pl-choose', buttons: 'pl-seg' },
  page: { box: 'opt-row', buttons: 'seg' },
} as const
type Look = keyof typeof LOOK

export function Choose<V extends string>({
  title,
  de,
  options,
  value,
  look = 'table',
  change,
}: {
  title: string
  de: string
  options: readonly Choice<V>[]
  value: V
  look?: Look
  /** Not "onChange": that would be a listener on the element. */
  change: (v: V) => void
}) {
  const { box, buttons } = LOOK[look]
  return glossed(
    <fieldset class={box}>
      <legend>
        <Both side en={title} de={de} />
      </legend>
      <div class={`${buttons}${options.length > 4 ? ' two' : ''}`}>
        {options.map((o) => (
          <button
            type="button"
            key={o.value}
            aria-pressed={o.value === value}
            onClick={() => change(o.value)}
          >
            {o.de ? <Both en={o.label} de={o.de} /> : o.label}
          </button>
        ))}
      </div>
      <p aria-live="polite">{options.find((o) => o.value === value)?.about}</p>
    </fieldset>,
  )
}

// -- the two others ------------------------------------------------------------------------------------------

export const STRENGTHS: readonly Choice<Strength>[] = [
  {
    value: 'beginner',
    label: 'Beginners',
    de: 'Anfänger',
    about: 'They go by rules of thumb and count nothing. Good for the first evenings.',
  },
  {
    value: 'club',
    label: 'Club',
    de: 'Verein',
    about: 'They count, know the conventions and still go wrong now and then.',
  },
  {
    value: 'master',
    label: 'Master',
    de: 'Meister',
    about: 'They calculate as far as they can. Do not expect presents.',
  },
]

export const SPEEDS: readonly Choice<Settings['speed']>[] = [
  { value: 'slow', label: 'Slow', de: 'langsam', about: 'Time to say every trick to yourself.' },
  { value: 'normal', label: 'Normal', about: 'A friendly round. Tap the table to hurry them.' },
  {
    value: 'fast',
    label: 'Fast',
    de: 'schnell',
    about: 'As at a table where somebody has to catch the last train.',
  },
]

type Talk = 'all' | 'polite' | 'none'
export const TALK: readonly Choice<Talk>[] = [
  {
    value: 'all',
    label: 'All of it',
    de: 'alle',
    about: 'Sayings now and then, the coarse ones included.',
  },
  {
    value: 'polite',
    label: 'Polite',
    de: 'nur brave',
    about: 'Sayings now and then, without the coarse ones.',
  },
  { value: 'none', label: 'None', de: 'keine', about: 'They only say what the game needs.' },
]
export const talkOf = ({ chatter, coarse }: Settings): Talk =>
  !chatter ? 'none' : coarse ? 'all' : 'polite'
export const setTalk = (t: Talk): void =>
  setSettings({ chatter: t !== 'none', coarse: t === 'all' })

// -- help ----------------------------------------------------------------------------------------------------

export const AUCTIONS: readonly Choice<'skip' | 'bid'>[] = [
  {
    value: 'skip',
    label: 'Skip it',
    de: 'auslassen',
    about:
      'The coach bids for you, puts two cards away and names the game. You play it. Good before level 2.',
  },
  {
    value: 'bid',
    label: 'I bid myself',
    de: 'selbst reizen',
    about: 'You say how far your hand goes, as at a real table.',
  },
]

export const COACHES: readonly Choice<Settings['coach']>[] = [
  {
    value: 'always',
    label: 'Every card',
    de: 'nach jeder Karte',
    about: 'A line after each of your cards.',
  },
  {
    value: 'mistakes',
    label: 'Mistakes',
    de: 'bei Fehlern',
    about: 'Speaks up when a card costs you something.',
  },
  {
    value: 'asked',
    label: 'When asked',
    de: 'auf Nachfrage',
    about: 'Silent until you press Coach. The review comes at the end.',
  },
]

// -- the rules -----------------------------------------------------------------------------------------------

const RULES: readonly Choice<'official' | 'pub'>[] = [
  {
    value: 'official',
    label: 'Tournament',
    de: 'Turnier',
    about: 'By the book: no doubling, and the cards are thrown in when everybody passes.',
  },
  {
    value: 'pub',
    label: 'Pub',
    de: 'Kneipe',
    about: 'With Kontra and Re, and a Ramsch when everybody passes.',
  },
]
const KONTRA: readonly Choice<HouseRules['kontra']>[] = [
  { value: 'off', label: 'Nobody', de: 'niemand', about: 'No doubling at your table.' },
  {
    value: 'bidders',
    label: 'Who has bid',
    de: 'wer gereizt hat',
    about: 'Whoever passed at 18 with the first word has to keep quiet. The usual rule.',
  },
  {
    value: 'anyone',
    label: 'Every defender',
    de: 'beide Gegenspieler',
    about: 'Also after passing at 18.',
  },
]
const ALL_PASS: readonly Choice<HouseRules['ramsch']>[] = [
  { value: 'off', label: 'Throw in', de: 'einpassen', about: 'New cards, the next dealer deals.' },
  {
    value: 'plain',
    label: 'Ramsch',
    about: 'With the ten cards you have. The skat goes to the last trick.',
  },
  {
    value: 'push',
    label: 'Push',
    de: 'Schieben',
    about: 'Schieberamsch: everybody in turn may exchange two cards with the skat first.',
  },
]
const AGREED = {
  kontra: {
    off: 'no Kontra',
    bidders: 'Kontra for whoever has bid',
    anyone: 'Kontra for every defender',
  },
  ramsch: { off: 'thrown in when all pass', plain: 'Ramsch', push: 'Schieberamsch' },
} as const

/** The form at the table keeps the details folded. */
const Folded = ({ pub }: { pub: HouseRules }, { slots }: Slotted) => (
  <details class="pl-fold inner">
    <summary>
      <span>
        <b>
          <Both side en="What your pub has agreed on" de="Hausregeln" />
        </b>
        <small>
          {AGREED.kontra[pub.kontra]}, {AGREED.ramsch[pub.ramsch]}
        </small>
      </span>
      <Icon name="next" />
    </summary>
    {slots.default?.()}
  </details>
)

/** By the book or as in the pub, and what exactly this pub has agreed on. */
export function RulesChoice({ title, look = 'table' }: { title: string; look?: Look }) {
  const p = progress()
  const { pub } = p.settings
  const inPub = playsPubRules(p)
  const agree = (x: Partial<HouseRules>): void => setSettings({ pub: { ...pub, ...x } })
  const details = (
    <>
      <Choose
        title="Who may say Kontra"
        de="wer Kontra sagen darf"
        look={look}
        options={KONTRA}
        value={pub.kontra}
        change={(kontra) => agree({ kontra })}
      />
      <Choose
        title="When everybody passes"
        de="wenn alle passen"
        look={look}
        options={ALL_PASS}
        value={pub.ramsch}
        change={(ramsch) => agree({ ramsch })}
      />
    </>
  )
  return (
    <>
      <Choose
        title={title}
        de="die Regeln"
        look={look}
        options={RULES}
        value={inPub ? 'pub' : 'official'}
        change={(rules) => setSettings({ rules })}
      />
      {inPub && (look === 'page' ? details : <Folded pub={pub}>{details}</Folded>)}
    </>
  )
}
