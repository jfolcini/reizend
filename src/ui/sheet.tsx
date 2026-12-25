/** Development only: all cards on one page. `node scripts/build.ts --only=sheet` */
import './styles.css';
import { useState } from 'preact/hooks';
import { type Card, DECK } from '../engine/cards.ts';
import { GermanLetters, Hand, PlayingCard } from './cards.tsx';

export const page = { title: 'Card sheet', description: 'All cards of the Reizend deck on one page.' };

export default function Sheet() {
  const ranks = [7, 6, 5, 4, 3, 2, 1, 0];
  const [picked, setPicked] = useState<Card>(4);
  return (
    <div style={{ padding: '16px', background: 'var(--f-table)' }}>
      {[3, 2, 1, 0].map((s) => (
        <div key={s} style={{ display: 'flex', gap: '8px', marginBottom: '8px', '--cw': '104px' }}>
          {ranks.map((r) => (
            <PlayingCard key={r} c={s * 8 + r} />
          ))}
          <PlayingCard c={null} />
        </div>
      ))}
      <div style={{ width: '340px', background: 'var(--bg)', padding: '12px' }}>
        <Hand
          cards={DECK.filter((c) => c % 3 === 1).slice(0, 10)}
          size={66}
          picked={[picked]}
          onPick={setPicked}
        />
        <GermanLetters.Provider value={true}>
          <Hand cards={[31, 23, 15, 7, 27, 28, 19, 20, 11, 12, 3, 4]} size={66} />
        </GermanLetters.Provider>
      </div>
    </div>
  );
}
