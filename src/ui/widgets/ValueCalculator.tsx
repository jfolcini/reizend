/** What is this game worth? Choose jacks, game and extras; the count is written on a beer mat, in German and English. */
import { shallowRef } from 'vue'

import {
  type Card,
  type Contract,
  contract,
  GAME_NAME,
  GAME_NAME_DE,
  type Game,
  GRAND,
  gameValue,
  germanNumber,
  matadors,
  type Outcome,
  parseCards,
  SUITS,
  type Suit,
} from '../../engine/index.ts'
import { Both } from '../both.tsx'
import { PlayingCard, SuitIcon } from '../cards.tsx'
import { component } from '../component.ts'
import { glossed } from '../gloss.tsx'
import { rich } from '../rich.tsx'
import { SpeakButton } from '../speak.tsx'

interface ChantLine {
  /** "Mit zwei", "Spiel drei", "mal Herz zehn" */
  de: string
  en: string
  /** Running count after this step; for the last line the base value. */
  n: number
}

export interface Chant {
  lines: ChantLine[]
  value: number
  /** The whole count as one German sentence, with every number spelled out. */
  spoken: string
}

const JACK_NAMES = ['♣J', '♠J', '♥J', '♦J']

/** The running count exactly as it is said aloud. `cards` are all cards of the declarer that matter (jacks and trumps). */
export function chant(cards: readonly Card[], c: Contract, outcome: Outcome = {}): Chant {
  const v = gameValue(cards, c, outcome)
  const m = matadors(cards, c.game)
  const jacks = JACK_NAMES.slice(0, m.count).join(' ')
  const more = m.count > 4 ? ' and on into the suit' : ''
  const one = m.with ? 'einem' : 'einen'
  const lines: ChantLine[] = [
    {
      de: `${m.with ? 'Mit' : 'Ohne'} ${m.count === 1 ? one : germanNumber(m.count)}`,
      en: `${m.with ? 'with' : 'without'} ${m.count}: ${m.with ? 'you hold' : 'you are missing'} ${jacks}${more}`,
      n: m.count,
    },
  ]
  const gloss: Record<string, string> = {
    game: 'game: this step comes free',
    hand: 'hand: the skat stays face down',
    Schneider: 'the losing side has 30 points or fewer',
    'Schneider announced': 'and you said so before the first card',
    Schwarz: 'the losing side has no trick at all',
    'Schwarz announced': 'and you said that too',
    open: 'your cards lie face up',
  }
  for (const s of v.steps.slice(1))
    lines.push({
      de: `${s.de} ${germanNumber(s.total)}`,
      en: gloss[s.label] ?? s.label,
      n: s.total,
    })
  lines.push({
    de: `mal ${GAME_NAME_DE[c.game]} ${germanNumber(v.base)}`,
    en: `times ${v.base}, the base value of ${c.game === GRAND ? 'Grand' : GAME_NAME[c.game]}`,
    n: v.base,
  })
  return {
    lines,
    value: v.value,
    spoken: `${lines.map((l) => l.de).join(', ')}: ${germanNumber(v.value)}.`,
  }
}

/** The count as a bill, one line per step. */
const Bill = ({ chant: c }: { chant: Chant }) =>
  glossed(
    <div class="bill on-card">
      <ol>
        {c.lines.map((l, i) => (
          <li key={l.de}>
            <span class="bill-de" lang="de">
              {l.de}
            </span>
            <span class="bill-en">{rich(l.en)}</span>
            <span class="bill-n num">{i === c.lines.length - 1 ? `× ${l.n}` : l.n}</span>
          </li>
        ))}
      </ol>
      <p class="bill-sum">
        <span lang="de">{germanNumber(c.value)}</span>
        <SpeakButton text={c.spoken} label={`Say it in German: ${c.spoken}`} />
        <b class="num">{c.value}</b>
      </p>
    </div>,
  )

const JACKS = parseCards('CJ SJ HJ DJ')
const GAMES: readonly Game[] = [...SUITS, GRAND]
const BASE = [9, 10, 11, 12, 24]

type Extra = 'hand' | 'schneider' | 'schwarz' | 'schneiderAnnounced' | 'schwarzAnnounced' | 'ouvert'
type Chip = readonly [Extra, en: string, de: string]
const ALWAYS: readonly Chip[] = [
  ['hand', 'Hand', 'Hand'],
  ['schneider', 'Schneider', 'Schneider'],
  ['schwarz', 'Schwarz', 'Schwarz'],
]
const HAND_ONLY: readonly Chip[] = [
  ['schneiderAnnounced', 'Schneider announced', 'Schneider angesagt'],
  ['schwarzAnnounced', 'Schwarz announced', 'Schwarz angesagt'],
  ['ouvert', 'open cards', 'ouvert'],
]

