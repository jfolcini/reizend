/**
 * The memory test: one question about what has been seen so far. Every answer follows from the learner's own
 * view, so it is something an attentive player knows, never something hidden.
 */
import {
  type Card,
  cardText,
  isFull,
  isTrump,
  knowledge,
  type Lead,
  leadOf,
  mySideHas,
  NULL,
  onlyJacks,
  RAMSCH,
  type Seat,
  SUIT_NAME,
  SUIT_SYMBOL,
  SUITS,
  type Suit,
  sortHand,
  TRUMP,
  type View,
} from '../../engine/index.ts';
import { nameOf } from './people.ts';

export type MemoryKind =
  'memory-trumps' | 'memory-points' | 'memory-leader' | 'memory-fulls' | 'memory-voids' | 'memory-suits';

export interface MemoryQuestion {
  /** Also the id under which the result is recorded. */
  id: MemoryKind;
  /** Tiny markup of ui/rich.tsx. */
  text: string;
  options: { text: string; card?: Card }[];
  answer: number;
  /** The facts behind the answer. */
  truth: string;
}

type Random = () => number;
const pick = <X>(a: readonly X[], random: Random): X => a[Math.floor(random() * a.length)]!;
const cards = (cs: readonly Card[]): string => cs.map((c) => cardText(c)).join(' ');
const numbers = (max: number): MemoryQuestion['options'] =>
  Array.from({ length: max + 1 }, (_, i) => ({ text: String(i) }));

/** Every card on the table so far, in order. */
const played = (v: View): Card[] => [...v.tricks.flatMap((t) => t.cards), ...v.trick];

function trumps(v: View): MemoryQuestion | null {
  const k = knowledge(v);
  if (k.game === NULL) return null;
  const all = onlyJacks(k.game) ? 4 : 11;
  const mine = v.hand.filter((c) => isTrump(c, k.game)).length;
  const gone = played(v).filter((c) => isTrump(c, k.game)).length;
  const put = v.skat?.filter((c) => isTrump(c, k.game)).length ?? 0;
  const out = k.trumpsOut.length;
  const left = out === 0 ? 'none out' : `**${out}** out: ${cards(sortHand(k.trumpsOut, k.game))}`;
  const skat = !v.skat && v.seat !== v.declarer && out > 0 ? ' One of them may lie in the skat.' : '';
  return {
    id: 'memory-trumps',
    text: 'How many trumps are out?',
    options: numbers(all - mine - put),
    answer: out,
    truth: `${all} trumps, ${gone} played, ${mine} in your hand${put ? `, ${put} in the skat` : ''}. That leaves ${left}.${skat}`,
  };
}

function points(v: View, random: Random): MemoryQuestion | null {
  const k = knowledge(v);
  if (k.game === NULL) return null;
  const mine = mySideHas(v, k);
  const declarer = v.seat === v.declarer;
  const alone = declarer || k.game === RAMSCH;
  const ours = (winner: Seat): boolean => (alone ? winner === v.seat : winner !== v.declarer);
  const steps = v.tricks.filter((t) => ours(t.winner)).map((t) => t.points);
  if (declarer && k.skatPoints) steps.unshift(k.skatPoints);
  if (steps.length < 2) return null;
  const options = new Set([mine]);
  while (options.size < 4) {
    const other = mine + (random() < 0.5 ? -1 : 1) * (2 + Math.floor(random() * 11));
    if (other >= 0 && other <= 120) options.add(other);
  }
  const sorted = [...options].sort((a, b) => a - b);
  return {
    id: 'memory-points',
    text: !alone
      ? 'How many points do you and your partner have?'
      : `How many points do you have${!declarer ? '' : k.skatPoints === null ? ' in tricks' : ', with the skat'}?`,
    options: sorted.map((n) => ({ text: String(n) })),
    answer: sorted.indexOf(mine),
    truth: `${steps.join(' + ')} = **${mine}**${declarer && k.skatPoints ? `, starting with ${k.skatPoints} in the skat` : ''}.`,
  };
}

/** For a Ramsch, where everything turns on who is in front. */
function leader(v: View): MemoryQuestion | null {
  const k = knowledge(v);
  if (k.game !== RAMSCH || v.tricks.length < 3) return null;
  const most = Math.max(...k.points);
  const first = ([0, 1, 2] as Seat[]).filter((s) => k.points[s] === most);
  if (first.length > 1) return null;
  const seats = ([1, 2, 0] as Seat[]).map((s) => ({ s, text: nameOf(s) }));
  return {
    id: 'memory-leader',
    text: 'Who has the most points so far?',
    options: seats.map(({ text }) => ({ text })),
    answer: seats.findIndex(({ s }) => s === first[0]),
    truth: `${seats.map(({ s, text }) => `${text} **${k.points[s]}**`).join(', ')}. The skat still goes to the last trick.`,
  };
}

