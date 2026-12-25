/** Settings in plain words, a clean slate, and where all this comes from. */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { parseCards } from '../engine/cards.ts';
import { GermanLetters, Hand } from '../ui/cards.tsx';
import { skipsAuction, strengthOf } from './learn-next.ts';
import { PEOPLE } from './play/people.ts';
import { cleanSlate, type Settings, setSettings, useProgress } from './progress.ts';
import { InnerHead, lastPlace } from './shell.tsx';
import { startOver } from './train-select.ts';

const FOUR = parseCards('CJ HQ SK DA');

function Choice<K extends keyof Settings>({
  name,
  legend,
  hint,
  options,
  value,
}: {
  name: K;
  legend: string;
  hint: Partial<Record<string, string>>;
  options: readonly [Settings[K], string][];
  value: Settings[K];
}) {
  return (
    <fieldset class="opt-row">
      <legend>{legend}</legend>
      <div class="seg">
        {options.map(([v, label]) => (
          <button
            key={String(v)}
            type="button"
            aria-pressed={v === value}
            onClick={() => setSettings({ [name]: v } as Partial<Settings>)}
          >
            {label}
          </button>
        ))}
      </div>
      <p aria-live="polite">{hint[String(value)]}</p>
    </fieldset>
  );
}

function Switch({
  name,
  label,
  value,
  children,
}: {
  name: 'tracker' | 'chatter' | 'coarse';
  label: string;
  value: boolean;
  children: ComponentChildren;
}) {
  return (
    <div class="opt-row is-switch">
      <label for={`set-${name}`}>{label}</label>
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
    </div>
  );
}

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
      <InnerHead back={lastPlace()} backLabel="Back" title={<span lang="de">Einstellungen</span>}>
        Options
      </InnerHead>
      <div class="opts-body">
        <section>
          <h2>Cards</h2>
          <fieldset class="opt-row">
            <legend>Letters on the cards</legend>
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
        </section>

        <section>
          <h2>
            {PEOPLE[1].name} and {PEOPLE[2].name}, the two others at the table
          </h2>
          <Choice
            name="strength"
            legend="How well they play"
            value={strengthOf(p)}
            options={[
              ['beginner', 'Beginners'],
              ['club', 'Club players'],
              ['master', 'Masters'],
            ]}
            hint={{
              beginner: 'They go by rules of thumb. Good for the first evenings.',
              club: 'They think through several ways the cards could lie, and still go wrong now and then.',
              master: 'They calculate as far as they can. Do not expect presents.',
            }}
          />
          <Choice
            name="speed"
            legend="How fast they play"
            value={s.speed}
            options={[
              ['slow', 'Slow'],
              ['normal', 'Normal'],
              ['fast', 'Fast'],
            ]}
            hint={{
              slow: 'Time to count along with every card.',
              normal: 'About the pace of a friendly round.',
              fast: 'As at a table where somebody wants to catch the last train.',
            }}
          />
          <Switch name="chatter" label="They talk" value={s.chatter}>
            Now and then a saying that fits, with the English underneath.
          </Switch>
          <Switch name="coarse" label="Coarse sayings too" value={s.coarse}>
            Real, common and not for every living room.
          </Switch>
        </section>

        <section>
          <h2>Help while you play</h2>
          <Choice
            name="auction"
            legend="The auction"
            value={skipsAuction(p) ? 'skip' : 'bid'}
            options={[
              ['skip', 'Skip it'],
              ['bid', 'I bid myself'],
            ]}
            hint={{
              skip: 'The coach bids for you, puts two cards away and names the game. Good before you have read level 2.',
              bid: 'You say how far your hand goes, as at a real table.',
            }}
          />
          <Choice
            name="coach"
            legend="The coach speaks"
            value={s.coach}
            options={[
              ['always', 'After every card'],
              ['mistakes', 'After mistakes'],
              ['asked', 'When asked'],
            ]}
            hint={{
              always: 'A verdict and a reason for everything you play.',
              mistakes: 'Quiet as long as you play well.',
              asked: 'Only when you press the button. The review after the deal is always there.',
            }}
          />
          <Switch name="tracker" label="Memory aid" value={s.tracker}>
            Trumps out, points and aces and tens still to come, above your hand. Switch it off when you can
            keep the numbers yourself.
          </Switch>
        </section>

        <section>
          <h2>Clean slate</h2>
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
                    Delete my progress
                  </button>
                  <button type="button" class="btn" onClick={() => setAsk(false)}>
                    Keep it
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
                  Reset progress
                </button>
              </>
            )}
          </div>
        </section>

        <section class="a-about">
          <h2>About Reizend</h2>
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
        </section>
      </div>
    </div>
  );
}
