/**
 * No rule covers every position, but two cards always differ in something: who takes the trick, what it costs, what stays in
 * the hand. This file names the difference that speaks for one card and against another. Which difference comes first depends
 * on the kind of decision, and was read off how often the card with the advantage was the better one (docs/coach.md).
 */
import { type Card, cap, isDud, isFull, isJack, pointsOf } from '../engine/index.ts'
import {
  higherOut,
  isLowJack,
  isStopper,
  isWayOut,
  keepsLead,
  kin,
  lowerOut,
  mineOf,
  type RamschPos,
  takes,
} from './ramschRead.ts'
import { allAre, kindOf, many, one, someAre, taker } from './ramschWords.ts'
import { cards, count, howOften, num, odds, onlyOdds, pts, seated, t } from './words.ts'

export interface Contrast {
  id: string
  /** What speaks for the better card, second person. */
  text: string
  /** The same as a thought, first person. */
  think: string
}
type Test = (p: RamschPos, better: Card, other: Card) => Contrast | null

const lengthOf = (p: RamschPos, c: Card): number => mineOf(p, kindOf(c)).length
/** A difference in chance that is worth a sentence. */
const CLEAR = 0.2
/** Points that are worth a sentence: a queen. */
const SOME = 3

/** One card leaves the trick to somebody else, the other one takes it. */
const staysOut: Test = (p, b, x) => {
  if (p.turn === 0 || takes(p, b) > 0 || takes(p, x) < CLEAR) return null
  const points = pts(p.pot + pointsOf(x))
  return {
    id: 'stays-out',
    text:
      p.after.length > 0
        ? `${t(x)} goes on top, and the trick is probably yours: ${points} already. ${t(b)} leaves it to ${taker(p)}.`
        : `${t(x)} takes the trick, ${points}. ${t(b)} leaves it to ${taker(p)}.`,
    think: `Do I want this trick? No. So ${t(b)}, not ${t(x)}.`,
  }
}

/** Both go on top, but one of them can still be beaten. */
const mayLose: Test = (p, b, x) => {
  if (p.turn === 0 || takes(p, b) === 0 || takes(p, x) - takes(p, b) < CLEAR) return null
  const over = higherOut(p, b).slice(-2)
  if (over.length === 0) return null
  return {
    id: 'may-lose',
    text: `Over ${t(b)} somebody may still have to go, with ${cards(over, 'or')}. With ${t(x)} the trick is ${takes(p, x) >= 0.98 ? 'yours for certain' : 'much more likely yours'}.`,
    think: `I have to go on top. Which card can still lose the trick? ${t(b)}, to ${cards(over, 'or')}.`,
  }
}

/** The trick is mine with either card, so the cheaper one is better. */
const cheaper: Test = (p, b, x) => {
  const more = pointsOf(x) - pointsOf(b)
  if (p.turn === 0 || takes(p, b) < CLEAR || takes(p, x) < CLEAR || more < SOME) return null
  const sure = takes(p, b) >= 0.98 && takes(p, x) >= 0.98
  return {
    id: 'cheaper',
    text: `The trick is ${sure ? 'yours either way' : 'probably yours either way'}. ${t(x)} puts ${pts(pointsOf(x))} of your own into it, ${t(b)} ${pointsOf(b) || 'none'}.`,
    think: `The trick is ${sure ? 'mine' : 'probably mine'} in any case. Then I pay as little as possible: ${t(b)}.`,
  }
}

/** Neither takes the trick, and one carries more points away. */
const carriesMore: Test = (p, b, x) => {
  const more = pointsOf(b) - pointsOf(x)
  if (p.turn === 0 || takes(p, b) > 0 || takes(p, x) > 0 || more < SOME) return null
  return {
    id: 'carries-more',
    text: `The trick is not yours, so every point you put on it is one you are rid of: ${pointsOf(b)} with ${t(b)}, ${pointsOf(x) || 'none'} with ${t(x)}.`,
    think: `This trick goes to ${taker(p)}. What can I load onto it? ${t(b)}, ${pointsOf(b)} points.`,
  }
}

