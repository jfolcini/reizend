/** The screen: before the deal, the running game, or the result, and whatever panel is open. */
import type { ComponentChildren, RefObject } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Both } from '../../ui/both.tsx';
import { GermanLetters } from '../../ui/cards.tsx';
import { speakInTurn } from '../../ui/speak.tsx';
import { useProgress } from '../progress.ts';
import { SkatBacks } from './Declare.tsx';
import { newWords } from './moment.ts';
import { isOfTheMoment, type Open } from './OpenPanel.tsx';
import { Panel } from './Panel.tsx';
import { ScoreSheet } from './Panels.tsx';
import { Result } from './Result.tsx';
import { Running } from './Running.tsx';
import { Setup } from './Setup.tsx';
import { actionCode, owesAnswer, skipping } from './state.ts';
import { ai } from './store.ts';
import type { Table } from './table.ts';

/** After so many milliseconds of silence somebody says something. */
const LONG_SILENCE = 45_000;

/** Reads new calls and sayings aloud, if the learner wants that. */
function useVoice(table: Table): void {
  const { bubbles, prefs, deal } = table.state;
  const length = deal?.log.length ?? 0;
  // Whatever hangs in the air when the view appears has been said before: another tab was open in between.
  const heard = useRef({ bubbles, length });
  // An auction that is skipped takes place behind closed doors.
  const closed = skipping(table.state);
  useEffect(() => {
    const before = heard.current;
    heard.current = { bubbles, length };
    // After something has been taken back the last words of everybody hang there once more.
    if (!prefs.voice || closed || length < before.length) return;
    const { text, isCall } = newWords(before.bubbles, bubbles);
    if (text) speakInTurn(text, isCall);
  }, [bubbles, length, prefs.voice, closed]);
}

/** Whoever plays with the keyboard finds the focus in his hand when the turn comes round. */
function useKeyboardFocus(yours: boolean, position: string): RefObject<HTMLElement | null> {
  const frame = useRef<HTMLElement>(null);
  const byKey = useRef(false);
  useEffect(() => {
    const onKey = (): void => {
      byKey.current = true;
    };
    const onPointer = (): void => {
      byKey.current = false;
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, []);
  useEffect(() => {
    // The position is not used, but every new one is a new question.
    if (!yours || !byKey.current) return;
    if (document.activeElement && document.activeElement !== document.body) return;
    frame.current
      ?.querySelector<HTMLElement>('.pl-row button:not([aria-disabled="true"]), .pl-big.yes:not(:disabled)')
      ?.focus({ preventScroll: true });
  }, [yours, position]);
  return frame;
}

/** Everything on and around one table. Has to be drawn again whenever the table changes. */
export function TableView({ table, onLeave }: { table: Table; onLeave?: (() => void) | undefined }) {
  const { settings } = useProgress();
  const s = table.state;
  const { game: g, deal } = s;
  const [open, setOpen] = useState<Open>(null);
  const position = deal ? `${deal.base.seed}/${deal.log.map(actionCode).join(' ')}` : '';
  const { myTurn } = table;
  const frame = useKeyboardFocus((myTurn || owesAnswer(s)) && !open, position);
  useVoice(table);

  // A long silence on your side gets a comment now and then.
  const waiting = myTurn && !open && settings.chatter;
  useEffect(() => {
    // The silence begins anew with every position.
    if (!waiting) return;
    const t = setTimeout(() => table.nudge(), LONG_SILENCE);
    return () => clearTimeout(t);
  }, [waiting, position, table]);

  // Whatever was open belongs to a position that is gone,
  useEffect(() => {
    setOpen((o) => (isOfTheMoment(o) ? null : o));
  }, [position]);
  // to a deal that is over, or would lie on top of a question of the memory test.
  const { over } = table;
  const asked = s.quiz?.q;
  useEffect(() => {
    setOpen(null);
  }, [over, deal?.base, asked]);

  const sheet = open?.what === 'sheet' && (
    <Panel title="Score sheet" de="Spielliste" onClose={() => setOpen(null)}>
      <ScoreSheet rows={s.sheet} onClear={() => table.clearSheet()} />
    </Panel>
  );
  const openSheet = (): void => setOpen({ what: 'sheet' });

  if (s.shuffling || skipping(s))
    return (
      <Frame frame={frame} live={s.event}>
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
  if (!g || !deal)
    return (
      <Frame frame={frame}>
        <Setup table={table}>
          {s.sheet.length > 0 && (
            <button type="button" class="btn" onClick={openSheet}>
              <Both side en="Score sheet" de="Spielliste" />
            </button>
          )}
        </Setup>
        {sheet}
      </Frame>
    );
  return (
    <Frame german={settings.germanLetters} frame={frame} live={s.event}>
      {table.over ? (
        <>
          <Result table={table} g={g} d={deal} ai={ai} onSheet={openSheet} onLeave={onLeave} />
          {sheet}
        </>
      ) : (
        <Running
          table={table}
          g={g}
          deal={deal}
          settings={settings}
          position={position}
          open={open}
          onOpen={setOpen}
          onLeave={onLeave}
        />
      )}
    </Frame>
  );
}

function Frame({
  children,
  german = false,
  frame,
  live,
}: {
  children: ComponentChildren;
  german?: boolean;
  frame: RefObject<HTMLElement | null>;
  /** What just happened, for screen readers. The region stays the same on every screen, or nobody would hear the change. */
  live?: string;
}) {
  return (
    <GermanLetters.Provider value={german}>
      <section class="pl" aria-label="Skat table" ref={frame}>
        <p class="vh" aria-live="polite">
          {live}
        </p>
        {children}
      </section>
    </GermanLetters.Provider>
  );
}
