/** Before the cards are dealt: who sits there, what kind of cards you want, how much help. */
import type { ComponentChildren } from 'preact'
import { useState } from 'preact/hooks'

import { Both } from '../../ui/both.tsx'
import { isWide } from '../../ui/wide.ts'
import { AUCTIONS, type Choice, Choose, COACHES, RulesChoice, STRENGTHS } from '../choose.tsx'
import { skipsAuction, strengthOf } from '../learn-next.ts'
import { setSettings, useProgress } from '../progress.ts'
import { readDealNumber } from './deal-number.ts'
import { Portrait } from './Face.tsx'
import { Icon } from './icons.tsx'
import { PEOPLE, type Regular } from './people.ts'
import type { Wish } from './state.ts'
import type { Table } from './table.ts'

const CARDS: Choice<Wish>[] = [
  {
    value: 'any',
    label: 'Any',
    de: 'egal',
    about: 'As they come. One deal in three is usually yours.',
  },
  {
    value: 'alone',
    label: 'Alone',
    de: 'allein',
    about: 'Dealt until you hold the best hand at the table.',
  },
  {
    value: 'defend',
    label: 'Defend',
    de: 'Gegenspiel',
    about: 'Dealt until somebody else has the better hand.',
  },
  { value: 'grand', label: 'Grand', about: 'Dealt until your best game is a Grand.' },
  { value: 'null', label: 'Null', about: 'Dealt until your best game is a Null.' },
  {
    value: 'kontra',
    label: 'Kontra',
    about: 'Dealt until somebody else plays and you have to think about a Kontra.',
  },
  {
    value: 'ramsch',
    label: 'Ramsch',
    about: 'Dealt until nobody wants to play: everybody for himself.',
  },
]
export type Aid = 'shown' | 'hidden' | 'test'
export const AIDS: Choice<Aid>[] = [
  {
    value: 'shown',
    label: 'Shown',
    de: 'offen',
    about: 'Trumps, points, aces and tens, and who is out of a suit: counted for you.',
  },
  {
    value: 'hidden',
    label: 'Hidden',
    de: 'verdeckt',
    about: 'As at a real table: it is all in your head.',
  },
  {
    value: 'test',
    label: 'Test me',
    de: 'abfragen',
    about: 'Covered. Twice a deal the table asks what you remember.',
  },
]

export const aidOf = (tracker: boolean, test: boolean): Aid =>
  !tracker ? 'hidden' : test ? 'test' : 'shown'
export function setAid(table: Table, a: Aid): void {
  setSettings({ tracker: a !== 'hidden' })
  table.setPrefs({ test: a === 'test' })
}

const SHORT = {
  strength: {
    beginner: 'Against beginners',
    club: 'Against club players',
    master: 'Against masters',
  },
  coach: {
    always: 'coach after every card',
    mistakes: 'coach after mistakes',
    asked: 'coach when asked',
  },
  aid: { shown: 'memory aid shown', hidden: 'no memory aid', test: 'memory test' },
} as const

/** Left open or closed as the learner wants it. On a wide screen there is room for everything. */
let unfolded: boolean | null = null

export function Setup({ table, children }: { table: Table; children?: ComponentChildren }) {
  const p = useProgress()
  const { settings } = p
  const strength = strengthOf(p)
  const { prefs, sheet } = table.state
  const aid = aidOf(settings.tracker, prefs.test)
  const [more, setMore] = useState(() => unfolded ?? isWide())
  const [text, setText] = useState('')
  const typed = readDealNumber(text)
  const start = (): void => {
    void table.next(typed ?? {})
  }
  return (
    <div class="pl-setup">
      <div class="pl-setuptop">
        {([1, 2] as Regular[]).map((s) => (
          <figure key={s}>
            <span class="pl-photo">
              <Portrait seat={s} />
            </span>
            <figcaption>
              <b>{PEOPLE[s].name}</b>
              <span>{PEOPLE[s].about}</span>
            </figcaption>
          </figure>
        ))}
      </div>
      <div class="pl-setupform">
        <div class="pl-setupbody">
          <Choose
            title="Your cards"
            de="deine Karten"
            options={CARDS}
            value={prefs.wish}
            onChange={(wish) => table.setPrefs({ wish })}
          />
          <Choose
            title="The auction"
            de="das Reizen"
            options={AUCTIONS}
            value={skipsAuction(p) ? 'skip' : 'bid'}
            onChange={(auction) => setSettings({ auction })}
          />
          <RulesChoice title="The rules" />
          {children}
          <details
            class="pl-fold"
            open={more}
            onToggle={(e) => {
              unfolded = e.currentTarget.open
              setMore(unfolded)
            }}
          >
            <summary>
              <span>
                <b>
                  <Both side en="More settings" de="weitere Einstellungen" />
                </b>
                <small>
                  {SHORT.strength[strength]}, {SHORT.coach[settings.coach]}, {SHORT.aid[aid]}
                </small>
              </span>
              <Icon name="next" />
            </summary>
            <Choose
              title="Renate and Jupp play like"
              de="spielen wie"
              options={STRENGTHS}
              value={strength}
              onChange={(x) => setSettings({ strength: x })}
            />
            <Choose
              title="The coach speaks"
              de="der Trainer meldet sich"
              options={COACHES}
              value={settings.coach}
              onChange={(coach) => setSettings({ coach })}
            />
            <Choose
              title="Memory aid"
              de="die Merkhilfe"
              options={AIDS}
              value={aid}
              onChange={(a) => setAid(table, a)}
            />
            <div class="pl-number">
              <label for="pl-deal">
                <Both side en="Deal number" de="Spielnummer" />
              </label>
              <input
                id="pl-deal"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={10}
                autocomplete="off"
                placeholder="any"
                value={text}
                onInput={(e) => setText(e.currentTarget.value.replace(/\D/g, ''))}
                onKeyDown={(e) => e.key === 'Enter' && start()}
              />
              <p>
                {text && !typed
                  ? 'The last digit is the seat: 1 for forehand, 2 for middlehand, 3 for rearhand.'
                  : typed && prefs.wish !== 'any'
                    ? 'The number decides about the cards. What you have asked for above waits until the next deal.'
                    : 'The same number always gives the same cards in the same seat, so friends can play your deal.'}
              </p>
            </div>
          </details>
        </div>
        <div class="pl-setupgo">
          <button type="button" class="pl-big yes full" onClick={start}>
            <b lang="de">Geben</b>
            <span>{sheet.length > 0 ? 'deal the next hand' : 'deal the cards'}</span>
          </button>
        </div>
      </div>
    </div>
  )
}