/** Leading: nobody else has the suit any more, or nobody can go over. */
const staysOnTop: Test = (p, b, x) => {
  if (p.turn !== 0 || higherOut(p, x).length > 0 || higherOut(p, b).length === 0) return null
  const kind = one(kindOf(x))
  return {
    id: 'stays-on-top',
    text: `${kin(p, x).length > 0 ? `No ${kind} that is out beats ${t(x)}, so it probably keeps you on lead` : `Nobody else has a ${kind} left, so both others throw their worst cards on ${t(x)}`}. ${t(b)} can still lose the trick, to ${cards(higherOut(p, b).slice(-2), 'or')}.`,
    think: `${t(x)} would keep me on lead. ${t(b)} may not.`,
  }
}

/** Leading near the end: one card gets me off lead more often. Early on that does not matter much. */
const leadAway: Test = (p, b, x) => {
  if (p.turn !== 0 || p.left > 5) return null
  const [y, z] = [keepsLead(p, b), keepsLead(p, x)]
  if (z - y < CLEAR || odds(y) === odds(z)) return null
  return {
    id: 'lead-away',
    text: `${t(x)} ${howOften(z, 'leaves', 'you on lead')}, ${t(b)} ${onlyOdds(y, 0.58)}.`,
    think: `Which card gets me off lead more often? ${t(b)} rather than ${t(x)}.`,
  }
}

/** Leading: whoever stays on top pays for the own card too. */
const cheaperLead: Test = (p, b, x) => {
  const more = pointsOf(x) - pointsOf(b)
  if (p.turn !== 0 || more < SOME || keepsLead(p, x) < 0.4) return null
  return {
    id: 'cheaper-lead',
    text: `If the trick stays with you, your own card is in it: ${t(x)} counts ${pointsOf(x)}, ${t(b)} ${pointsOf(b) || 'nothing'}.`,
    think: `If I have to take this trick myself, then with ${pointsOf(b) ? 'a cheap card' : 'nothing in it'}: ${t(b)}.`,
  }
}

/** One of them is worth keeping, because everything that is out in its suit is higher. */
const keepsWayOut: Test = (p, b, x) => {
  // The lowest jack is one too, but as a lead it is no worse early than late.
  const wayOut = (c: Card): boolean => isWayOut(p, c) || (p.turn > 0 && isLowJack(p, c))
  if (p.left <= (p.turn === 0 ? 5 : 2) || !wayOut(x) || wayOut(b)) return null
  return {
    id: 'keeps-the-way-out',
    text: `Keep ${t(x)}: every ${one(kindOf(x))} that is out is higher, so it gets you off lead when you need it. ${t(b)} cannot do that.`,
    think: `${t(x)} is a way out for later. ${t(b)} I can spare.`,
  }
}

/** The last card of a suit opens the door for throwing things away. */
const lastOfSuit: Test = (p, b, x) => {
  if (p.left <= 2 || lengthOf(p, b) !== 1 || lengthOf(p, x) === 1 || isJack(b)) return null
  return {
    id: 'last-of-its-suit',
    text: `${t(b)} is your only ${one(kindOf(b))}. Once it is gone, you can throw away what you like when ${many(kindOf(b))} are led.`,
    think: `${t(b)} stands alone. Without it I am out of ${many(kindOf(b))} and may throw.`,
  }
}

/** One of them is likely to catch a trick later: many cards are out that it would win against. */
const troubleBy =
  (least: number, id: string): Test =>
  (p, b, x) => {
    const [low, other] = [lowerOut(p, b).length, lowerOut(p, x).length]
    if (p.left <= 2 || low < 2 || low - other < (other ? least : 1)) return null
    // On lead, or on top of a trick, the card has to have a chance to go away without the trick.
    if (p.turn === 0 ? higherOut(p, b).length === 0 || isJack(b) || isJack(x) : takes(p, b) > 0.5)
      return null
    return {
      id,
      text: `${t(b)} is the card that catches a trick later: ${someAre(low, kindOf(b))} still out below it, below ${t(x)} ${other ? `only ${num(other)}` : 'none'}.`,
      think: `Which of the two gets me into trouble later? ${t(b)}, with ${num(low)} lower ones out.`,
    }
  }
const trouble = troubleBy(2, 'trouble-later')
const someTrouble = troubleBy(1, 'more-trouble-later')

