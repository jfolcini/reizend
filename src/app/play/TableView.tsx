/** The screen: before the deal, the running game, or the result, and whatever panel is open. */
import type { ComponentChildren, Ref } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { saying } from '../../content/sayings.ts';
import {
  type Action,
  type Card,
  type GameState,
  GRAND,
  isJack,
  type Seat,
  viewOf,
} from '../../engine/index.ts';
import { Both } from '../../ui/both.tsx';
import { GermanLetters } from '../../ui/cards.tsx';
import { rich } from '../../ui/rich.tsx';
import { speakGerman } from '../../ui/speak.tsx';
import { useProgress } from '../progress.ts';
import { AuctionButtons, auctionText, BigButton } from './Auction.tsx';
import {
  Contract,
  Corners,
  isBad,
  Ladder,
  legalNow,
  Middle,
  MyHand,
  moodOf,
  OpenHand,
  Plate,
  Slip,
  SpeechBubble,
  Strip,
  useRefusal,
} from './Board.tsx';
import { CoachBody, TakeOver, useReveal } from './Coach.tsx';
import { DeclareButton, DeclareMiddle, SkatBacks, useDeclaration } from './Declare.tsx';
import { Icon } from './icons.tsx';
import { kontraText, openingText, pushText } from './opening.ts';
import { Panel } from './Panel.tsx';
import {
  LastTrickBody,
  MenuBody,
  PlayerBody,
  SayingBody,
  ScoreSheet,
  StripHelp,
  YouBody,
} from './Panels.tsx';
import { justLifted, PushButton, PushMiddle } from './Push.tsx';
import { nameOf, PEOPLE, type Regular } from './people.ts';
import { Quiz } from './Quiz.tsx';
import { MoveDetail, Result } from './Result.tsx';
import { Setup } from './Setup.tsx';
import { type Advice, actionCode, type Bubble, goalOf, mayKontra, owesAnswer, skipping } from './state.ts';
import { ai } from './store.ts';
import type { Table } from './table.ts';

type Open =
  | { what: 'coach' | 'menu' | 'sheet' | 'last' | 'strip' | 'you' }
  | { what: 'why'; move: number }
  | { what: 'player'; seat: Regular }
  | { what: 'saying'; id: string; seat: Seat }
  | null;

/** Reads new calls and sayings aloud, if the learner wants that. */
function useVoice(table: Table): void {
  const { bubbles, prefs } = table.state;
  // Whatever hangs in the air when the view appears has been said before: another tab was open in between.
  const said = useRef(Math.max(0, ...bubbles.map((b) => b?.n ?? 0)));
  useEffect(() => {
    for (const b of bubbles) {
      if (!b || b.n <= said.current) continue;
      said.current = b.n;
      if (!prefs.voice || b.seat === 0) continue;
      const text = [b.call?.de, b.say && saying(b.say).de].filter(Boolean).join('. ');
      if (text) void speakGerman(text);
    }
  }, [bubbles, prefs.voice]);
}

