import '../ui/base.css';
import { PlayScreen } from './play/index.tsx';

export const page = {
  title: 'Reizend: Skat trainer',
  description:
    'Skat trainer in English: a seven-level path with drills, puzzles, annotated games, a phrasebook of German table talk, and full games against two computer players with a coach who explains every card.',
  rerender: true,
};

export default function App() {
  return <PlayScreen />;
}
