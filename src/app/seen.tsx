/**
 * What somebody who has paid attention knows by now: who has run out of what, and which aces and tens are gone. The table and
 * the exercises show it in the same way.
 */
import {
  type Card,
  GRAND,
  isVoid,
  type Knowledge,
  knowledge,
  type Lead,
  NULL,
  R10,
  RA,
  RANK_LABEL,
  type Seat,
  SUIT_NAME,
  type Suit,
  TRUMP,
  type View,
} from '../engine/index.ts';
import { SuitIcon } from '../ui/cards.tsx';

/** What a player has shown to be out of. In a suit game the trump suit counts as trumps, and in Null there are none. */
const noneLeft = (k: Knowledge, seat: Seat): Lead[] =>
  ([4, 3, 2, 1, 0] as Lead[]).filter(
    (l) =>
      isVoid(k, seat, l) &&
      !(k.game < GRAND && l === (k.game as number)) &&
      !(l === TRUMP && k.game === NULL),
  );

/** "no ♦": suits a player has shown to be out of, as small symbols. */
export function NoneLeft({ v, seat }: { v: View; seat: Seat }) {
  if (!v.contract || (v.open && seat === v.declarer)) return null;
  const out = noneLeft(knowledge(v), seat);
  if (!out.length) return null;
  const names = out.map((l) => (l === TRUMP ? 'trumps' : SUIT_NAME[l]!));
  return (
    <span class="pl-voids on-card" role="img" aria-label={`none left: ${names.join(', ')}`}>
      no{out.map((l) => (l === TRUMP ? <b key={l}>trump</b> : <SuitIcon key={l} suit={l as Suit} />))}
    </span>
  );
}

const cardAt = (s: Suit, r: number): Card => s * 8 + r;

/** The eight aces and tens. White: still out there. Outlined: yours. Faded: gone. */
export function Fulls({ v, covered = false }: { v: View; covered?: boolean }) {
  const k = knowledge(v);
  return (
    <span class="pl-fulls on-card">
      {([3, 2, 1, 0] as Suit[]).map((s) => (
        <span key={s}>
          {[RA, R10].map((r) => {
            const c = cardAt(s, r);
            const out = k.unseen.includes(c);
            const held = v.hand.includes(c) || !!v.skat?.includes(c);
            return (
              <i key={r} class={covered ? 'hid' : out ? 'out' : held ? 'held' : 'gone'}>
                <em>{covered ? '?' : RANK_LABEL[r]}</em>
                <SuitIcon suit={s} plain={covered || (!out && !held)} />
              </i>
            );
          })}
        </span>
      ))}
    </span>
  );
}