/** Two fulls to throw: the one without company goes, because nothing can go under in its place. */
const looserFull: Test = (p, b, x) => {
  if (
    p.turn === 0 ||
    !isFull(b) ||
    !isFull(x) ||
    kindOf(b) === kindOf(x) ||
    takes(p, b) > 0 ||
    takes(p, x) > 0
  )
    return null
  const [n, m] = [lengthOf(p, b), lengthOf(p, x)]
  if (n >= m) return null
  const cover = mineOf(p, kindOf(x)).filter((c) => c < x)
  return {
    id: 'the-looser-full',
    text:
      cover.length > 0
        ? `${n === 1 ? `${t(b)} stands alone` : `You have only ${num(n)} ${many(kindOf(b))}`}. ${t(x)} still has ${cards(cover)} beside it, and ${cover.length === 1 ? 'that card' : 'one of them'} can go under when ${many(kindOf(x))} are led.`
        : `You hold ${num(n)} ${n === 1 ? one(kindOf(b)) : many(kindOf(b))} and ${num(m)} ${many(kindOf(x))}. The shorter suit is gone sooner, and then you can throw again.`,
    think: `Two fulls I would like to lose. ${t(b)} has less company, so it goes first.`,
  }
}

/** A trick taken on purpose, because it is cheap. */
const onPurpose: Test = (p, b, x) => {
  if (p.turn === 0 || takes(p, b) < CLEAR || takes(p, x) > 0 || p.pot > 4) return null
  const cost = p.pot + pointsOf(b)
  return {
    id: 'on-purpose',
    text: `You take this one on purpose: ${pts(p.pot)} on the table${p.after.length > 0 ? ' so far' : ''}, and ${t(b)} is out of your hand. Later it could catch a much fatter trick.`,
    think: `${t(b)} takes a trick some day. ${cap(pts(cost))} in all is cheap, so why not now?`,
  }
}

/** Short suits are soon gone. */
const shorter: Test = (p, b, x) => {
  const [n, m] = [lengthOf(p, b), lengthOf(p, x)]
  if (p.left <= 3 || n >= m || isJack(b) || isJack(x) || (p.turn > 0 && takes(p, b) > takes(p, x)))
    return null
  return {
    id: 'shorter-suit',
    text: `You hold ${num(n)} ${n === 1 ? one(kindOf(b)) : many(kindOf(b))} and ${num(m)} ${many(kindOf(x))}. The shorter suit is gone sooner, and then you can throw.`,
    think: `${cap(many(kindOf(b)))} are my shorter suit. The sooner it is gone, the sooner I can throw.`,
  }
}

/** Early on a small card is worth more than a queen or king, which somebody may even take. */
const sparesSmall: Test = (p, b, x) => {
  if (
    p.turn !== 0 ||
    p.left <= 5 ||
    !isDud(x) ||
    isDud(b) ||
    isFull(b) ||
    isJack(b) ||
    higherOut(p, b).length === 0
  )
    return null
  return {
    id: 'spares-the-small-card',
    text: `Small cards are for later: ${t(x)} still gets you under something. ${t(b)} is the kind of card you want to be rid of, and ${cards(higherOut(p, b).slice(-2), 'or')} may even take it.`,
    think: `${t(x)} I will need. ${t(b)} I will not, and somebody may have to go over it.`,
  }
}

/** Jacks are cheapest while the others still have some. The lowest one is another matter, see `lowJack`. */
const jackNow: Test = (p, b, x) => {
  if (
    p.turn !== 0 ||
    !isJack(b) ||
    isJack(x) ||
    p.jacksOut.length < 2 ||
    lowerOut(p, b).length === 0
  )
    return null
  return {
    id: 'jack-while-it-is-cheap',
    text: `${t(b)} takes a trick some day. With ${num(p.jacksOut.length)} jacks still out the others probably have to follow now. Later they throw their aces on it.`,
    think: `When do I want to play ${t(b)}? While the others still have jacks to follow with.`,
  }
}

