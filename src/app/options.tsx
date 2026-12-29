/** Settings in plain words, a clean slate, and where all this comes from. */
import { shallowRef } from 'vue'

import { LABELS } from '../content/labels.ts'
import { parseCards } from '../engine/cards.ts'
import { Both } from '../ui/both.tsx'
import { GermanLetters, Hand } from '../ui/cards.tsx'
import { component, type Slotted, whenDrawn } from '../ui/component.ts'
import { useFocusOn } from '../ui/focus.ts'
import { glossed, Scope } from '../ui/gloss.tsx'
import {
  AUCTIONS,
  Choose,
  COACHES,
  RulesChoice,
  SPEEDS,
  STRENGTHS,
  setTalk,
  TALK,
  talkOf,
} from './choose.tsx'
import { skipsAuction, strengthOf } from './learn-next.ts'
import { PEOPLE } from './play/people.ts'
import { cleanSlate, setSettings, progress } from './progress.ts'
import { InnerHead, lastPlace } from './shell.tsx'
import { startOver } from './train-select.ts'

const FOUR = parseCards('CJ HQ SK DA')

type Named = readonly [en: string, de: string]

function Switch(
  {
    name,
    label: [en, de],
    value,
  }: {
    name: 'germanWords' | 'tracker'
    label: Named
    value: boolean
  },
  { slots }: Slotted,
) {
  return glossed(
    <div class="opt-row is-switch">
      <label for={`set-${name}`}>
        <Both en={en} de={de} side />
      </label>
      <input
        id={`set-${name}`}
        type="checkbox"
        role="switch"
        aria-checked={value}
        checked={value}
        aria-describedby={`about-${name}`}
        onChange={(e) => setSettings({ [name]: (e.currentTarget as HTMLInputElement).checked })}
      />
      <p id={`about-${name}`}>{slots.default?.()}</p>
    </div>,
  )
}

const Head = ({ en, de }: { en: string; de: string }) => (
  <h2>
    <Both en={en} de={de} side />
  </h2>
)

