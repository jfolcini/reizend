/** The lessons inside the trainer: the same pages, with a way back, a list of sections, and a bookmark. */
import { type ComponentType, createContext } from 'preact';
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { inlineTitle, type LevelId, level } from '../content/levels.ts';
import { SetGermanWords, SetLetters } from '../lessons/kit.tsx';
import { type Contents, type Place, Where } from '../lessons/place.ts';
import { lessonHref, lessonKey } from './learn-next.ts';
import { markDone, markReading, progress, setSettings } from './progress.ts';
import { InnerHead, settle } from './shell.tsx';
import { Icon } from './shell-icons.tsx';
import { hashOf } from './shell-route.ts';
import './lesson.css';
import { Both } from '../ui/both.tsx';

/** Imported when first opened: every lesson replays its games as soon as it is loaded, and nobody needs all of them. */
export const PAGES: Record<LevelId, () => Promise<{ default: ComponentType }>> = {
  karo: () => import('../lessons/karo.tsx'),
  herz: () => import('../lessons/herz.tsx'),
  pik: () => import('../lessons/pik.tsx'),
  kreuz: () => import('../lessons/kreuz.tsx'),
  kontra: () => import('../lessons/kontra.tsx'),
  grand: () => import('../lessons/grand.tsx'),
  ouvert: () => import('../lessons/ouvert.tsx'),
  ramsch: () => import('../lessons/ramsch.tsx'),
};

const sectionHref = (id: LevelId, part: string): string => hashOf({ at: 'lesson', level: id, part });

interface Reading {
  id: LevelId;
  /** Anchor of the section that is being read; empty above the first one. */
  part: string;
  jump: (anchor: string) => void;
}
const Now = createContext<Reading>({ id: 'karo', part: '', jump: () => undefined });

/** Every address of the lesson, as long as it is read inside the trainer. */
export const inTrainer = (id: LevelId, jump: (anchor: string) => void): Place => ({
  lesson: lessonHref,
  trainer: (screen) => `#${screen}`,
  section: (anchor) => sectionHref(id, anchor),
  jump,
  Head,
});

const setLetters = (germanLetters: boolean): void => setSettings({ germanLetters });
const setGermanWords = (germanWords: boolean): void => setSettings({ germanWords });

export function LessonScreen({ id, part }: { id: LevelId; part?: string | undefined }) {
  const [Page, setPage] = useState<ComponentType | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let here = true;
    void PAGES[id]().then((m) => {
      if (here) setPage(() => m.default);
    });
    return () => {
      here = false;
    };
  }, [id]);

  // Without a new address: the way back leads out of the lesson, not through its sections.
  const jump = useCallback((anchor: string): void => scrollTo(box.current, anchor), []);
  const now = useReader(box, id, part, Page !== null);
  const place = useMemo(() => inTrainer(id, jump), [id, jump]);

  return (
    <div class={`ipage reading lv-${id}`} ref={box}>
      <Now.Provider value={{ id, part: now, jump }}>
        <Where.Provider value={place}>
          <SetLetters.Provider value={setLetters}>
            <SetGermanWords.Provider value={setGermanWords}>
              {Page ? <Page /> : <Head contents={[]} />}
            </SetGermanWords.Provider>
          </SetLetters.Provider>
        </Where.Provider>
      </Now.Provider>
    </div>
  );
}

const scrollTo = (root: HTMLElement | null, anchor: string): void =>
  root?.querySelector(`[id="${CSS.escape(anchor)}"]`)?.scrollIntoView();

/**
 * Follows the reader. Starts at the section that the address asks for, otherwise where the last visit ended, and notes the
 * lesson as read when its foot comes into view. Returns the anchor of the section under the head of the screen.
 */
function useReader(
  box: { current: HTMLElement | null },
  id: LevelId,
  part: string | undefined,
  loaded: boolean,
): string {
  const [now, setNow] = useState('');
  const asked = useRef(part !== undefined);
  useEffect(() => {
    if (!loaded || !part) return;
    scrollTo(box.current, part);
    // From here on the bookmark counts, after a reload as well.
    settle({ at: 'lesson', level: id });
  }, [box, id, part, loaded]);
  useEffect(() => {
    const root = box.current;
    const scroller = root?.closest<HTMLElement>('.app-main');
    if (!loaded || !root || !scroller) return;
    if (!asked.current) {
      scroller.scrollTop = 0;
      const mark = progress().reading[id]?.part;
      if (mark) scrollTo(root, mark);
    }
    asked.current = false;

    const sections = [...root.querySelectorAll<HTMLElement>('.sec[id], .matband[id]')];
    const foot = root.querySelector('#onward');
    let frame = 0;
    const look = (): void => {
      frame = 0;
      // The page may be gone by now; everything in it would seem to lie at the very top.
      if (!root.isConnected) return;
      const { top, bottom } = scroller.getBoundingClientRect();
      const here = sections.filter((s) => s.getBoundingClientRect().top < top + HEAD_ROOM).at(-1)?.id ?? '';
      setNow(here);
      if (foot && foot.getBoundingClientRect().top < bottom) {
        if (!progress().done[lessonKey(id)]) markDone(lessonKey(id));
        if (progress().reading[id]?.part) markReading(id, '');
      } else if (here !== (progress().reading[id]?.part ?? '')) markReading(id, here);
    };
    const onScroll = (): void => {
      frame ||= requestAnimationFrame(look);
    };
    scroller.addEventListener('scroll', onScroll, { passive: true });
    look();
    return () => {
      scroller.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(frame);
    };
  }, [box, id, loaded]);
  return now;
}
/** A section counts as reached when its title has come this close to the top: the head of the screen and a hand's breadth. */
const HEAD_ROOM = 160;

/** Head of the screen. The button opens the list of sections, because in a long text nobody scrolls back to the top. */
function Head({ contents }: { contents: Contents }) {
  const { id, part, jump } = useContext(Now);
  const [open, setOpen] = useState(false);
  const l = level(id);
  const at = contents.findIndex(([anchor]) => anchor === part);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);
  return (
    <div class="rd-head">
      <InnerHead
        back={`#train-${id}`}
        backLabel={`Back to level ${l.n}`}
        title={`Level ${l.n}: ${inlineTitle(l)}`}
        titleDe={`Stufe ${l.n}: ${l.titleDe}`}
      >
        <button
          type="button"
          class="rd-toggle"
          aria-expanded={open}
          aria-controls="rd-contents"
          disabled={contents.length === 0}
          onClick={() => setOpen(!open)}
        >
          <span class="vh">Contents, section </span>
          {contents.length > 0 && `${Math.max(1, at + 1)} of ${contents.length}`}
          <Icon name={open ? 'close' : 'contents'} />
        </button>
      </InnerHead>
      <nav id="rd-contents" class="rd-contents" aria-label="Contents" hidden={!open}>
        <ol>
          {contents.map(([anchor, label, de = label]) => (
            <li key={anchor}>
              <button
                type="button"
                aria-current={anchor === part ? 'true' : undefined}
                onClick={() => {
                  setOpen(false);
                  jump(anchor);
                }}
              >
                <Both en={label} de={de} side />
              </button>
            </li>
          ))}
        </ol>
      </nav>
    </div>
  );
}
