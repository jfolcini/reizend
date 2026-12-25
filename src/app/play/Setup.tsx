/** Before the cards are dealt: who sits there, what kind of cards you want, how much help. */
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { Strength } from '../../ai/types.ts';
import {
  forehand,
  type HouseRules,
  middlehand,
  POSITION_DE,
  type Position,
  positionOf,
  type Seat,
} from '../../engine/index.ts';
import { Both } from '../../ui/both.tsx';
import { playsPubRules, skipsAuction, strengthOf } from '../learn-next.ts';
import { type Settings, setSettings, useProgress } from '../progress.ts';
import { Portrait } from './Face.tsx';
import { Icon } from './icons.tsx';
import { PEOPLE, type Regular } from './people.ts';
import type { Wish } from './state.ts';
import type { Table } from './table.ts';

export interface Choice<V extends string> {
  value: V;
  label: string;
  /** The same in German, unless it is the same word. */
  de?: string;
  /** One line about the chosen option. */
  about: string;
}

export function Choose<V extends string>({
  title,
  de,
  options,
  value,
  onChange,
}: {
  title: string;
  de: string;
  options: readonly Choice<V>[];
  value: V;
  onChange: (v: V) => void;
}) {
  return (
    <fieldset class="pl-choose">
      <legend>
        <Both side en={title} de={de} />
      </legend>
      <div class={`pl-seg${options.length > 4 ? ' two' : ''}`}>
        {options.map((o) => (
          <button
            type="button"
            key={o.value}
            aria-pressed={o.value === value}
            onClick={() => onChange(o.value)}
          >
            {o.de ? <Both en={o.label} de={o.de} /> : o.label}
          </button>
        ))}
      </div>
      <p>{options.find((o) => o.value === value)?.about}</p>
    </fieldset>
  );
}

const CARDS: Choice<Wish>[] = [
  { value: 'any', label: 'Any', de: 'egal', about: 'As they come. One deal in three is usually yours.' },
  { value: 'alone', label: 'Alone', de: 'allein', about: 'Dealt until you hold the best hand at the table.' },
  {
    value: 'defend',
    label: 'Defend',
    de: 'Gegenspiel',
    about: 'Dealt until somebody else has the better hand.',
  },
  { value: 'grand', label: 'Grand', about: 'Dealt until your best game is a Grand.' },
  { value: 'null', label: 'Null', about: 'Dealt until your best game is a Null.' },
  { value: 'ramsch', label: 'Ramsch', about: 'Dealt until nobody wants to play: everybody for himself.' },
];
export const RULES: Choice<'official' | 'pub'>[] = [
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
];
const KONTRA: Choice<HouseRules['kontra']>[] = [
  { value: 'off', label: 'Nobody', de: 'niemand', about: 'No doubling at your table.' },
  {
    value: 'bidders',
    label: 'Who has bid',
    de: 'wer gereizt hat',
    about: 'Whoever passed at 18 with the first word has to keep quiet. The usual rule.',
  },
  { value: 'anyone', label: 'Every defender', de: 'beide Gegenspieler', about: 'Also after passing at 18.' },
];
const ALL_PASS: Choice<HouseRules['ramsch']>[] = [
  { value: 'off', label: 'Throw in', de: 'neu geben', about: 'New cards, the next dealer deals.' },
  { value: 'plain', label: 'Ramsch', about: 'With the ten cards you have. The skat goes to the last trick.' },
  {
    value: 'push',
    label: 'Push',
    de: 'Schieben',
    about: 'Schieberamsch: everybody in turn may exchange two cards with the skat first.',
  },
];