/** Switching one extra on or off drags along what cannot exist without it. */
export function toggleExtra(on: ReadonlySet<Extra>, x: Extra): Set<Extra> {
  const next = new Set(on)
  if (next.has(x)) {
    next.delete(x)
    if (x === 'hand') for (const [h] of HAND_ONLY) next.delete(h)
    if (x === 'schneider')
      for (const y of ['schwarz', 'schneiderAnnounced', 'schwarzAnnounced', 'ouvert'] as const)
        next.delete(y)
    if (x === 'schwarz') for (const y of ['schwarzAnnounced', 'ouvert'] as const) next.delete(y)
    if (x === 'schneiderAnnounced')
      for (const y of ['schwarzAnnounced', 'ouvert'] as const) next.delete(y)
    if (x === 'schwarzAnnounced') next.delete('ouvert')
    return next
  }
  next.add(x)
  if (x === 'schwarz') next.add('schneider')
  if (x === 'schneiderAnnounced') next.add('schneider')
  if (x === 'schwarzAnnounced' || x === 'ouvert')
    for (const y of ['schneider', 'schwarz', 'schneiderAnnounced', 'schwarzAnnounced'] as const)
      next.add(y)
  return next
}

export const ValueCalculator = component(
  (props: { game?: Game }) => {
    const held = shallowRef<Card[]>(JACKS.slice(0, 2))
    const game = shallowRef<Game>(props.game ?? 1)
    const on = shallowRef<ReadonlySet<Extra>>(new Set())
    return () => {
      const c = contract(game.value, {
        hand: on.value.has('hand'),
        schneiderAnnounced: on.value.has('schneiderAnnounced'),
        schwarzAnnounced: on.value.has('schwarzAnnounced'),
        ouvert: on.value.has('ouvert'),
      })
      // In a suit game the run could go on into the ace of trumps. Here the ace is the opposite of the last jack, so it never does.
      const ace =
        game.value === GRAND ? [] : held.value.includes(JACKS[3]!) ? [] : [game.value * 8 + 6]
      const cards = [...held.value, ...ace]
      const m = matadors(cards, game.value)
      const bill = chant(cards, c, {
        schneider: on.value.has('schneider'),
        schwarz: on.value.has('schwarz'),
      })
      const chip = ([x, en, de]: Chip) => (
        <button
          type="button"
          key={x}
          aria-pressed={on.value.has(x)}
          onClick={() => {
            on.value = toggleExtra(on.value, x)
          }}
        >
          <Both en={en} de={de} />
        </button>
      )
      return glossed(
        <div class="table calc">
          <p class="calc-top">
            <span id="calc-q">Tap the jacks you hold</span>
            <span class="calc-total num" aria-hidden="true">
              worth <b>{bill.value}</b>
            </span>
          </p>
          <fieldset class="calc-jacks" aria-labelledby="calc-q">
            {JACKS.map((j, i) => (
              <span key={j}>
                <PlayingCard
                  c={j}
                  dim={!held.value.includes(j)}
                  pressed={held.value.includes(j)}
                  onClick={() => {
                    held.value = held.value.includes(j)
                      ? held.value.filter((x) => x !== j)
                      : [...held.value, j]
                  }}
                />
                <span class={`calc-tick num${i < m.count ? '' : ' off'}`} aria-hidden="true">
                  {i < m.count ? i + 1 : ''}
                </span>
              </span>
            ))}
          </fieldset>
          <fieldset class="seg calc-games" aria-label="Game">
            {GAMES.map((g) => (
              <button
                type="button"
                key={g}
                aria-pressed={game.value === g}
                onClick={() => {
                  game.value = g
                }}
              >
                {g !== GRAND && <SuitIcon suit={g as Suit} plain />}
                <Both en={<span class="num">{BASE[g]}</span>} de={GAME_NAME_DE[g]!} />
              </button>
            ))}
          </fieldset>
          <fieldset class="seg" aria-label="Extras">
            {ALWAYS.map(chip)}
            {on.value.has('hand') && HAND_ONLY.map(chip)}
          </fieldset>
          <div aria-live="polite">
            <Bill chant={bill} />
            {m.count === 4 && game.value !== GRAND && (
              <p class="calc-more">
                {m.with
                  ? 'If you hold the ace of trumps as well, it is with five, and so on down the suit.'
                  : 'If the ace of trumps is missing too, it is without five, and so on down the suit.'}
              </p>
            )}
          </div>
        </div>,
      )
    }
  },
  ['game'],
)
