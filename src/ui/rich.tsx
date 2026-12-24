import type { JSX } from 'preact';
import { parseCard, type Suit } from '../engine/cards.ts';
import { CardRef, SuitIcon } from './cards.tsx';

/**
 * Tiny markup for text that lives in data files:
 *   ♣J, ♥10     a card in its suit color        ♠    a suit on its own
 *   *Vorhand*   a German word (marked as German for screen readers and speech)
 *   **61**      emphasis
 */
const TOKEN = /(\*\*[^*]+\*\*|\*[^*]+\*|[♦♥♠♣](?:10|[789TJQKA](?![a-z]))?)/g;
const SUITS = '♦♥♠♣';

export function rich(text: string): (string | JSX.Element)[] {
  return text.split(TOKEN).map((part, i) => {
    if (!part) return '';
    if (part.startsWith('**')) return <strong key={i}>{rich(part.slice(2, -2))}</strong>;
    if (part.startsWith('*') && part.length > 2)
      return (
        <i key={i} lang="de">
          {part.slice(1, -1)}
        </i>
      );
    const s = SUITS.indexOf(part[0]!);
    if (s < 0) return part;
    return part.length === 1 ? (
      <SuitIcon key={i} suit={s as Suit} />
    ) : (
      <CardRef key={i} c={parseCard(part)} />
    );
  });
}

/** Renders a string with the tiny markup above. */
export const T = ({ children }: { children: string }) => <>{rich(children)}</>;