/** Where many cards are out, the others still have to follow. Where few are out, they throw. */
const moreOut: Test = (p, b, x) => {
  if (p.turn !== 0 || isJack(b)) return null
  const [n, m] = [kin(p, b).length, kin(p, x).length]
  if (n < m + 2) return null
  const suit = many(kindOf(x))
  return {
    id: 'more-of-it-out',
    text: `${cap(count(n, one(kindOf(b)), many(kindOf(b))))} are still out, but ${m ? `only ${count(m, one(kindOf(x)), suit)}` : `no ${one(kindOf(x))}`}. Whoever has none can throw an ace on your ${t(x)}.`,
    think: `In which suit do the others still have to follow? In ${many(kindOf(b))} rather than in ${suit}.`,
  }
}

/** Neighbors in one suit with nothing between them win and lose the same tricks. If one is to go, then the one with points. */
const sameJobMorePoints: Test = (p, b, x) => {
  const more = pointsOf(b) - pointsOf(x)
  if (
    kindOf(b) !== kindOf(x) ||
    isJack(b) ||
    more < SOME ||
    takes(p, b) > 0.8 ||
    keepsLead(p, b) > 0.8
  )
    return null
  if (higherOut(p, b).length !== higherOut(p, x).length) return null
  return {
    id: 'same-job-more-points',
    text: `${t(b)} and ${t(x)} do the same job, because no ${one(kindOf(b))} between them is out. If somebody else takes the trick, the ${pointsOf(b)} points of ${t(b)} go along.`,
    think: `${t(b)} or ${t(x)}? They win and lose the same tricks, so I try to be rid of the one with points.`,
  }
}

/** Nobody else has the suit: such a card can only keep me on lead. */
const stuck: Test = (p, b, x) => {
  if (
    p.turn === 0 ||
    takes(p, b) > 0 ||
    higherOut(p, b).length > 0 ||
    higherOut(p, x).length === 0 ||
    isJack(b) ||
    isJack(x)
  )
    return null
  const kind = one(kindOf(b))
  return {
    id: 'stuck-with-it',
    text: `No ${kind} that is out beats ${t(b)}, so it could only keep you on lead later. ${t(x)} can still lose a trick.`,
    think: `Which of the two would keep me on lead at the end? ${t(b)}. So that one goes.`,
  }
}

/** A small card protects the ace or ten of its suit: as long as I have it, I can go under. */
const guard: Test = (p, b, x) => {
  const big = mineOf(p, kindOf(x)).find((c) => isFull(c) && c > x)
  if (big === undefined || isFull(x) || kindOf(b) === kindOf(x) || kin(p, x).length === 0)
    return null
  return {
    id: 'guards-the-ace',
    text: `${t(x)} protects ${t(big)}: as long as you hold it, you can go under when ${many(kindOf(x))} are led.`,
    think: `Without ${t(x)}, ${t(big)} has nothing to hide behind. ${t(b)} I can spare.`,
  }
}

/** One player has every trick, and only a high card can take one away. Before the last three tricks there is time. */
const stopper: Test = (p, b, x) => {
  if (p.sweeper === null || p.sweeper === p.me || p.turn === 0 || p.left > 3 || takes(p, b) > 0)
    return null
  if (!isStopper(p, x) || isStopper(p, b)) return null
  return {
    id: 'keeps-a-stopper',
    text: `${cap(seated(p.names, p.me, p.sweeper))} has had every trick. Keep ${t(x)}: no ${one(kindOf(x))} that is out beats it, so it may take one before all ten are gone.`,
    think: `If ${seated(p.names, p.me, p.sweeper, 'my')} takes all ten, that is 120. Which card of mine can stop it? ${t(x)}, not ${t(b)}.`,
  }
}

/** The same a little earlier, when it is only sometimes right to think of it. */
const highCardLeft: Test = (p, b, x) => {
  if (p.sweeper === null || p.sweeper === p.me || p.turn === 0 || p.left > 5 || takes(p, b) > 0)
    return null
  if (higherOut(p, x).length > 1 || higherOut(p, x).length >= higherOut(p, b).length) return null
  return {
    id: 'keeps-a-high-card',
    text: `${cap(seated(p.names, p.me, p.sweeper))} has had every trick. ${t(x)} is one of your cards that could still take one, ${t(b)} hardly.`,
    think: `Somebody has to take a trick before all ten are gone. With ${t(x)} I might, with ${t(b)} hardly.`,
  }
}