export const OptionsScreen = component(() => {
  const ask = shallowRef(false)
  const question = useFocusOn<HTMLDivElement>(() => ask.value)
  const gone = shallowRef(false)
  const wiped = shallowRef<HTMLParagraphElement | null>(null)
  whenDrawn([gone], () => {
    if (gone.value) wiped.value?.focus()
  })
  return () => {
    const p = progress()
    const { settings: s, games, done } = p
    const n = Object.keys(done).length
    const all = [
      `${n} finished ${n === 1 ? 'item' : 'items'}`,
      'every drill record',
      ...(games.length > 0
        ? [`the record of ${games.length} ${games.length === 1 ? 'deal' : 'deals'}`]
        : []),
    ]
    return (
      <div class="ipage options">
        <InnerHead back={lastPlace()} backLabel="Back" title="Options" titleDe={LABELS.Options} />
        <div class="opts-body">
          <Scope as="section">
            <Head en="Cards and words" de="Karten und Wörter" />
            <fieldset class="opt-row">
              <legend>
                <Both en="Letters on the cards" de="Buchstaben auf den Karten" side />
              </legend>
              <div class="opt-letters">
                {[false, true].map((german) => (
                  <button
                    key={String(german)}
                    type="button"
                    aria-pressed={s.germanLetters === german}
                    aria-label={
                      german ? 'B D K A, as on a German deck' : 'J Q K A, as on an English deck'
                    }
                    onClick={() => setSettings({ germanLetters: german })}
                  >
                    <GermanLetters.Share value={german}>
                      <Hand cards={FOUR} size={50} align="left" />
                    </GermanLetters.Share>
                    <span>{german ? 'B D K A' : 'J Q K A'}</span>
                  </button>
                ))}
              </div>
              <p aria-live="polite">
                {s.germanLetters
                  ? 'As printed in Germany: Bube, Dame, König, Ass. Your friends’ deck looks like this.'
                  : 'English letters. Switch over before you sit down with a German deck: there the jack is a B and the queen a D.'}
              </p>
            </fieldset>
            <Switch
              name="germanWords"
              label={['German words in the text', 'Deutsche Wörter im Text']}
              value={s.germanWords}
            >
              Beside the English word where it comes up first. Buttons and headings always have
              both.
            </Switch>
          </Scope>

          <Scope as="section">
            <Head
              en={`${PEOPLE[1].name} and ${PEOPLE[2].name}, the two others at the table`}
              de="Die beiden anderen am Tisch"
            />
            <Choose
              title="How well they play"
              de="Wie gut sie spielen"
              look="page"
              options={STRENGTHS}
              value={strengthOf(p)}
              change={(strength) => setSettings({ strength })}
            />
            <Choose
              title="How fast they play"
              de="Wie schnell sie spielen"
              look="page"
              options={SPEEDS}
              value={s.speed}
              change={(speed) => setSettings({ speed })}
            />
            <Choose
              title="Table talk"
              de="Die Sprüche"
              look="page"
              options={TALK}
              value={talkOf(s)}
              change={setTalk}
            />
          </Scope>

          <Scope as="section">
            <Head en="What is played" de="Was gespielt wird" />
            <RulesChoice title="The rules" look="page" />
          </Scope>

          <Scope as="section">
            <Head en="Help while you play" de="Hilfe beim Spielen" />
            <Choose
              title="The auction"
              de="Das Reizen"
              look="page"
              options={AUCTIONS}
              value={skipsAuction(p) ? 'skip' : 'bid'}
              change={(auction) => setSettings({ auction })}
            />
            <Choose
              title="The coach speaks"
              de="Der Trainer meldet sich"
              look="page"
              options={COACHES}
              value={s.coach}
              change={(coach) => setSettings({ coach })}
            />
            <Switch name="tracker" label={['Memory aid', 'Merkhilfe']} value={s.tracker}>
              Trumps out, points and aces and tens still to come, above your hand. Switch it off
              when you can keep the numbers yourself.
            </Switch>
          </Scope>

          <Scope as="section">
            <Head en="Clean slate" de="Alles auf Anfang" />
            <div class="opt-row" aria-live="polite" ref={question} tabindex={-1}>
              {gone.value ? (
                <p ref={wiped} tabindex={-1}>
                  Everything is wiped off the mats. Your settings are still here.
                </p>
              ) : ask.value ? (
                <>
                  <p>
                    <b>Wipe off every stroke?</b> This deletes{' '}
                    {new Intl.ListFormat('en').format(all)}. There is no way back.
                  </p>
                  <p class="a-row">
                    <button
                      type="button"
                      class="btn is-danger"
                      onClick={() => {
                        cleanSlate()
                        startOver()
                        gone.value = true
                      }}
                    >
                      <Both en="Delete my progress" de="Fortschritt löschen" />
                    </button>
                    <button
                      type="button"
                      class="btn"
                      onClick={() => {
                        ask.value = false
                      }}
                    >
                      <Both en="Keep it" de="Behalten" />
                    </button>
                  </p>
                </>
              ) : (
                <>
                  <p>
                    Start again from the first stroke. Progress is kept in this browser, and inside
                    claude.ai also in your private storage for this page, so that phone and laptop
                    agree.
                  </p>
                  <button
                    type="button"
                    class="btn"
                    onClick={() => {
                      ask.value = true
                    }}
                  >
                    <Both en="Reset progress" de="Fortschritt zurücksetzen" />
                  </button>
                </>
              )}
            </div>
          </Scope>

          <Scope as="section" class="a-about">
            <Head en="About Reizend" de="Über Reizend" />
            <p>
              <i lang="de">Reizend</i> means charming, and <i lang="de">reizen</i> also means to
              bid, which is how every deal of Skat begins.
            </p>
            <p>
              <b>Rules.</b> The International Skat Order (
              <i lang="de">Internationale Skatordnung</i>, edition of 2018 with the change of 2022),
              with tournament scoring. Kontra, Re and Ramsch are no part of it. They are the rules
              of the pub: level 8 teaches them, and you play them if you switch over above.
            </p>
            <p>
              <b>Sources.</b> The Skat and competition rules of the German Skat federation and ISPA,
              its teaching slides for young players, the Skat pages of pagat.com, the compendium of
              the Skatclub Alter Peter, the tactics glossary of skat-spiel.de, and the schools
              skat1x1.de and skatschule-kiepenkerle.de. Sayings were collected from clubs and
              forums. Odds are computed, not quoted.
            </p>
            <p>
              <b>The two computer players</b> see only what a player in their seat would see. So
              does the coach.
            </p>
            <p>
              <b>Cards and drawings</b> were made for this course. The colors are those of the
              German tournament deck.
            </p>
          </Scope>
        </div>
      </div>
    )
  }
})