/** Everything on and around one table. Has to be drawn again whenever the table changes. */
export function TableView({ table, onLeave }: { table: Table; onLeave?: (() => void) | undefined }) {
  const { settings } = useProgress();
  const s = table.state;
  const g = s.game;
  const [open, setOpen] = useState<Open>(null);
  const key = s.deal ? `${s.deal.base.seed}/${s.deal.log.map(actionCode).join(' ')}` : '';
  const [revealed, reveal] = useReveal(key);
  const d = useDeclaration(g);
  const [refused, refuse] = useRefusal(g);
  const lastTap = useRef(0);
  const close = (): void => setOpen(null);
  useVoice(table);

  // A long silence on your side gets a comment now and then.
  const myTurn = table.myTurn;
  useEffect(() => {
    if (!myTurn || open || !settings.chatter) return;
    const t = setTimeout(() => table.nudge(), 45_000);
    return () => clearTimeout(t);
  }, [myTurn, key, open, settings.chatter, table]);

  // Whatever was open belongs to a position that is gone.
  useEffect(() => {
    if (open?.what === 'coach' || open?.what === 'last' || open?.what === 'why') setOpen(null);
  }, [key]);

  const act = (a: Action): void => {
    setOpen(null);
    table.act(a);
  };

  // Whoever plays with the keyboard finds the focus on something useful when the turn comes round.
  const frame = useRef<HTMLElement>(null);
  const byKey = useRef(false);
  useEffect(() => {
    if (!myTurn || open || !byKey.current) return;
    if (document.activeElement && document.activeElement !== document.body) return;
    frame.current
      ?.querySelector<HTMLElement>('.pl-row button:not([aria-disabled="true"]), .pl-big.yes')
      ?.focus({ preventScroll: true });
  }, [myTurn, key, open]);
  const input = {
    frame,
    onKeyDown: () => {
      byKey.current = true;
    },
    onPointerDown: () => {
      byKey.current = false;
    },
  };

  if (s.shuffling || skipping(s))
    return (
      <Frame input={input} live={s.event}>
        <div class="pl-shuffle" aria-live="polite">
          <SkatBacks
            note={
              <>
                <b lang="de">Mischen</b> shuffling
              </>
            }
          />
        </div>
      </Frame>
    );

  if (!g || !s.deal)
    return (
      <Frame input={input}>
        <Setup table={table}>
          {s.sheet.length > 0 && (
            <button type="button" class="btn" onClick={() => setOpen({ what: 'sheet' })}>
              <Both side en="Score sheet" de="Spielliste" />
            </button>
          )}
        </Setup>
        {open?.what === 'sheet' && (
          <Panel title="Score sheet" de="Spielliste" onClose={close}>
            <ScoreSheet rows={s.sheet} onClear={() => table.clearSheet()} />
          </Panel>
        )}
      </Frame>
    );

  if (table.over)
    return (
      <Frame german={settings.germanLetters} input={input} live={s.event}>
        <Result table={table} ai={ai} onSheet={() => setOpen({ what: 'sheet' })} onLeave={onLeave} />
        {open?.what === 'sheet' && (
          <Panel title="Score sheet" de="Spielliste" onClose={close}>
            <ScoreSheet rows={s.sheet} onClear={() => table.clearSheet()} />
          </Panel>
        )}
      </Frame>
    );

  const v = viewOf(g, 0);
  const mineNow = myTurn && !s.quiz;
  /** A Kontra waits for an answer. */
  const answering = owesAnswer(s) && !s.quiz;
  const legal = mineNow ? legalNow(g) : null;
  const aid = settings.tracker ? (s.prefs.test ? 'test' : 'shown') : 'hidden';
  const covered = aid === 'test' && !(s.quiz && s.quiz.picked !== null);
  const pushing = mineNow && g.phase === 'push';
  /** Two cards of the hand are being chosen. */
  const choosing = pushing && g.skat.length === 0;
  const declaring = mineNow && (g.phase === 'declare' || (g.phase === 'skat' && d.hand) || choosing);
  const last = s.deal.moves.at(-1) ?? null;
  const review = last?.review ?? null;
  // A word about a bid has to be readable, so criticism stays until your first card or the end of the first trick.
  const criticism = !!review && review.verdict !== 'best' && review.verdict !== 'good';
  const fresh =
    g.phase === 'bidding' ||
    ['play', 'declare', 'push', 'shove', 'kontra', 're'].includes(last?.action.type ?? '') ||
    (criticism && g.tricks.length === 0);
  const speaks =
    !!review && fresh && (settings.coach === 'always' || (settings.coach === 'mistakes' && isBad(review)));

  // While a Kontra waits for an answer, the question is Re; which card to lead comes afterwards.
  const advice: Advice | null = answering ? s.doubling && { kind: 'kontra', data: s.doubling } : s.advice;

  // A saying needs the whole width, so the other regular's word steps aside; naming a game needs the whole middle.
  const wide = s.bubbles.find((b) => b?.say && b.seat !== 0);
  const bubbles = s.bubbles.filter(
    (b): b is Bubble =>
      b !== null &&
      !declaring &&
      (!wide || b === wide || b.seat === 0) &&
      // Your own word is only worth showing while the auction runs.
      (b.seat !== 0 || g.phase === 'bidding'),
  );

  const pick = (c: Card): void => {
    // The second tap of a double tap must not play another card.
    const now = Date.now();
    if (now - lastTap.current < 280) return;
    lastTap.current = now;
    if (choosing && isJack(c)) refuse(c);
    else if (declaring) {
      // In a hand game nothing is put away, so a tap on a card means nothing.
      if (!d.hand) d.toggle(c);
    } else if (g.phase !== 'play') return;
    else if (!mineNow) table.hurry();
    else if (legal && !legal.includes(c)) refuse(c);
    else act({ type: 'play', card: c });
  };

  const prompt = refused ? rich(refused) : answering ? rich(kontraText(g.kontra!.by)) : rich(promptFor(g));

  const slip =
    speaks && last && !refused && !answering ? (
      <Slip review={review} onWhy={() => setOpen({ what: 'why', move: last.id })} />
    ) : (
      <Slip text={prompt} />
    );

  const why = open?.what === 'why' ? s.deal.moves.find((m) => m.id === open.move) : undefined;

  return (
    <Frame german={settings.germanLetters} input={input} live={s.event}>
      <div class={`pl-board ph-${declaring ? 'declare' : g.phase}`}>
        <div class="pl-top">
          <Plate
            s={s}
            seat={1}
            mood={moodOf(s, 1)}
            aid={aid === 'shown' || (aid === 'test' && !covered)}
            onOpen={() => setOpen({ what: 'player', seat: 1 })}
          />
          <Contract g={g} />
          <Plate
            s={s}
            seat={2}
            mood={moodOf(s, 2)}
            aid={aid === 'shown' || (aid === 'test' && !covered)}
            onOpen={() => setOpen({ what: 'player', seat: 2 })}
          />
        </div>

        {/* biome-ignore lint/a11y/noStaticElementInteractions: only a shortcut, nothing depends on it */}
        {/* biome-ignore lint/a11y/useKeyWithClickEvents: hurrying is a convenience for fingers */}
        <div class="pl-mid" onClick={() => table.hurry()}>
          {bubbles.map((b) => (
            <SpeechBubble
              key={b.n}
              b={b}
              brief={g.phase === 'play'}
              onRead={() => table.hush(b.n)}
              onOpen={(id) => setOpen({ what: 'saying', id, seat: b.seat })}
            />
          ))}
          {choosing ? (
            <PushMiddle g={g} put={d.put} onTake={d.toggle} />
          ) : declaring ? (
            <DeclareMiddle g={g} d={d} T={rich} />
          ) : g.phase === 'play' || g.phase === 'done' ? (
            <>
              <OpenHand g={g} />
              <Middle s={s} myTurn={mineNow} />
            </>
          ) : (
            <div class="pl-wait0">
              <SkatBacks />
              {g.phase === 'bidding' && <Ladder value={g.bidding.value} />}
            </div>
          )}
          {(g.phase === 'play' || g.phase === 'done') && (
            <Corners s={s} points={aid === 'shown'} onOpen={() => setOpen({ what: 'you' })} />
          )}
          {s.quiz && <Quiz table={table} />}
        </div>

        {(g.phase === 'play' || g.phase === 'done') && aid !== 'hidden' && (
          <Strip v={v} goal={goalOf(g)} covered={covered} onOpen={() => setOpen({ what: 'strip' })} />
        )}
        {(!declaring || refused) && slip}

        {g.phase === 'bidding' && <AuctionButtons g={g} onAct={act} />}
        {mineNow && g.phase === 'skat' && !d.hand && (
          <div class="pl-bigs">
            <BigButton de="Hand" en="play without it" onClick={() => d.set({ hand: true })} />
            <BigButton de="Aufnehmen" en="pick up the skat" yes onClick={() => act({ type: 'pickup' })} />
          </div>
        )}
        {answering && (
          <div class="pl-bigs">
            <BigButton de="Weiter" en="play on" onClick={() => table.playOn()} />
            <BigButton de="Re" en="double again" yes onClick={() => act({ type: 're' })} />
          </div>
        )}
        {pushing && !choosing && (
          <div class="pl-bigs">
            <BigButton de="Schieben" en="unseen, counts double" onClick={() => act({ type: 'shove' })} />
            <BigButton de="Aufnehmen" en="look at the skat" yes onClick={() => act({ type: 'pickup' })} />
          </div>
        )}
        {choosing && (
          <div class="pl-bigs">
            <PushButton g={g} put={d.put} onGo={(cards) => act({ type: 'push', cards })} />
          </div>
        )}
        {declaring && !choosing && (
          <div class="pl-bigs">
            {d.hand && (
              <BigButton
                de="Zurück"
                en="back"
                onClick={() => d.set({ hand: false, game: null, ouvert: false })}
              />
            )}
            <DeclareButton d={d} onGo={act} />
          </div>
        )}

        <div class="pl-bar">
          <button
            type="button"
            class="pl-act icon"
            aria-label="Menu"
            onClick={() => setOpen({ what: 'menu' })}
          >
            <Icon name="menu" />
          </button>
          <button
            type="button"
            class={`pl-act${speaks && isBad(review) ? ' offer' : ''}`}
            disabled={!table.canTakeBack}
            onClick={() => table.takeBack()}
          >
            <Icon name="back" />
            <Both en="Take back" de="zurück" />
          </button>
          {mayKontra(g) && !s.quiz ? (
            <button type="button" class="pl-act kontra" onClick={() => act({ type: 'kontra', seat: 0 })}>
              <Both en="Double" de="Kontra" />
            </button>
          ) : (
            g.phase === 'play' && (
              <button
                type="button"
                class="pl-act last"
                disabled={g.tricks.length === 0}
                aria-label="Last trick"
                onClick={() => setOpen({ what: 'last' })}
              >
                <Icon name="trick" />
                <Both en="Last trick" de="letzter Stich" />
              </button>
            )
          )}
          <button
            type="button"
            class="pl-act coach"
            disabled={!mineNow && !answering}
            onClick={() => setOpen({ what: 'coach' })}
          >
            <Both en="Coach" de="Trainer" />
          </button>
        </div>

        <MyHand
          g={g}
          label="Your cards"
          {...(declaring && d.game !== null ? { game: d.game } : {})}
          onPick={pick}
          legal={choosing ? g.hands[0].filter((c) => !isJack(c)) : legal}
          dealing={s.deal.log.length === 0 && s.deal.base.phase === 'bidding'}
          without={declaring ? d.put : []}
          fresh={g.phase === 'declare' && g.declarer === 0 ? g.dealt.skat : justLifted(g)}
        />
      </div>

      {open?.what === 'coach' && (
        <Panel
          title="Coach"
          de="der Trainer"
          onClose={close}
          foot={revealed && advice && <TakeOver g={g} advice={advice} onAct={act} />}
        >
          <CoachBody
            g={g}
            position={key}
            advice={advice}
            doubling={s.doubling}
            open={revealed}
            onOpen={reveal}
          />
        </Panel>
      )}
      {open?.what === 'why' && why && (
        <Panel
          title="Your last decision"
          de="deine letzte Entscheidung"
          onClose={close}
          foot={
            <button
              type="button"
              class="btn primary"
              onClick={() => {
                close();
                table.rewind(why.id);
              }}
            >
              <Both side en="Take back and try again" de="zurücknehmen" />
            </button>
          }
        >
          <MoveDetail d={s.deal} m={why} />
        </Panel>
      )}
      {open?.what === 'menu' && (
        <Panel title="At the table" de="am Tisch" onClose={close}>
          <MenuBody
            table={table}
            settings={settings}
            onSheet={() => setOpen({ what: 'sheet' })}
            onDone={close}
            onLeave={onLeave}
          />
        </Panel>
      )}
      {open?.what === 'sheet' && (
        <Panel title="Score sheet" de="Spielliste" onClose={close}>
          <ScoreSheet rows={s.sheet} />
        </Panel>
      )}
      {open?.what === 'last' && (
        <Panel title="The last trick" de="der letzte Stich" onClose={close}>
          <LastTrickBody g={g} />
        </Panel>
      )}
      {open?.what === 'player' && (
        <Panel title={PEOPLE[open.seat].name} onClose={close}>
          <PlayerBody g={g} seat={open.seat} voids={aid === 'shown'} />
        </Panel>
      )}
      {open?.what === 'you' && (
        <Panel title="You" de="du" onClose={close}>
          <YouBody g={g} skipped={!!s.deal.skip} />
        </Panel>
      )}
      {open?.what === 'saying' && (
        <Panel title="What they say" de="die Sprüche" onClose={close}>
          <SayingBody id={open.id} seat={open.seat} />
        </Panel>
      )}
      {open?.what === 'strip' && (
        <Panel title="Memory aid" de="die Merkhilfe" onClose={close}>
          <StripHelp aid={aid} game={g.contract?.game ?? GRAND} />
        </Panel>
      )}
    </Frame>
  );
}

