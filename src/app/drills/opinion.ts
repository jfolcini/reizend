/**
 * What the coach says about a card in an exercise. How good a card is comes with the question, the words come from the
 * coach's rules. Verdict, number, text and thoughts all speak of the same best card, so they cannot contradict each other.
 */
import type { PlayOption } from '../../ai/types.ts';
import { explainPlay } from '../../coach/index.ts';
import { consult } from '../../coach/play.ts';
import { higherOut, type Pos, read, sameCard } from '../../coach/read.ts';
import { type Found, sayingOf } from '../../coach/reasons.ts';
import { LEVELS, type LevelId } from '../../content/levels.ts';
import { type Card, cardText, leadOf, pointsOf, type View } from '../../engine/index.ts';
import type { Outcome } from './climb.ts';
import { type CardQuestion, outcomeOf } from './gen/cards.ts';

type Rule = Found<Pos>;
const speaksFor = (f: Rule, c: Card): boolean => f.hit.pro.includes(c) && f.hit.why(c) !== '';
const warnsOf = (f: Rule, c: Card): boolean => f.hit.con.includes(c) && f.hit.but !== undefined;

/** The strongest warning against a card that does not hit the best one as well. */
const warning = (rules: readonly Rule[], c: Card, best: Card): Rule | undefined =>
  rules.find((f) => warnsOf(f, c) && !f.hit.con.includes(best));

export interface CardOpinion {
  outcome: Outcome;
  text: string;
  best: Card;
  /** What the cards are behind the best one, for the numbers on them. Empty if too little was counted. */
  behind: ReadonlyMap<Card, number>;
  /** First-person steps that lead to the best card. */
  thinking: string[];
  saying: string | null;
}

/** What comes to the coach's mind about a question, whichever card is chosen. */
interface Mind {
  p: Pos;
  /** Every rule that has something to say, the strongest first. */
  rules: readonly Rule[];
  /** First-person steps that lead to the best card. */
  thoughts: readonly string[];
}

/** The coach thinks aloud about the best card. He gets no numbers: those are on the cards already. */
function thinkAloud(q: CardQuestion): string[] {
  const option = (card: Card): PlayOption => ({ card, win: 0.5, points: 60, score: 0 });
  const others = q.legal.filter((c) => c !== q.best);
  return explainPlay(q.view, { samples: 0, options: [q.best, ...others].map(option) }).thinking;
}

const minds = new WeakMap<CardQuestion, Mind>();
function mindOn(q: CardQuestion): Mind {
  const known = minds.get(q);
  if (known) return known;
  const p = read(q.view);
  const mind = { p, rules: consult(p), thoughts: thinkAloud(q) };
  minds.set(q, mind);
  return mind;
}

/** The first thought, if the card that was played is right and the thoughts are about another one. */
export const alsoFine = (mine: Card, best: Card, behind: number): string =>
  behind > 0
    ? `${cardText(mine)} is fine. ${cardText(best)} was even better, by ${behind} in 100.`
    : `${cardText(mine)} is fine, and ${cardText(best)} is just as good.`;

/** What a wrong card costs, in the words of the numbers on the cards. */
const costs = (c: Card, behind: number): string =>
  behind < 90
    ? `${cardText(c)} costs about ${behind} wins in 100.`
    : `${cardText(c)} costs the game, about ${behind} wins in 100.`;

/** The first of these rules that people have a saying for. */
const sayingIn = (...rules: (Rule | undefined)[]): string | null =>
  rules.flatMap((f) => (f && sayingOf(f)) ?? [])[0] ?? null;

type Said = Pick<CardOpinion, 'text' | 'saying'>;

/** The best card itself, or one that does the same job. Of two such cards the rule names one, and its text is about that one. */
const onBest = (q: CardQuestion, main: Rule, chosen: Card): Said => ({
  text: main.named.includes(chosen)
    ? main.hit.why(chosen)
    : `${cardText(chosen)} does the same job as ${cardText(q.best)}. ${main.hit.why(q.best)}`,
  saying: sayingIn(main),
});

/** Another card that is just as right. */
function onGood(q: CardQuestion, main: Rule, own: Rule | undefined, chosen: Card): Said {
  const even = q.behind.get(chosen) === 0 ? 'as good as' : 'almost as good as';
  return {
    text: own
      ? own.hit.why(chosen)
      : `${cardText(chosen)} is ${even} ${cardText(q.best)} here. ${main.hit.why(q.best)}`,
    saying: sayingIn(own ?? main),
  };
}

/** First what is wrong with this card, then what is better, unless the warning has said so already. */
function onWrong(q: CardQuestion, main: Rule, warned: Rule | undefined, chosen: Card): Said {
  const but = warned?.hit.but?.(chosen, q.best) ?? '';
  const better = but.includes(cardText(q.best)) ? '' : main.hit.why(q.best);
  return {
    text: [but, better, costs(chosen, q.behind.get(chosen)!)].filter(Boolean).join(' '),
    saying: sayingIn(warned, main),
  };
}

