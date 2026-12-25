/** Settings in plain words, a clean slate, and where all this comes from. */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { LABELS } from '../content/labels.ts';
import { parseCards } from '../engine/cards.ts';
import { Both } from '../ui/both.tsx';
import { GermanLetters, Hand } from '../ui/cards.tsx';
import { glossed, Scope } from '../ui/gloss.tsx';
import { skipsAuction, strengthOf } from './learn-next.ts';
import { PEOPLE } from './play/people.ts';
import { cleanSlate, type Settings, setSettings, useProgress } from './progress.ts';
import { InnerHead, lastPlace } from './shell.tsx';
import { startOver } from './train-select.ts';

const FOUR = parseCards('CJ HQ SK DA');

type Named = readonly [en: string, de: string];

function Choice<K extends keyof Settings>({
  name,
  legend: [en, de],
  hint,
  options,
  value,
}: {
  name: K;
  legend: Named;
  hint: Partial<Record<string, string>>;
  options: readonly (readonly [Settings[K], ...Named])[];
  value: Settings[K];
}) {
  return glossed(
    <fieldset class="opt-row">
      <legend>
        <Both en={en} de={de} side />
      </legend>
      <div class="seg">
        {options.map(([v, label, labelDe]) => (
          <button
            key={String(v)}
            type="button"
            aria-pressed={v === value}
            onClick={() => setSettings({ [name]: v } as Partial<Settings>)}
          >
            <Both en={label} de={labelDe} />
          </button>
        ))}
      </div>
      <p aria-live="polite">{hint[String(value)]}</p>
    </fieldset>,
  );
}

function Switch({
  name,
  label: [en, de],
  value,
  children,
}: {
  name: 'germanWords' | 'tracker' | 'chatter' | 'coarse';
  label: Named;
  value: boolean;
  children: ComponentChildren;
}) {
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
        onChange={(e) => setSettings({ [name]: e.currentTarget.checked })}
      />
      <p id={`about-${name}`}>{children}</p>
    </div>,
  );
}

const Head = ({ en, de }: { en: string; de: string }) => (
  <h2>
    <Both en={en} de={de} side />
  </h2>
);