function fulls(v: View, random: Random): MemoryQuestion | null {
  const k = knowledge(v);
  if (k.game === NULL) return null;
  const gone = played(v).filter(isFull);
  const out = k.fullsOut;
  const askGone = gone.length > 0 && out.length >= 2 && (out.length >= gone.length || random() < 0.6);
  const askOut = !askGone && out.length > 0 && gone.length >= 2;
  if (!askGone && !askOut) return null;
  const right = pick(askGone ? gone : out, random);
  const pool = [...(askGone ? out : gone)];
  const wrong: Card[] = [];
  while (wrong.length < 3 && pool.length) wrong.push(...pool.splice(Math.floor(random() * pool.length), 1));
  const options = [right, ...wrong].sort((a, b) => b - a);
  const when = v.tricks.findIndex((t) => t.cards.includes(right));
  const still = out.length
    ? `Still out: ${cards([...out].sort((a, b) => b - a))}.`
    : 'No full is out any more.';
  return {
    id: 'memory-fulls',
    text: askGone ? 'Which of these fulls is gone?' : 'Which of these fulls is still out?',
    options: options.map((c) => ({ text: cardText(c), card: c })),
    answer: options.indexOf(right),
    truth: askGone && when >= 0 ? `${cardText(right)} fell in trick ${when + 1}. ${still}` : still,
  };
}

/** How it became known that a seat has none left. */
function proof(v: View, seat: Seat, lead: Lead): string | null {
  const game = v.contract!.game;
  const name = lead === TRUMP ? 'trump' : SUIT_NAME[lead]!;
  for (let i = 0; i < v.tricks.length; i++) {
    const t = v.tricks[i]!;
    if (leadOf(t.cards[0]!, game) !== lead) continue;
    const c = t.cards.find((_, j) => (t.leader + j) % 3 === seat)!;
    if (leadOf(c, game) !== lead)
      return `${nameOf(seat)} played ${cardText(c)} on ${name} in trick ${i + 1}.`;
  }
  return null;
}

function voids(v: View, random: Random): MemoryQuestion | null {
  const k = knowledge(v);
  const others = ([0, 1, 2] as Seat[]).filter((s) => s !== v.seat && !(v.open && s === v.declarer));
  if (others.length < 2) return null;
  const outOf = (l: Lead): Card[] => (l === TRUMP ? k.trumpsOut : k.suitOut[l as Suit]);
  // Once every card of a suit has been seen, the question would be trivial.
  const shown = ([0, 1, 2, 3, 4] as Lead[]).filter(
    (l) => outOf(l).length > 0 && others.some((s) => proof(v, s, l)),
  );
  if (!shown.length) return null;
  const lead = pick(shown, random);
  const [a, b] = others as [Seat, Seat];
  const has = [a, b].map((s) => ((k.voids[s] >> lead) & 1) === 1);
  const name = lead === TRUMP ? 'trumps' : `${SUIT_SYMBOL[lead]} ${SUIT_NAME[lead]}`;
  return {
    id: 'memory-voids',
    text: `Who is known to be out of ${name}?`,
    options: [{ text: nameOf(a) }, { text: nameOf(b) }, { text: 'Both' }],
    answer: has[0] && has[1] ? 2 : has[0] ? 0 : 1,
    truth: [a, b]
      .map((s) => proof(v, s, lead))
      .filter(Boolean)
      .join(' '),
  };
}

/** For Null, where neither trumps nor points matter: how many cards of a suit are left out there. */
function suits(v: View, random: Random): MemoryQuestion | null {
  const k = knowledge(v);
  if (k.game !== NULL) return null;
  const s = pick(
    SUITS.filter((x) => played(v).some((c) => leadOf(c, NULL) === x)),
    random,
  );
  if (s === undefined) return null;
  const mine = v.hand.filter((c) => leadOf(c, NULL) === s).length;
  const put = v.skat?.filter((c) => leadOf(c, NULL) === s).length ?? 0;
  const gone = played(v).filter((c) => leadOf(c, NULL) === s).length;
  const out = k.suitOut[s]!;
  return {
    id: 'memory-suits',
    text: `How many ${SUIT_SYMBOL[s]} ${SUIT_NAME[s]} are out?`,
    options: numbers(8 - mine - put),
    answer: out.length,
    truth: `Eight ${SUIT_NAME[s]}, ${gone} played, ${mine} in your hand${put ? `, ${put} in the skat` : ''}. That leaves ${
      out.length ? `**${out.length}** out: ${cards(sortHand(out, NULL))}` : 'none out'
    }.`,
  };
}

const MAKERS: Record<MemoryKind, (v: View, random: Random) => MemoryQuestion | null> = {
  'memory-trumps': trumps,
  'memory-points': points,
  'memory-leader': leader,
  'memory-fulls': fulls,
  'memory-voids': voids,
  'memory-suits': suits,
};

/** A question that makes sense right now, or null. `avoid` keeps two of the same kind from following each other. */
export function memoryQuestion(v: View, random: Random, avoid?: string): MemoryQuestion | null {
  if (!v.contract || v.tricks.length === 0) return null;
  const kinds = (Object.keys(MAKERS) as MemoryKind[])
    .map((kind) => ({ kind, r: random() + (kind === avoid ? 2 : 0) }))
    .sort((x, y) => x.r - y.r);
  for (const { kind } of kinds) {
    const q = MAKERS[kind](v, random);
    if (q && q.options.length > 1) return q;
  }
  return null;
}

/** After which tricks to ask: once in the middle, once later, never predictable to the card. */
export const quizTricks = (random: Random): number[] => [
  3 + Math.floor(random() * 2),
  6 + Math.floor(random() * 2),
];