/** By the book or as in the pub, and what exactly this pub has agreed on. */
export function RulesChoice({ title }: { title: string }) {
  const p = useProgress();
  const pub = playsPubRules(p);
  const { settings } = p;
  const agree = (x: Partial<HouseRules>): void => setSettings({ pub: { ...settings.pub, ...x } });
  return (
    <>
      <Choose
        title={title}
        de="die Regeln"
        options={RULES}
        value={pub ? 'pub' : 'official'}
        onChange={(rules) => setSettings({ rules })}
      />
      {pub && (
        <details class="pl-fold inner">
          <summary>
            <span>
              <b>
                <Both side en="What your pub has agreed on" de="Hausregeln" />
              </b>
              <small>
                {SHORT.kontra[settings.pub.kontra]}, {SHORT.ramsch[settings.pub.ramsch]}
              </small>
            </span>
            <Icon name="next" />
          </summary>
          <Choose
            title="Who may say Kontra"
            de="wer Kontra sagen darf"
            options={KONTRA}
            value={settings.pub.kontra}
            onChange={(kontra) => agree({ kontra })}
          />
          <Choose
            title="When everybody passes"
            de="wenn alle passen"
            options={ALL_PASS}
            value={settings.pub.ramsch}
            onChange={(ramsch) => agree({ ramsch })}
          />
        </details>
      )}
    </>
  );
}
export const AUCTIONS: Choice<'skip' | 'bid'>[] = [
  {
    value: 'skip',
    label: 'Skip it',
    de: 'auslassen',
    about: 'The coach bids for you and names the game. You play the cards.',
  },
  {
    value: 'bid',
    label: 'I bid myself',
    de: 'selbst reizen',
    about: 'You say how far your hand goes, as at a real table.',
  },
];
export const STRENGTHS: Choice<Strength>[] = [
  {
    value: 'beginner',
    label: 'Beginners',
    de: 'Anfänger',
    about: 'Play by rule of thumb and count nothing.',
  },
  {
    value: 'club',
    label: 'Club',
    de: 'Verein',
    about: 'Count well, know the conventions, err now and then.',
  },
  { value: 'master', label: 'Master', de: 'Meister', about: 'Give nothing away.' },
];
export const COACHES: Choice<Settings['coach']>[] = [
  { value: 'always', label: 'Every card', de: 'nach jeder Karte', about: 'A line after each of your cards.' },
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
];
export type Aid = 'shown' | 'hidden' | 'test';
export const AIDS: Choice<Aid>[] = [
  {
    value: 'shown',
    label: 'Shown',
    de: 'offen',
    about: 'Trumps, points, aces and tens, and who is out of a suit: counted for you.',
  },
  { value: 'hidden', label: 'Hidden', de: 'verdeckt', about: 'As at a real table: it is all in your head.' },
  {
    value: 'test',
    label: 'Test me',
    de: 'abfragen',
    about: 'Covered. Twice a deal the table asks what you remember.',
  },
];

export const aidOf = (tracker: boolean, test: boolean): Aid =>
  !tracker ? 'hidden' : test ? 'test' : 'shown';
export function setAid(table: Table, a: Aid): void {
  setSettings({ tracker: a !== 'hidden' });
  table.setPrefs({ test: a === 'test' });
}

const dealerFor = (p: Position): Seat =>
  ([0, 1, 2] as Seat[]).find(
    (d) => (p === 'forehand' ? forehand(d) : p === 'middlehand' ? middlehand(d) : d) === 0,
  )!;

const SHORT = {
  strength: { beginner: 'Against beginners', club: 'Against club players', master: 'Against masters' },
  coach: { always: 'coach after every card', mistakes: 'coach after mistakes', asked: 'coach when asked' },
  aid: { shown: 'memory aid shown', hidden: 'no memory aid', test: 'memory test' },
  kontra: { off: 'no Kontra', bidders: 'Kontra for whoever has bid', anyone: 'Kontra for every defender' },
  ramsch: { off: 'thrown in when all pass', plain: 'Ramsch', push: 'Schieberamsch' },
} as const;

/** Left open or closed as the learner wants it. On a wide screen there is room for everything. */
let unfolded: boolean | null = null;
const wide = (): boolean => typeof matchMedia === 'function' && matchMedia('(min-width: 860px)').matches;

export function Setup({ table, children }: { table: Table; children?: ComponentChildren }) {
  const p = useProgress();
  const { settings } = p;
  const strength = strengthOf(p);
  const { prefs, dealer, sheet } = table.state;
  const aid = aidOf(settings.tracker, prefs.test);
  const [more, setMore] = useState(() => unfolded ?? wide());
  const [text, setText] = useState('');
  const [seat, setSeat] = useState<Position | null>(null);
  const seed = /^\d{1,9}$/.test(text.trim()) && Number(text) > 0 ? Number(text) : undefined;
  const mine = seat ?? positionOf(0, dealer);
  const start = (): void => {
    void table.next(seed === undefined ? {} : { seed, dealer: dealerFor(mine) });
  };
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
              unfolded = e.currentTarget.open;
              setMore(unfolded);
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
                maxLength={9}
                autocomplete="off"
                placeholder="any"
                value={text}
                onInput={(e) => setText(e.currentTarget.value.replace(/\D/g, ''))}
                onKeyDown={(e) => e.key === 'Enter' && start()}
              />
              <p>
                {seed === undefined
                  ? 'The same number always gives the same cards, so friends can play your deal.'
                  : 'You sit in:'}
              </p>
              {seed !== undefined && (
                <div class="pl-seg">
                  {(['forehand', 'middlehand', 'rearhand'] as Position[]).map((p) => (
                    <button type="button" key={p} aria-pressed={mine === p} onClick={() => setSeat(p)}>
                      <Both en={p} de={POSITION_DE[p]!} />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </details>
        </div>
        <div class="pl-setupgo">
          <button type="button" class="pl-big yes full" onClick={start}>
            <b lang="de">Geben</b>
            <span>{sheet.length ? 'deal the next hand' : 'deal the cards'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
