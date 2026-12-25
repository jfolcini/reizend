/** The table of a puzzle as you see it from your chair: contract, count, trick or auction, and what is past. */
import { type ComponentChildren, Fragment } from 'preact';
import { type LabelText, SEAT_NAME } from '../content/labels.ts';
import {
  type Card,
  type GameState,
  knowledge,
  minimumCall,
  NULL,
  POSITION_DE,
  positionOf,
  RAMSCH,
  type Seat,
  type Suit,
  seatTally,
  sortHand,
  spokenBid,
  sumPoints,
  type Trick,
  toAct,
  viewOf,
} from '../engine/index.ts';
import { Both, Label, Nth } from '../ui/both.tsx';
import { CardRef, Hand, PlayingCard, SuitIcon } from '../ui/cards.tsx';
import { glossed } from '../ui/gloss.tsx';
import { rich } from '../ui/rich.tsx';
import { Player, perSeat, roleOf, TrickTable } from '../ui/TrickTable.tsx';
import { gameDe, gameEn } from './play/words.ts';
import { sortGame } from './scenario-judge.ts';

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** "partner" or "declarer", seen from you; nothing while the sides are not fixed, or where there are none. */
function role(g: GameState, s: Seat): LabelText | false {
  if (!g.contract || g.declarer === null) return false;
  return s === 0 && g.declarer === 0 ? 'alone' : roleOf(s, g.declarer);
}

/** The game on a white chip: suit and name, or just the name. */
export const GameChip = ({ g }: { g: GameState }) => {
  const c = g.contract!;
  const doubled = g.kontra ? (g.kontra.re ? ', Kontra, Re' : ', Kontra') : '';
  return (
    <span class="chip on-card">
      {c.game < 4 && <SuitIcon suit={c.game as Suit} />}
      <b>
        <Both en={gameEn(c) + doubled} de={gameDe(c) + doubled} />
      </b>
    </span>
  );
};

/** A Schieberamsch before the first card: whose turn it is with the skat, and what that means. */
function pushLine(g: GameState): string {
  if (g.ramsch?.turn !== 0) return 'The skat goes round.';
  return g.hands[0].length > 10
    ? 'You have looked at the skat. Two cards go on, jacks stay.'
    : 'The skat is with you. Look at it, or hand it on unseen.';
}

/** Where the auction stands and what your part in it is: listening (hören) or calling (sagen). */
function auctionLine(g: GameState): string {
  const b = g.bidding;
  if (g.phase !== 'bidding') return `You have the game for **${g.bid}**.`;
  if (b.stage === 'fore-alone') return 'Both others have passed. You can have the game for **18**.';
  if (b.turn === b.listener) return `The bid stands at **${b.value}**. You listen, *hören*.`;
  return b.value
    ? `The bid stands at **${b.value}**. You call, *sagen*. The next number is **${minimumCall(b)}**.`
    : 'You call, *sagen*. The first number is **18**.';
}

/** `past`: a finished trick is being looked at, not the next one. */
function Info({ g, past }: { g: GameState; past: boolean }) {
  if (!g.contract)
    return (
      <div class="pz-info num">
        <span>{rich(auctionLine(g))}</span>
        {g.pickedUp && (
          <span>
            The skat gave you{' '}
            {g.dealt.skat.map((c) => (
              <Mini key={c} c={c} />
            ))}
          </span>
        )}
      </div>
    );
  const n = past || g.phase === 'done' ? g.tricks.length : g.tricks.length + 1;
  return (
    <div class="pz-info num">
      <GameChip g={g} /> {g.contract.game !== RAMSCH && <Both en={`for ${g.bid}`} de={`für ${g.bid}`} />}
      {g.phase === 'push' ? (
        <span>{pushLine(g)}</span>
      ) : (
        <span class="pz-no">
          <Nth what="Trick" n={n} of={10} />
        </span>
      )}
    </div>
  );
}

/** In a Ramsch everybody counts for himself. Whoever has the most stands out, because he pays as things are. */
function RamschCounts({ g }: { g: GameState }) {
  const points = g.ramsch?.result?.points ?? seatTally(g.tricks).points;
  const most = Math.max(...points);
  const jacks = knowledge(viewOf(g, 0)).trumpsOut.length;
  return (
    <>
      <p class="pz-count num">
        {SEAT_NAME.map((name, s) => (
          <Fragment key={name}>
            <Label en={name} side />{' '}
            <b class={most > 0 && points[s] === most ? 'is-most' : undefined}>{points[s]}</b>
          </Fragment>
        ))}
      </p>
      <p class="pz-count is-right num">
        <Label en="Jacks out" /> <b>{jacks}</b>
      </p>
    </>
  );
}

