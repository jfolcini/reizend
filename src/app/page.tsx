/** The trainer: one frame, four tabs, and a screen for every address. */
import '../ui/styles.css';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { GAMES } from '../content/games/index.ts';
import { inlineTitle, level } from '../content/levels.ts';
import { positionOf } from '../content/scenario.ts';
import { GermanLetters } from '../ui/cards.tsx';
import { GermanWords } from '../ui/gloss.tsx';
import { DRILLS } from './drills/index.tsx';
import { PathScreen } from './learn.tsx';
import { lessonKey } from './learn-next.ts';
import { LessonScreen } from './lesson.tsx';
import { OptionsScreen } from './options.tsx';
import { PhrasesScreen } from './phrases.tsx';
import { PlayScreen } from './play/index.tsx';
import { connectStore, markDone, useProgress } from './progress.ts';
import { PuzzleScreen } from './scenario.tsx';
import { go, InnerHead, Missing, Net, placeBefore, Shell, scenarioById, useRoute } from './shell.tsx';
import { hashOf, parseRoute, type Route } from './shell-route.ts';
import { LevelScreen, TrainScreen } from './train.tsx';
import { MixedScreen } from './train-mixed.tsx';
import { GameScreen } from './walk.tsx';
import './app.css';

export const page = {
  title: 'Reizend: Skat trainer',
  description:
    'Learn and practice Skat in English: eight lessons, drills, puzzles, annotated games, a phrasebook of German table talk, and full games against two computer players with a coach who explains every card. Looks like a brown pub table with beer mats and hand-drawn playing cards.',
  rerender: true,
};

function DrillScreen({ id }: { id: string }) {
  const d = DRILLS.find((x) => x.id === id);
  if (!d) return <Missing what="drill" />;
  const l = level(d.level);
  return (
    <div class={`ipage lv-${d.level}`}>
      <InnerHead
        back={`#train-${d.level}`}
        backLabel={`Back to level ${l.n}`}
        title={d.title}
        titleDe={d.titleDe}
      />
      <div class="drillbox">
        <d.Component key={id} />
      </div>
    </div>
  );
}

const toPath = (): void => go({ at: 'path' });

/** Plays out the position of a puzzle. The table is set up once per position, so hand over the same object. */
function PuzzleTable({ id }: { id: string }) {
  const s = scenarioById(id);
  const from = useMemo(() => s && positionOf(s), [s]);
  // Out of a mixed set and back into it; from anywhere else to the puzzle itself.
  const [back] = useState<Route>(placeBefore() === '#mixed' ? { at: 'mixed' } : { at: 'puzzle', id });
  return from ? <PlayScreen from={from} onLeave={() => go(back)} /> : <Missing what="position" />;
}

function Screen({ route: r }: { route: Route }) {
  switch (r.at) {
    case 'path':
      return <PathScreen />;
    case 'train':
      return <TrainScreen />;
    case 'level':
      return <LevelScreen id={r.level} />;
    case 'lesson':
      return <LessonScreen key={r.level} id={r.level} part={r.part} />;
    case 'mixed':
      return <MixedScreen />;
    case 'puzzle':
      return <PuzzleScreen id={r.id} />;
    case 'game':
      return <GameScreen key={r.id} id={r.id} />;
    case 'drill':
      return <DrillScreen id={r.id} />;
    case 'play':
      return r.from ? (
        <PuzzleTable key={r.from} id={r.from} />
      ) : (
        <PlayScreen key="table" wish={r.wish} onLeave={toPath} />
      );
    case 'phrases':
      return <PhrasesScreen part={r.part} />;
    case 'options':
      return <OptionsScreen />;
  }
}

/** Whoever opens the app at "#train-karo" comes from the foot of that lesson on its own page, and has read it. */
function noteArrival(): void {
  const r = parseRoute(location.hash);
  const nav = performance.getEntriesByType?.('navigation')[0] as PerformanceNavigationTiming | undefined;
  if (r.at === 'level' && nav?.type !== 'reload') markDone(lessonKey(r.level));
}

/** What the browser calls this screen, for its history and bookmarks. */
function titleOf(r: Route): string {
  const name = {
    path: '',
    train: 'practice',
    level: r.at === 'level' ? level(r.level).de : '',
    lesson: r.at === 'lesson' ? `level ${level(r.level).n}, ${inlineTitle(level(r.level))}` : '',
    mixed: 'mixed set',
    puzzle: r.at === 'puzzle' ? scenarioById(r.id)?.title : '',
    game: r.at === 'game' ? GAMES.find((g) => g.id === r.id)?.title : '',
    drill: r.at === 'drill' ? DRILLS.find((d) => d.id === r.id)?.title : '',
    play: 'the table',
    phrases: 'phrasebook',
    options: 'options',
  }[r.at];
  return name ? `Reizend: ${name}` : page.title;
}

export default function App() {
  const route = useRoute();
  const { settings } = useProgress();
  useEffect(() => {
    document.title = titleOf(route);
  }, [route]);
  useEffect(() => {
    // First what other devices know, then what is new: otherwise a fresh device would overrule their settings.
    void connectStore().then(noteArrival);
  }, []);
  return (
    <GermanLetters.Provider value={settings.germanLetters}>
      <GermanWords.Provider value={settings.germanWords}>
        <Shell route={route}>
          <Net name={hashOf(route)}>
            <Screen route={route} />
          </Net>
        </Shell>
      </GermanWords.Provider>
    </GermanLetters.Provider>
  );
}
