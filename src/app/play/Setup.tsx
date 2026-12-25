/** Before the cards are dealt: who sits there, what kind of cards you want, how much help. */
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { Strength } from '../../ai/types.ts';
import {
  forehand,
  middlehand,
  POSITION_DE,
  type Position,
  positionOf,
  type Seat,
} from '../../engine/index.ts';
import { skipsAuction, strengthOf } from '../learn-next.ts';
import { type Settings, setSettings, useProgress } from '../progress.ts';
import { Portrait } from './Face.tsx';
import { Icon } from './icons.tsx';
import { PEOPLE, type Regular } from './people.ts';
import type { Wish } from './state.ts';
import type { Table } from './table.ts';

export interface Choice<V extends string> {
  value: V;
  label: string;
  /** One line about the chosen option. */
  about: string;
}

export function Choose<V extends string>({
  title,
  options,
  value,
  onChange,
}: {
  title: string;
  options: readonly Choice<V>[];
  value: V;
  onChange: (v: V) => void;
}) {
  return (
    <fieldset class="pl-choose">
      <legend>{title}</legend>
      <div class="pl-seg">
        {options.map((o) => (
          <button
            type="button"
            key={o.value}
            aria-pressed={o.value === value}
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
      <p>{options.find((o) => o.value === value)?.about}</p>
    </fieldset>
  );
}

const WISHES: Choice<Wish>[] = [
  { value: 'any', label: 'Any cards', about: 'As they come. One deal in three is usually yours.' },
  { value: 'alone', label: 'To play alone', about: 'Dealt until you hold the best hand at the table.' },
  { value: 'defend', label: 'To defend', about: 'Dealt until somebody else has the better hand.' },
];
export const AUCTIONS: Choice<'skip' | 'bid'>[] = [
  {
    value: 'skip',
    label: 'Skip it',
    about: 'The coach bids for you and names the game. You play the cards.',
  },
  { value: 'bid', label: 'I bid myself', about: 'You say how far your hand goes, as at a real table.' },
];
export const STRENGTHS: Choice<Strength>[] = [
  { value: 'beginner', label: 'Beginners', about: 'Play by rule of thumb and count nothing.' },
  { value: 'club', label: 'Club', about: 'Count well, know the conventions, err now and then.' },
  { value: 'master', label: 'Master', about: 'Give nothing away.' },
];
export const COACHES: Choice<Settings['coach']>[] = [
  { value: 'always', label: 'Every card', about: 'A line after each of your cards.' },
  { value: 'mistakes', label: 'Mistakes', about: 'Speaks up when a card costs you something.' },
  {
    value: 'asked',
    label: 'When asked',
    about: 'Silent until you press Coach. The review comes at the end.',
  },
];
export type Aid = 'shown' | 'hidden' | 'test';
export const AIDS: Choice<Aid>[] = [
  {
    value: 'shown',
    label: 'Shown',
    about: 'Trumps, points, aces and tens, and who is out of a suit: counted for you.',
  },
  { value: 'hidden', label: 'Hidden', about: 'As at a real table: it is all in your head.' },
  { value: 'test', label: 'Test me', about: 'Covered. Twice a deal the table asks what you remember.' },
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
            options={WISHES}
            value={prefs.wish}
            onChange={(wish) => table.setPrefs({ wish })}
          />
          <Choose
            title="The auction"
            options={AUCTIONS}
            value={skipsAuction(p) ? 'skip' : 'bid'}
            onChange={(auction) => setSettings({ auction })}
          />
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
                <b>More settings</b>
                <small>
                  {SHORT.strength[strength]}, {SHORT.coach[settings.coach]}, {SHORT.aid[aid]}
                </small>
              </span>
              <Icon name="next" />
            </summary>
            <Choose
              title="Renate and Jupp play like"
              options={STRENGTHS}
              value={strength}
              onChange={(x) => setSettings({ strength: x })}
            />
            <Choose
              title="The coach speaks"
              options={COACHES}
              value={settings.coach}
              onChange={(coach) => setSettings({ coach })}
            />
            <Choose title="Memory aid" options={AIDS} value={aid} onChange={(a) => setAid(table, a)} />
            <div class="pl-number">
              <label for="pl-deal">Deal number</label>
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
                      <span lang="de">{POSITION_DE[p]}</span>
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