/** The numbers a player keeps in mind, in the free corners beside your card. */
function Counts({ g, covered }: { g: GameState; covered: boolean }) {
  if (g.contract?.game === NULL) return null;
  if (g.contract?.game === RAMSCH) return <RamschCounts g={g} />;
  const k = knowledge(viewOf(g, 0));
  const alone = g.declarer === 0;
  const mine = alone
    ? (g.result?.declarerPoints ?? k.declarerPoints + (k.skatPoints ?? 0))
    : k.defenderPoints;
  const theirs = alone ? k.defenderPoints : (g.result?.declarerPoints ?? k.declarerPoints);
  return (
    <>
      <p class="pz-count num">
        <Label en={alone ? 'You' : 'You two'} /> <b>{mine}</b> <Label en={alone ? 'They' : 'Declarer'} />{' '}
        <b>{theirs}</b>
      </p>
      <p class="pz-count is-right num">
        <Label en="Trumps out" /> <b>{covered ? '?' : k.trumpsOut.length}</b>
      </p>
    </>
  );
}

/** What everybody has said so far, in the words of the table. */
function Auction({ g }: { g: GameState }) {
  const said = (s: Seat): ComponentChildren => {
    const words = g.bidding.history.filter((e) => e.seat === s);
    if (!words.length) return null;
    return (
      <p class="pz-said">
        {words.map((e, i) => (
          <Fragment key={i}>
            {i > 0 && ' '}
            <span>
              <q lang="de">
                {cap(e.kind === 'pass' ? 'weg' : e.kind === 'hold' ? 'ja' : spokenBid(e.value))}
              </q>
              {e.kind === 'bid' && <small class="num"> {e.value}</small>}
            </span>
          </Fragment>
        ))}
      </p>
    );
  };
  const name = (s: Seat): ComponentChildren => (
    <p class="tt-name">
      <Player seat={s} tags={[positionOf(s, g.dealer)]} />
    </p>
  );
  return (
    <div class="tt pz-auction">
      <div class="tt-left">
        {name(1)}
        {said(1)}
      </div>
      <div class="tt-right">
        {name(2)}
        {said(2)}
      </div>
      {!g.pickedUp && (
        <div class="tt-mid pz-skat">
          <PlayingCard c={null} />
          <PlayingCard c={null} />
        </div>
      )}
      <div class="tt-you">
        {name(0)}
        {said(0)}
      </div>
    </div>
  );
}

/** A card named on a white tag, readable on the brown table. */
export const Mini = ({ c, win }: { c: Card; win?: boolean }) => (
  <span class={`pz-mini on-card${win ? ' won' : ''}`}>
    <CardRef c={c} />
  </span>
);

/** Everything that has happened: the auction word by word, your own discards, and every finished trick. */
function Past({ g }: { g: GameState }) {
  const points = g.contract?.game !== NULL;
  return glossed(
    <div class="pz-past">
      <p>
        You sit in {positionOf(0, g.dealer)}, <i lang="de">{POSITION_DE[positionOf(0, g.dealer)]}</i>.
      </p>
      <p>
        <Both en="Auction:" de="Reizen:" side />{' '}
        {g.bidding.history.map((e, i) => (
          <Fragment key={i}>
            {i > 0 && ', '}
            <span class="num">
              {SEAT_NAME[e.seat]}{' '}
              <b>{e.kind === 'bid' ? e.value : <i lang="de">{e.kind === 'pass' ? 'weg' : 'ja'}</i>}</b>
            </span>
          </Fragment>
        ))}
        .
      </p>
      {g.declarer === 0 && g.pickedUp && (
        <p>
          You put away{' '}
          {g.skat.map((c) => (
            <Mini key={c} c={c} />
          ))}
          {points && `, ${sumPoints(g.skat)} points`}.
        </p>
      )}
      {g.kontra && (
        <p>
          {SEAT_NAME[g.kontra.by]}: <i lang="de">Kontra</i>.
          {g.kontra.re && g.declarer !== null && (
            <>
              {' '}
              {SEAT_NAME[g.declarer]}: <i lang="de">Re</i>.
            </>
          )}
        </p>
      )}
      {g.ramsch?.shoved.map((s) => (
        <p key={s}>{SEAT_NAME[s]} handed the skat on unseen. The deal counts double.</p>
      ))}
      {g.ramsch?.passed[0] && (
        <p>
          You handed on{' '}
          {g.ramsch.passed[0].map((c) => (
            <Mini key={c} c={c} />
          ))}
          .
        </p>
      )}
      {g.tricks.length > 0 && (
        <>
          <table>
            <thead>
              <tr>
                <th scope="col">
                  <span class="vh">Trick</span>
                </th>
                {([1, 0, 2] as Seat[]).map((s) => (
                  <th key={s} scope="col">
                    <Label en={SEAT_NAME[s]} />
                  </th>
                ))}
                {points && (
                  <th scope="col" class="r">
                    <Both en="Points" de="Augen" />
                  </th>
                )}
              </tr>
            </thead>
            <tbody class="num">
              {/* one column per player, so that you can read down what somebody has played */}
              {g.tricks.map((t, i) => (
                <tr key={i}>
                  <th scope="row">{i + 1}</th>
                  {([1, 0, 2] as Seat[]).map((s) => (
                    <td key={s}>
                      <Mini c={t.cards[(s - t.leader + 3) % 3]!} win={t.winner === s} />
                      {t.leader === s && (
                        <span class="led" role="img" aria-label="led">
                          ◂
                        </span>
                      )}
                      {t.winner === s && <span class="vh">, took it</span>}
                    </td>
                  ))}
                  {points && <td class="r">{t.points}</td>}
                </tr>
              ))}
            </tbody>
          </table>
          <p class="cap">Gold took the trick, ◂ led to it.</p>
        </>
      )}
    </div>,
  );
}

