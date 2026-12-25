/** The smaller sheets: menu, score sheet, what is known about a player, the last trick, a saying explained. */
import { useState } from 'preact/hooks';
import { BID_MEANS } from '../../content/glossary.ts';
import { saying } from '../../content/sayings.ts';
import {
  apply,
  canConcede,
  type Game,
  type GameState,
  GRAND,
  highestBidOf,
  isVoid,
  knowledge,
  type Lead,
  NULL,
  nextSeat,
  POSITION_DE,
  positionOf,
  RAMSCH,
  type Seat,
  SUIT_NAME,
  type Suit,
  sumPoints,
  TRUMP,
  viewOf,
} from '../../engine/index.ts';
import { Both } from '../../ui/both.tsx';
import { Hand, SuitIcon, TrickRow } from '../../ui/cards.tsx';
import { Glossed } from '../../ui/gloss.tsx';
import { rich } from '../../ui/rich.tsx';
import { SpeakButton, useSpeech } from '../../ui/speak.tsx';
import { skipsAuction, strengthOf } from '../learn-next.ts';
import { type Settings, setSettings, useProgress } from '../progress.ts';
import { dealNumber } from './deal-number.ts';
import { Portrait } from './Face.tsx';
import { nameOf, PEOPLE, type Regular } from './people.ts';
import { AIDS, AUCTIONS, aidOf, Choose, COACHES, RulesChoice, STRENGTHS, setAid } from './Setup.tsx';
import { hasPubScores, rowScores, type SheetRow, totals } from './state.ts';
import type { Table } from './table.ts';
import { gameEn, list, signed } from './words.ts';

const SPEEDS = [
  { value: 'slow', label: 'Slow', de: 'langsam', about: 'Time to say every trick to yourself.' },
  { value: 'normal', label: 'Normal', about: 'Tap the table to hurry them.' },
  { value: 'fast', label: 'Fast', de: 'schnell', about: 'As at the club.' },
] as const;
const TALK = [
  { value: 'all', label: 'All of it', de: 'alle', about: 'Sayings now and then, the coarse ones included.' },
  {
    value: 'polite',
    label: 'Polite',
    de: 'nur brave',
    about: 'Sayings now and then, without the coarse ones.',
  },
  { value: 'none', label: 'None', de: 'keine', about: 'They only say what the game needs.' },
] as const;
const VOICE = [
  { value: 'off', label: 'Off', de: 'aus', about: 'You read what they say.' },
  { value: 'on', label: 'On', de: 'an', about: 'Bids and sayings are read aloud in German.' },
] as const;

export function MenuBody({
  table,
  settings,
  onSheet,
  onDone,
  onLeave,
}: {
  table: Table;
  settings: Settings;
  onSheet: () => void;
  onDone: () => void;
  onLeave?: (() => void) | undefined;
}) {
  const { game: g, deal, prefs } = table.state;
  const [ask, setAsk] = useState<'concede' | 'drop' | null>(null);
  const speech = useSpeech();
  const p = useProgress();
  const talk = !settings.chatter ? 'none' : settings.coarse ? 'all' : 'polite';
  const mayGiveUp = !!g && g.declarer === 0 && canConcede(g);
  const cost = mayGiveUp ? -apply(g, { type: 'concede' }).result!.score : 0;
  return (
    <div class="pl-menu">
      <div class="pl-rows">
        <button type="button" onClick={onSheet}>
          <Both side en="Score sheet" de="Spielliste" />
        </button>
        {mayGiveUp &&
          (ask === 'concede' ? (
            <div class="pl-sure">
              <p>Give up now and the game is lost: minus {cost}. Sure?</p>
              <button
                type="button"
                class="btn primary"
                onClick={() => {
                  table.act({ type: 'concede' });
                  onDone();
                }}
              >
                <Both side en="Give up" de="aufgeben" />
              </button>
              <button type="button" class="btn" onClick={() => setAsk(null)}>
                <Both side en="Play on" de="weiterspielen" />
              </button>
            </div>
          ) : (
            <button type="button" onClick={() => setAsk('concede')}>
              <Both side en="Give up this game" de="aufgeben" />
            </button>
          ))}
        {g &&
          (ask === 'drop' && !table.over ? (
            <div class="pl-sure">
              <p>These cards will be gone. They do not go on the sheet.</p>
              <button
                type="button"
                class="btn primary"
                onClick={() => {
                  table.leave();
                  onDone();
                }}
              >
                <Both side en="Put them away" de="weglegen" />
              </button>
              <button type="button" class="btn" onClick={() => setAsk(null)}>
                <Both side en="Play on" de="weiterspielen" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (!table.over) return setAsk('drop');
                table.leave();
                onDone();
              }}
            >
              {deal?.practice === 'puzzle' ? (
                <Both side en="Put these cards away" de="Karten weglegen" />
              ) : (
                <Both side en="New cards and other settings" de="neue Karten" />
              )}
            </button>
          ))}
        {onLeave && (
          <button type="button" onClick={onLeave}>
            <Both side en="Leave the table" de="aufstehen" />
          </button>
        )}
      </div>
      <Choose
        title="Speed"
        de="das Tempo"
        options={SPEEDS}
        value={settings.speed}
        onChange={(speed) => setSettings({ speed })}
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
        value={aidOf(settings.tracker, prefs.test)}
        onChange={(a) => setAid(table, a)}
      />
      <Choose
        title="Renate and Jupp play like"
        de="spielen wie"
        options={STRENGTHS}
        value={strengthOf(p)}
        onChange={(strength) => setSettings({ strength })}
      />
      <Choose
        title="The auction, from the next deal on"
        de="das Reizen"
        options={AUCTIONS}
        value={skipsAuction(p) ? 'skip' : 'bid'}
        onChange={(auction) => setSettings({ auction })}
      />
      <RulesChoice title="The rules, from the next deal on" />
      <Choose
        title="Table talk"
        de="die Sprüche"
        options={TALK}
        value={talk}
        onChange={(t) => setSettings({ chatter: t !== 'none', coarse: t === 'all' })}
      />
      {speech && (
        <Choose
          title="Voices"
          de="die Stimmen"
          options={VOICE}
          value={prefs.voice ? 'on' : 'off'}
          onChange={(x) => table.setPrefs({ voice: x === 'on' })}
        />
      )}
      {g && g.seed > 0 && (
        <p class="pl-small num">
          <Both side en={`Deal number ${dealNumber(g.seed, g.dealer)}`} de="Spielnummer" />
        </p>
      )}
    </div>
  );
}