export function OptionsScreen() {
  const p = useProgress();
  const { settings: s, games, done } = p;
  const [ask, setAsk] = useState(false);
  const [gone, setGone] = useState(false);
  const wiped = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (gone) wiped.current?.focus();
  }, [gone]);
  const n = Object.keys(done).length;
  const all = [
    `${n} finished ${n === 1 ? 'item' : 'items'}`,
    'every drill record',
    ...(games.length ? [`the record of ${games.length} ${games.length === 1 ? 'deal' : 'deals'}`] : []),
  ];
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
                  aria-label={german ? 'B D K A, as on a German deck' : 'J Q K A, as on an English deck'}
                  onClick={() => setSettings({ germanLetters: german })}
                >
                  <GermanLetters.Provider value={german}>
                    <Hand cards={FOUR} size={50} align="left" />
                  </GermanLetters.Provider>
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
            Beside the English word where it comes up first. Buttons and headings always have both.
          </Switch>
        </Scope>

        <Scope as="section">
          <Head
            en={`${PEOPLE[1].name} and ${PEOPLE[2].name}, the two others at the table`}
            de="Die beiden anderen am Tisch"
          />
          <Choice
            name="strength"
            legend={['How well they play', 'Wie gut sie spielen']}
            value={strengthOf(p)}
            options={[
              ['beginner', 'Beginners', 'Anfänger'],
              ['club', 'Club players', 'Vereinsspieler'],
              ['master', 'Masters', 'Meister'],
            ]}
            hint={{
              beginner: 'They go by rules of thumb. Good for the first evenings.',
              club: 'They think through several ways the cards could lie, and still go wrong now and then.',
              master: 'They calculate as far as they can. Do not expect presents.',
            }}
          />
          <Choice
            name="speed"
            legend={['How fast they play', 'Wie schnell sie spielen']}
            value={s.speed}
            options={[
              ['slow', 'Slow', 'langsam'],
              ['normal', 'Normal', 'normal'],
              ['fast', 'Fast', 'schnell'],
            ]}
            hint={{
              slow: 'Time to count along with every card.',
              normal: 'About the pace of a friendly round.',
              fast: 'As at a table where somebody wants to catch the last train.',
            }}
          />
          <Switch name="chatter" label={['They talk', 'Sie reden']} value={s.chatter}>
            Now and then a saying that fits, with the English underneath.
          </Switch>
          <Switch name="coarse" label={['Coarse sayings too', 'Auch derbe Sprüche']} value={s.coarse}>
            Real, common and not for every living room.
          </Switch>
        </Scope>

        <Scope as="section">
          <Head en="Help while you play" de="Hilfe beim Spielen" />
          <Choice
            name="auction"
            legend={['The auction', 'Das Reizen']}
            value={skipsAuction(p) ? 'skip' : 'bid'}
            options={[
              ['skip', 'Skip it', 'auslassen'],
              ['bid', 'I bid myself', 'selbst reizen'],
            ]}
            hint={{
              skip: 'The coach bids for you, puts two cards away and names the game. Good before you have read level 2.',
              bid: 'You say how far your hand goes, as at a real table.',
            }}
          />
          <Choice
            name="coach"
            legend={['The coach speaks', 'Der Trainer meldet sich']}
            value={s.coach}
            options={[
              ['always', 'After every card', 'nach jeder Karte'],
              ['mistakes', 'After mistakes', 'nach Fehlern'],
              ['asked', 'When asked', 'auf Nachfrage'],
            ]}
            hint={{
              always: 'A verdict and a reason for everything you play.',
              mistakes: 'Quiet as long as you play well.',
              asked: 'Only when you press the button. The review after the deal is always there.',
            }}
          />
          <Switch name="tracker" label={['Memory aid', 'Merkhilfe']} value={s.tracker}>
            Trumps out, points and aces and tens still to come, above your hand. Switch it off when you can
            keep the numbers yourself.
          </Switch>
        </Scope>

        <Scope as="section">
          <Head en="Clean slate" de="Alles auf Anfang" />
          <div class="opt-row" aria-live="polite">
            {gone ? (
              <p ref={wiped} tabIndex={-1}>
                Everything is wiped off the mats. Your settings are still here.
              </p>
            ) : ask ? (
              <>
                <p>
                  <b>Wipe off every stroke?</b> This deletes {new Intl.ListFormat('en').format(all)}. There is
                  no way back.
                </p>
                <p class="a-row">
                  <button
                    type="button"
                    class="btn is-danger"
                    onClick={() => {
                      cleanSlate();
                      startOver();
                      setGone(true);
                    }}
                  >
                    <Both en="Delete my progress" de="Fortschritt löschen" />
                  </button>
                  <button type="button" class="btn" onClick={() => setAsk(false)}>
                    <Both en="Keep it" de="Behalten" />
                  </button>
                </p>
              </>
            ) : (
              <>
                <p>
                  Start again from the first stroke. Progress is kept in this browser, and inside claude.ai
                  also in your private storage for this page, so that phone and laptop agree.
                </p>
                <button type="button" class="btn" onClick={() => setAsk(true)}>
                  <Both en="Reset progress" de="Fortschritt zurücksetzen" />
                </button>
              </>
            )}
          </div>
        </Scope>

        <Scope as="section" class="a-about">
          <Head en="About Reizend" de="Über Reizend" />
          <p>
            <i lang="de">Reizend</i> means charming, and <i lang="de">reizen</i> also means to bid, which is
            how every deal of Skat begins.
          </p>
          <p>
            <b>Rules.</b> The International Skat Order (<i lang="de">Internationale Skatordnung</i>, edition
            of 2018 with the change of 2022), with tournament scoring. Kontra, Ramsch and Bock rounds are
            explained as house rules, which is what they are.
          </p>
          <p>
            <b>Sources.</b> The Skat and competition rules of the German Skat federation and ISPA, its
            teaching slides for young players, the Skat pages of pagat.com, the compendium of the club Alter
            Peter, the tactics glossary of skat-spiel.de, and the schools skat1x1.de and
            skatschule-kiepenkerle.de. Sayings were collected from clubs and forums. Odds are computed, not
            quoted.
          </p>
          <p>
            <b>The two computer players</b> see only what a player in their seat would see. So does the coach.
          </p>
          <p>
            <b>Cards and drawings</b> were made for this course. The colors are those of the German tournament
            deck.
          </p>
        </Scope>
      </div>
    </div>
  );
}