/** What happens next, in one or two sentences. */
function promptFor(g: GameState): string {
  const who = g.declarer === null ? '' : nameOf(g.declarer);
  switch (g.phase) {
    case 'bidding':
      return auctionText(g);
    case 'push':
      return g.ramsch?.turn === 0 && g.skat.length === 0 ? '' : pushText(g);
    case 'skat':
      return g.declarer === 0
        ? `The game is yours at ${g.bid}. Take the two cards, or play from the hand?`
        : `${who} gets the game at ${g.bid}.`;
    case 'declare':
      return g.declarer === 0 ? '' : `${who} is putting two cards away.`;
    default:
      return g.tricks.length === 0 ? openingText(g) : '';
  }
}

function Frame({
  children,
  german,
  input,
  live,
}: {
  children: ComponentChildren;
  german?: boolean;
  input?: { frame: Ref<HTMLElement>; onKeyDown: () => void; onPointerDown: () => void };
  /** What just happened, for screen readers. The region stays the same on every screen, or nobody would hear the change. */
  live?: string;
}) {
  return (
    <GermanLetters.Provider value={german ?? false}>
      <section
        class="pl"
        aria-label="Skat table"
        ref={input?.frame ?? null}
        onKeyDown={input?.onKeyDown}
        onPointerDown={input?.onPointerDown}
      >
        <p class="vh" aria-live="polite">
          {live}
        </p>
        {children}
      </section>
    </GermanLetters.Provider>
  );
}
