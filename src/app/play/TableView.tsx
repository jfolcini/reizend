/** The screen: before the deal, the running game, or the result, and whatever panel is open. */
import type { ComponentChildren, Ref } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { saying } from '../../content/sayings.ts';
import { Both } from '../../ui/both.tsx';
import { GermanLetters } from '../../ui/cards.tsx';
import { speakGerman } from '../../ui/speak.tsx';
import { useProgress } from '../progress.ts';
import { SkatBacks } from './Declare.tsx';
import { isOfTheMoment, type Open } from './OpenPanel.tsx';
import { Panel } from './Panel.tsx';
import { ScoreSheet } from './Panels.tsx';
import { Result } from './Result.tsx';
import { Running } from './Running.tsx';
import { Setup } from './Setup.tsx';
import { actionCode, skipping } from './state.ts';
import { ai } from './store.ts';
import type { Table } from './table.ts';

/** After so many milliseconds of silence somebody says something. */
const LONG_SILENCE = 45_000;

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

/** Whoever plays with the keyboard finds the focus in his hand when the turn comes round. */
function useKeyboardFocus(yours: boolean, position: string): FrameInput {
  const frame = useRef<HTMLElement>(null);
  const byKey = useRef(false);
  useEffect(() => {
    // The position is not used, but every new one is a new question.
    void position;
    if (!yours || !byKey.current) return;
    if (document.activeElement && document.activeElement !== document.body) return;
    frame.current
      ?.querySelector<HTMLElement>('.pl-row button:not([aria-disabled="true"]), .pl-big.yes')
      ?.focus({ preventScroll: true });
  }, [yours, position]);
  return {
    frame,
    onKeyDown: () => {
      byKey.current = true;
    },
    onPointerDown: () => {
      byKey.current = false;
    },
  };
}

/** Everything on and around one table. Has to be drawn again whenever the table changes. */
export function TableView({ table, onLeave }: { table: Table; onLeave?: (() => void) | undefined }) {
  const { settings } = useProgress();
  const s = table.state;
  const { game: g, deal } = s;
  const [open, setOpen] = useState<Open>(null);
  const position = deal ? `${deal.base.seed}/${deal.log.map(actionCode).join(' ')}` : '';
  const { myTurn } = table;
  const input = useKeyboardFocus(myTurn && !open, position);
  useVoice(table);

  // A long silence on your side gets a comment now and then.
  const waiting = myTurn && !open && settings.chatter;
  useEffect(() => {
    void position;
    if (!waiting) return;
    const t = setTimeout(() => table.nudge(), LONG_SILENCE);
    return () => clearTimeout(t);
  }, [waiting, position, table]);

  // Whatever was open belongs to a position that is gone.
  useEffect(() => {
    void position;
    setOpen((o) => (isOfTheMoment(o) ? null : o));
  }, [position]);

  const sheet = open?.what === 'sheet' && (
    <Panel title="Score sheet" de="Spielliste" onClose={() => setOpen(null)}>
      <ScoreSheet rows={s.sheet} onClear={() => table.clearSheet()} />
    </Panel>
  );
  const openSheet = (): void => setOpen({ what: 'sheet' });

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
  if (!g || !deal)
    return (
      <Frame input={input}>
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
    <Frame german={settings.germanLetters} input={input} live={s.event}>
      {table.over ? (
        <>
          <Result table={table} ai={ai} onSheet={openSheet} onLeave={onLeave} />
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

interface FrameInput {
  frame: Ref<HTMLElement> & { current: HTMLElement | null };
  onKeyDown: () => void;
  onPointerDown: () => void;
}

function Frame({
  children,
  german = false,
  input,
  live,
}: {
  children: ComponentChildren;
  german?: boolean;
  input: FrameInput;
  /** What just happened, for screen readers. The region stays the same on every screen, or nobody would hear the change. */
  live?: string;
}) {
  return (
    <GermanLetters.Provider value={german}>
      <section
        class="pl"
        aria-label="Skat table"
        ref={input.frame}
        onKeyDown={input.onKeyDown}
        onPointerDown={input.onPointerDown}
      >
        <p class="vh" aria-live="polite">
          {live}
        </p>
        {children}
      </section>
    </GermanLetters.Provider>
  );
}