/** A jack that wins whenever it is played, and a small card to get off lead with afterwards. */
const jackThenOut: Test = (p, b, x) => {
  const exit = p.v.hand.find((c) => c !== x && isWayOut(p, c))
  if (p.turn !== 0 || !isJack(b) || isJack(x) || higherOut(p, b).length > 0 || exit === undefined)
    return null
  return {
    id: 'jack-and-out',
    text: `${t(b)} takes a trick whenever you play it. Do it while you still have ${t(exit)}, which gives the lead away again.`,
    think: `${t(b)} wins, now or later. And then? Then ${t(exit)}, and somebody else is on lead.`,
  }
}

/** The lowest jack gives the lead away, because whoever has another one has to go over it. */
const lowJack: Test = (p, b, x) => {
  if (p.turn !== 0 || !isLowJack(p, b) || isJack(x)) return null
  return {
    id: 'low-jack',
    text: `${t(b)} is a lead that somebody else has to take: ${allAre(higherOut(p, b).length, kindOf(b))} higher.`,
    think: `Who has to go over ${t(b)}? Whoever has a jack. That gets me off lead.`,
  }
}

/** The highest card of a suit in which everybody can still follow. Not a good lead as a rule, but the best time for it. */
const topWhileCheap: Test = (p, b, x) => {
  if (
    p.turn !== 0 ||
    isJack(b) ||
    higherOut(p, b).length > 0 ||
    lowerOut(p, b).length < 4 ||
    kindOf(b) === kindOf(x)
  )
    return null
  return {
    id: 'while-they-follow',
    text: `${t(b)} takes a trick sooner or later. ${cap(someAre(lowerOut(p, b).length, kindOf(b)))} still out, so the others probably follow with small ones now, and not with an ace.`,
    think: `If ${t(b)} has to take a trick, then one with small cards in it. Now.`,
  }
}

/** The same trick for a point or two less. */
const slightlyCheaper: Test = (p, b, x) => {
  const less = pointsOf(x) - pointsOf(b)
  if (kindOf(b) !== kindOf(x) || less <= 0 || (p.turn > 0 && takes(p, b) < CLEAR)) return null
  return {
    id: 'slightly-cheaper',
    text: `${t(b)} does the same job as ${t(x)} and costs ${pts(less)} less.`,
    think: `${t(b)} does what ${t(x)} does, for ${pts(less)} less.`,
  }
}

const LEAD_EARLY: readonly Test[] = [
  staysOnTop,
  sparesSmall,
  sameJobMorePoints,
  trouble,
  lastOfSuit,
  jackNow,
  jackThenOut,
  lowJack,
  keepsWayOut,
  slightlyCheaper,
  shorter,
  someTrouble,
  moreOut,
  cheaperLead,
  guard,
  topWhileCheap,
]
const LEAD_LATE: readonly Test[] = [
  staysOnTop,
  jackNow,
  slightlyCheaper,
  moreOut,
  leadAway,
  trouble,
  cheaperLead,
  someTrouble,
  lastOfSuit,
  shorter,
  lowJack,
  jackThenOut,
  guard,
  topWhileCheap,
  sameJobMorePoints,
]
const FOLLOW: readonly Test[] = [
  stopper,
  trouble,
  stuck,
  staysOut,
  carriesMore,
  cheaper,
  slightlyCheaper,
  mayLose,
  sameJobMorePoints,
  keepsWayOut,
  onPurpose,
  highCardLeft,
]
const THROW: readonly Test[] = [
  stopper,
  looserFull,
  staysOut,
  trouble,
  stuck,
  carriesMore,
  keepsWayOut,
  someTrouble,
  guard,
  onPurpose,
  lastOfSuit,
  sameJobMorePoints,
  shorter,
  highCardLeft,
]

function testsFor(p: RamschPos): readonly Test[] {
  if (p.turn === 0) return p.left > 5 ? LEAD_EARLY : LEAD_LATE
  return p.legal.every((c) => kindOf(c) === p.lead) ? FOLLOW : THROW
}

/** Everything that speaks for `better` and against `other`, most reliable first. */
export const contrasts = (p: RamschPos, better: Card, other: Card): Contrast[] =>
  testsFor(p)
    .map((test) => test(p, better, other))
    .filter((x) => x !== null)