const minus = (n: number): string => (n < 0 ? `−${-n}` : `${n}`);

/** What was played, in the first column of the sheet. */
function RowName({ r }: { r: SheetRow }) {
  const factor = r.factor ?? 1;
  const times = factor > 1 ? ` ×${factor}` : '';
  if (r.ramsch)
    return (
      <>
        Ramsch{' '}
        <span class={r.ramsch.some((x) => x > 0) ? 'won' : 'lost'}>
          {signed(r.ramsch.find((x) => x !== 0) ?? 0)}
        </span>
        {times && <small>{times}</small>}
      </>
    );
  if (!r.contract || r.declarer === null)
    return (
      <small>
        <Both en="passed in" de="eingepasst" />
      </small>
    );
  const suit = r.contract.game < 4;
  const how = [
    r.tops,
    r.contract.hand && 'hand',
    r.contract.ouvert && 'open',
    factor > 1 && (factor > 2 ? 'Re' : 'Kontra'),
  ].filter(Boolean);
  return (
    <>
      {suit ? <SuitIcon suit={r.contract.game as Suit} /> : gameEn(r.contract).split(',')[0]}{' '}
      <small>{how.join(', ')}</small> <span class={r.won ? 'won' : 'lost'}>{signed(r.score)}</span>
    </>
  );
}