const Fan = ({ g, s, title }: { g: GameState; s: Seat; title?: ComponentChildren }) => (
  <div>
    <p class="cap">{title ?? <Player seat={s} tags={[role(g, s)]} />}</p>
    {g.hands[s].length ? (
      <Hand
        cards={sortHand(g.hands[s], sortGame(g))}
        size={46}
        align="left"
        label={`cards of the player on your ${SEAT_NAME[s]!.toLowerCase()}`}
      />
    ) : (
      <p class="cap">
        <Both en="no cards left" de="keine Karten mehr" side />
      </p>
    )}
  </div>
);

/** The other hands and the skat; or just the declarer's cards, which lie on the table in an open game. */
function OpenHands({ g, all }: { g: GameState; all: boolean }) {
  if (!all)
    return g.contract?.ouvert && g.declarer !== null && g.declarer !== 0 ? (
      <div class="pz-open is-one">
        <Fan
          g={g}
          s={g.declarer}
          title={
            <Both
              en="The declarer’s cards, open on the table"
              de="Die Karten des Alleinspielers, offen auf dem Tisch"
              side
            />
          }
        />
      </div>
    ) : null;
  return (
    <div class="pz-open">
      <Fan g={g} s={1} />
      <Fan g={g} s={2} />
      {g.skat.length > 0 && (
        <div>
          <p class="cap">{g.pickedUp ? <Label en="Put away" side /> : 'Skat'}</p>
          <Hand cards={sortHand(g.skat, sortGame(g))} size={46} align="left" label="skat" />
        </div>
      )}
    </div>
  );
}

export interface PuzzleTableProps {
  g: GameState;
  /** A finished trick to look at instead of the one in progress. */
  trick?: Trick | null;
  open: boolean;
  past: boolean;
  onPast: () => void;
  /** Your hand. */
  hand: ComponentChildren;
  /** Controls at the lower edge of the table. */
  foot?: ComponentChildren;
  /** The trumps still out are the question, so the table does not tell. */
  covered?: boolean;
}

export function PuzzleTable({ g, trick, open, past, onPast, hand, foot, covered = false }: PuzzleTableProps) {
  const cards: [Card | null, Card | null, Card | null] = [null, null, null];
  const shown = trick ?? { leader: g.leader, cards: g.trick };
  shown.cards.forEach((c, i) => {
    cards[(shown.leader + i) % 3] = c;
  });
  const after = g.contract && !trick && toAct(g) === 0 ? knowledge(viewOf(g, 0)).playersAfter : [];
  const names = perSeat((s) => (
    <Player
      seat={s}
      tags={[
        role(g, s),
        after.includes(s) && (after.length === 2 && after[0] === s ? 'plays next' : 'plays last'),
      ]}
    />
  ));
  const history = g.contract && g.phase !== 'push' && !trick;
  const said = g.tricks.length > 0 ? ' the auction and all tricks' : ' the auction';
  const saidDe = g.tricks.length > 0 ? 'Reizen und alle Stiche ' : 'Reizen ';
  return (
    <div class="table pz-table">
      <Info g={g} past={!!trick} />
      {g.contract ? (
        <div class="pz-trick">
          <TrickTable
            cards={cards}
            names={names}
            leader={shown.cards.length === 0 && g.phase === 'done' ? null : shown.leader}
            winner={trick ? trick.winner : null}
            size="var(--trick, 72px)"
          />
          <Counts g={g} covered={covered} />
        </div>
      ) : (
        <Auction g={g} />
      )}
      {hand}
      {history && (
        <button type="button" class="pz-pastbtn" aria-expanded={past} onClick={onPast}>
          <Both en={(past ? 'Hide' : 'Show') + said} de={saidDe + (past ? 'verdecken' : 'zeigen')} side />
        </button>
      )}
      {past && history && <Past g={g} />}
      <OpenHands g={g} all={open} />
      {foot}
    </div>
  );
}