/** The coach on a card you have chosen. */
export function opinionOn(q: CardQuestion, chosen: Card): CardOpinion {
  const { best, behind } = q;
  const { p, rules, thoughts } = mindOn(q);
  const main = rules.find((f) => speaksFor(f, best));
  if (!main) throw new Error(`No rule speaks for ${cardText(best)}.`);
  const n = behind.get(chosen)!;
  const outcome = outcomeOf(n);
  const base = { outcome, best, behind, thinking: [...thoughts] };
  if (outcome !== 'right') return { ...base, ...onWrong(q, main, warning(rules, chosen, best), chosen) };
  if (chosen === best || sameCard(p, chosen, best)) return { ...base, ...onBest(q, main, chosen) };
  const own = rules.find((f) => speaksFor(f, chosen));
  return { ...base, ...onGood(q, main, own, chosen), thinking: [alsoFine(chosen, best, n), ...thoughts] };
}

/** The strongest rule that recommends something. */
const firstRule = (rules: readonly Rule[]): Rule | undefined =>
  rules.find((f) => f.hit.pro.some((c) => speaksFor(f, c)));

const LEVEL_NO = new Map<LevelId, number>(LEVELS.map((l) => [l.id, l.n]));
/** From this weight on nobody should have to go against a rule without a word about it. */
const LOUD = 0.4;
/** Praise is more delicate: not even a quiet warning may stand against a card that is called right. */
const QUIET = 0.25;

const warnings = (rules: readonly Rule[], c: Card): Rule[] =>
  rules.filter((f) => f.weight >= QUIET && warnsOf(f, c));

/**
 * The first rule that comes to mind here, and the cards it would name. If another rule speaks against some of them, the others
 * come first.
 */
export function firstThought(
  v: View,
): { rule: string; cards: readonly Card[]; clean: readonly Card[] } | null {
  const rules = consult(read(v));
  const rule = firstRule(rules);
  if (!rule) return null;
  const { named, maxim } = rule;
  return { rule: maxim.id, cards: named, clean: named.filter((c) => !warnings(rules, c).length) };
}

/** Of equal strength, and a point apart at most, like ace and ten in one hand. Which of the two it is does not decide a game. */
const nearlySame = (p: Pos, a: Card, b: Card): boolean =>
  leadOf(a, p.game) === leadOf(b, p.game) &&
  higherOut(p, a).length === higherOut(p, b).length &&
  Math.abs(pointsOf(a) - pointsOf(b)) <= 1;

/**
 * Why this is no question to learn from, or null if it is one. There has to be something to choose, and whatever is
 * chosen, the rules have to explain the verdict: the first rule that comes to mind leads to the best card, and no card that
 * a rule recommends is called wrong without a stronger reason.
 */
export function whyUnfair(q: CardQuestion, level: LevelId): string | null {
  const { best } = q;
  const { p, rules } = mindOn(q);
  const main = firstRule(rules);
  if (!main) return 'no rule';
  if (!main.named.includes(best)) return 'the first rule is not among the best';
  if (LEVEL_NO.get(main.maxim.level)! > LEVEL_NO.get(level)!) return 'the rule comes later in the course';

  // Cards that do the same job count as one.
  const kinds = q.legal.filter((c, i) => !q.legal.slice(0, i).some((x) => sameCard(p, x, c)));
  const as = (o: Outcome): Card[] => kinds.filter((c) => outcomeOf(q.behind.get(c)!) === o);
  if (as('wrong').length < Math.min(2, Math.ceil(kinds.length / 3))) return 'too little is wrong';
  if (as('right').length > kinds.length / 2) return 'too much is right';

  // The rule that leads to the answer may name a card in spite of a weaker warning.
  const outdone = (f: Rule, c: Card): boolean => speaksFor(main, c) && main.weight > f.weight;
  const twin = (c: Card): boolean => c !== best && nearlySame(p, c, best);
  if (as('right').some((c) => !twin(c) && warnings(rules, c).some((f) => !outdone(f, c))))
    return 'a rule warns of a card that is right';
  for (const c of [...as('close'), ...as('wrong')]) {
    const against = warning(rules, c, best);
    const missed = !speaksFor(main, c);
    if (!against && !missed) return 'no reason against a card';
    const pro = rules.find((f) => speaksFor(f, c));
    if (
      pro &&
      pro.weight >= LOUD &&
      !(against && against.weight >= pro.weight) &&
      !(missed && main.weight > pro.weight)
    )
      return 'a rule recommends a card that is wrong';
  }
  return null;
}