/** The sheet as it is kept at the table: only the declarer's column moves, always with the running total. */
export function ScoreSheet({ rows, onClear }: { rows: readonly SheetRow[]; onClear?: () => void }) {
  const [sure, setSure] = useState(false);
  if (!rows.length)
    return (
      <p class="pl-empty-text">
        Nothing written down yet. After every deal the declarer's score goes on the sheet: the value of the
        game if it is won, minus twice the value if it is lost. After a Ramsch the loser writes down his
        points as a minus.
      </p>
    );
  const sums = totals(rows);
  const pub = hasPubScores(rows);
  const run: [number, number, number] = [0, 0, 0];
  const line = (f: (s: Seat) => string) => ([0, 1, 2] as Seat[]).map((s) => <td key={s}>{f(s)}</td>);
  return (
    <div class="pl-sheet">
      <table class="num">
        <thead>
          <tr>
            <th>
              <Both en="Game" de="Spiel" />
            </th>
            <th>
              <Both en="You" de="du" />
            </th>
            <th>{PEOPLE[1].name}</th>
            <th>{PEOPLE[2].name}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const change = rowScores(r);
            for (const s of [0, 1, 2] as Seat[]) run[s] += change[s];
            const now = [...run];
            return (
              <tr key={i}>
                <th scope="row">
                  <RowName r={r} />
                </th>
                {line((s) => (change[s] !== 0 || s === r.declarer ? minus(now[s]!) : ''))}
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">
              <Both en="Sum" de="Summe" />
            </th>
            {line((s) => minus(sums[s].plain))}
          </tr>
          <tr>
            <th scope="row">
              <Both en="Won, lost" de="gewonnen, verloren" />
            </th>
            {line((s) => `${sums[s].won}, ${sums[s].lost}`)}
          </tr>
          <tr>
            <th scope="row">
              <Both en="Tournament" de="Turnier" />
            </th>
            {line((s) => minus(sums[s].tournament))}
          </tr>
        </tfoot>
      </table>
      <p class="pl-small">
        Tournament: the sum, plus 50 for every game won, minus 50 for every game lost, plus 40 for every game
        somebody else loses.
        {pub && ' There a Kontra does not count, and a Ramsch does not exist.'}
      </p>
      {onClear &&
        (sure ? (
          <div class="pl-sure">
            <p>Tear off this sheet and start a new one?</p>
            <button
              type="button"
              class="btn primary"
              onClick={() => {
                onClear();
                setSure(false);
              }}
            >
              <Both side en="New sheet" de="neue Liste" />
            </button>
            <button type="button" class="btn" onClick={() => setSure(false)}>
              <Both side en="Keep it" de="behalten" />
            </button>
          </div>
        ) : (
          <button type="button" class="btn" onClick={() => setSure(true)}>
            <Both side en="New sheet" de="neue Liste" />
          </button>
        ))}
    </div>
  );
}

/** What it usually means when somebody stops at a number, in a sentence. */
const stopsAt = (n: number): string => {
  const means = BID_MEANS[n];
  return means ? ` That usually means ${means.replaceAll('with/without', 'with or without')}.` : '';
};

/** Everything the learner may know about one of the regulars. */
export function PlayerBody({ g, seat, voids }: { g: GameState; seat: Regular; voids: boolean }) {
  const p = PEOPLE[seat];
  const at = positionOf(seat, g.dealer);
  const top = highestBidOf(g.bidding, seat);
  const passed = g.bidding.history.some((e) => e.seat === seat && e.kind === 'pass');
  const k = g.contract ? knowledge(viewOf(g, 0)) : null;
  const out = k
    ? ([4, 3, 2, 1, 0] as Lead[]).filter(
        (l) =>
          isVoid(k, seat, l) &&
          !(k.game < GRAND && l === (k.game as number)) &&
          !(l === TRUMP && k.game === NULL),
      )
    : [];
  return (
    <div class="pl-player">
      <div class="pl-portrait">
        <span class="pl-photo">
          <Portrait seat={seat} />
        </span>
        <p>{p.about}</p>
      </div>
      <ul class="pl-facts">
        <li>
          Sits in {at} (<span lang="de">{POSITION_DE[at]}</span>)
          {at === 'forehand' ? ' and leads to the first trick.' : at === 'rearhand' ? ' and dealt.' : '.'}
        </li>
        <li>
          {top === 0
            ? passed
              ? 'Passed without a number: nothing that was worth the bid.'
              : 'Has not said a number yet.'
            : passed
              ? rich(
                  `Went up to **${top}** and stopped.${stopsAt(top)}${seat === 2 ? ' With Jupp, take it with a grain of salt.' : ''}`,
                )
              : rich(`Said **${top}** and is still in, so the real limit may be higher.`)}
        </li>
        {g.declarer === seat && <li>Plays alone{g.kontra?.re ? ', and has answered Re' : ''}.</li>}
        {g.kontra?.by === seat && <li>Has said Kontra: expects the game to be lost.</li>}
        {g.ramsch?.shoved.includes(seat) && <li>Has handed the skat on without looking at it.</li>}
        {k && voids && (
          <li>
            {out.length
              ? `Has shown to be out of ${list(out.map((l) => (l === TRUMP ? 'trumps' : SUIT_NAME[l]!)))}.`
              : 'Has followed every suit so far.'}
          </li>
        )}
      </ul>
      {top > 0 && passed && (
        <p class="pl-small">What a bid suggests is a habit, not a rule: 22 can hide a long club suit.</p>
      )}
    </div>
  );
}

/** Your own seat, your bids, and the two cards only you know. */
export function YouBody({ g, skipped }: { g: GameState; skipped: boolean }) {
  const at = positionOf(0, g.dealer);
  const top = highestBidOf(g.bidding, 0);
  const alone = g.declarer === 0;
  const passed = g.ramsch?.passed[0] ?? null;
  return (
    <div class="pl-player">
      <ul class="pl-facts">
        <li>
          You sit in {at} (<span lang="de">{POSITION_DE[at]}</span>)
          {at === 'forehand' ? ' and lead to the first trick.' : at === 'rearhand' ? ' and dealt.' : '.'}
        </li>
        <li>
          {skipped
            ? top
              ? rich(`The coach bid for you, up to **${top}**.`)
              : 'The coach passed for you, without a number.'
            : top
              ? rich(`You went up to **${top}**.`)
              : 'You passed without a number.'}
        </li>
        <li>
          {alone
            ? 'You play alone.'
            : g.ramsch
              ? 'Everybody plays alone, and the most points lose.'
              : g.declarer === null
                ? 'Nobody plays yet.'
                : `${nameOf(g.declarer)} plays alone, ${nameOf(g.declarer === 1 ? 2 : 1)} is your partner.`}
        </li>
      </ul>
      {passed && (
        <div>
          <h3>
            {g.dealer === 0 ? (
              <Both side en="You put into the skat" de="gedrückt" />
            ) : (
              <Both side en={`You handed on to ${nameOf(nextSeat(0))}`} de="weitergegeben" />
            )}
          </h3>
          <Hand cards={passed} size="72px" align="left" />
          <p class="pl-small">
            {g.dealer === 0
              ? `${sumPoints(passed)} points. They go to whoever takes the last trick.`
              : 'Unless they were handed on again, they are still there.'}
          </p>
        </div>
      )}
      {alone && g.pickedUp && g.skat.length === 2 && (
        <div>
          <h3>
            <Both side en="You put away" de="gedrückt" />
          </h3>
          <Hand cards={g.skat} size="72px" align="left" />
          <p class="pl-small">
            {sumPoints(g.skat)} points, and they are already counted for you. At the table only you may know
            them.
          </p>
        </div>
      )}
      {alone && !g.pickedUp && (
        <p class="pl-small">The skat is still closed. Its points count for you at the end.</p>
      )}
    </div>
  );
}

export function LastTrickBody({ g }: { g: GameState }) {
  const t = g.tricks.at(-1);
  if (!t) return null;
  return (
    <div class="pl-last">
      <TrickRow
        size="clamp(76px, 24vw, 104px)"
        slots={t.cards.map((c, i) => {
          const seat = ((t.leader + i) % 3) as Seat;
          return { c, who: nameOf(seat), note: i === 0 ? 'led' : undefined, win: seat === t.winner };
        })}
      />
      <p>
        {nameOf(t.winner)} took it, <b class="num">{t.points}</b> points.
      </p>
      <p class="pl-small">
        At a real table you may look at the last trick until the next card is played. Not further back.
      </p>
    </div>
  );
}

export function SayingBody({ id, seat }: { id: string; seat?: Seat }) {
  const s = saying(id);
  return (
    <div class="pl-sayingbody">
      <q lang="de">{s.de}</q>
      <p class="lit">{s.en}</p>
      <p>{s.means}</p>
      <p class="pl-small">
        {seat !== undefined && seat !== 0 ? `${nameOf(seat)} said it. ` : ''}
        {s.advice ? 'Real advice, you can play by it.' : 'Table music, not advice.'}
        {s.coarse ? ' Coarse, and very common.' : ''}
      </p>
      <SpeakButton text={s.de} label={`Hear it in German: ${s.de}`} />
    </div>
  );
}

/** What the memory aid shows. In a Null it is something else: how many cards of each suit can still come. */
export function StripHelp({ aid, game }: { aid: string; game: Game }) {
  return (
    <div class="pl-help">
      <Glossed>
        {game === NULL ? (
          <>
            <p>
              In a Null there are no trumps, and points mean nothing. What counts are the cards still out:
            </p>
            <ul>
              <li>
                <b>Still out.</b> Cards of each suit that you have not seen: neither in your hand nor played.
              </li>
              <li>
                <b>What hurts.</b> The declarer can only be caught by a card below his. Once the small ones of
                a suit are gone, that hole is closed.
              </li>
            </ul>
          </>
        ) : (
          <>
            <p>What a good player keeps in mind, in the order you should learn it:</p>
            <ol>
              <li>
                <b>Trumps out.</b> Trumps you have not seen: neither in your hand nor played.
              </li>
              <li>
                <b>{game === RAMSCH ? 'Your points.' : 'Points of your side.'}</b>{' '}
                {game === RAMSCH
                  ? 'Whoever has the most at the end pays.'
                  : 'As declarer with the two cards you put away.'}
              </li>
              <li>
                <b>The eight fulls.</b> White: still out there. Outlined: yours. Faded: gone.
              </li>
              <li>
                <b>Who is out of what.</b> Suits under a name: that player has none left.
              </li>
            </ol>
          </>
        )}
        <p>
          {aid === 'test'
            ? 'It is covered because you asked to be tested. Twice a deal the table asks one question.'
            : 'In the menu you can hide it, or have the table test you instead.'}
        </p>
      </Glossed>
    </div>
  );
}
