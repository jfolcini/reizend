/**
 * The exercises about one card: leads, and what to put on partner's trick. Their questions are dealt and counted in advance
 * (scripts/deal-drills.ts), so every single one a learner can get is checked here, with every card he can choose.
 */
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import { recount } from '../scripts/deal-drills.ts';
import {
  type CardQuestion,
  drawn,
  firstLead,
  fromLine,
  grandLead,
  laterLead,
  looksOf,
  nullLead,
  outcomeOf,
  partnersTrick,
  toLine,
} from '../src/app/drills/gen/cards.ts';
import { stream } from '../src/app/drills/gen/common.ts';
import { DRILLS } from '../src/app/drills/index.tsx';
import { type CardOpinion, firstThought, opinionOn, whyUnfair } from '../src/app/drills/opinion.ts';
import { STACKS } from '../src/app/drills/stacks.ts';
import { consult, maxim } from '../src/coach/play.ts';
import { read, sameCard } from '../src/coach/read.ts';
import type { LevelId } from '../src/content/levels.ts';
import { saying } from '../src/content/sayings.ts';
import {
  type Card,
  cardText,
  type GameState,
  GRAND,
  isFull,
  isTrump,
  leadOf,
  NULL,
  pointsOf,
  rng,
  type Seat,
  SUIT_NAME,
  suitOf,
  TRUMP,
  toAct,
  viewOf,
  winningIndex,
} from '../src/engine/index.ts';

type Id = keyof typeof STACKS;
const LEVEL: Record<Id, LevelId> = {
  'first-lead': 'kontra',
  'smear-or-save': 'kontra',
  'lead-no-trump': 'grand',
};
const ids = Object.keys(STACKS) as Id[];

interface Case {
  id: Id;
  step: number;
  line: string;
  q: CardQuestion;
  at: string;
}
const cases: Case[] = ids.flatMap((id) =>
  STACKS[id].steps.flatMap((lines, i) =>
    lines.map((line, n) => ({
      id,
      step: i + 1,
      line,
      q: fromLine(line),
      at: `${id}, step ${i + 1}, no. ${n}`,
    })),
  ),
);
/** Every question with every card. */
const each = (f: (o: CardOpinion, c: Card, x: Case) => void): void => {
  for (const x of cases) for (const c of x.q.legal) f(opinionOn(x.q, c), c, x);
};

describe('positions', () => {
  const SEEDS = 200;
  const deals = (make: (r: () => number) => GameState, name: string): GameState[] =>
    Array.from({ length: SEEDS }, (_, n) => make(stream(name, n)));
  const defends = (g: GameState): void => {
    expect(g.phase).toBe('play');
    expect(toAct(g)).toBe(0);
    expect(g.declarer).not.toBe(0);
    expect(g.contract).toMatchObject({ hand: false, ouvert: false });
  };

  it('a first lead: you hold ten cards, sit in forehand and defend, against a suit game, a Grand or a Null', () => {
    for (const [make, fits] of [
      [firstLead, (game: number) => game < GRAND],
      [grandLead, (game: number) => game === GRAND],
      [nullLead, (game: number) => game === NULL],
    ] as const)
      for (const g of deals(make, 'first')) {
        defends(g);
        expect(g.tricks).toHaveLength(0);
        expect(g.trick).toHaveLength(0);
        expect(g.hands[0]).toHaveLength(10);
        expect(fits(g.contract!.game)).toBe(true);
      }
  });

  it('a later lead: your first one, after you have won an early trick of a suit game', () => {
    for (const g of deals(laterLead, 'later')) {
      defends(g);
      expect(g.contract!.game).toBeLessThan(GRAND);
      expect(g.trick).toHaveLength(0);
      expect(g.tricks.length).toBeGreaterThan(0);
      expect(g.tricks.length).toBeLessThanOrEqual(5);
      expect(g.tricks.at(-1)!.winner).toBe(0);
      expect(g.tricks.every((t) => t.leader !== 0)).toBe(true);
    }
  });

  it('partner’s trick: partner is winning, you can give points or keep them, and nobody but the declarer comes after you', () => {
    for (const g of deals(partnersTrick, 'smear').slice(0, 60)) {
      defends(g);
      const { game } = g.contract!;
      expect(game).toBeLessThan(GRAND);
      const top = (g.leader + winningIndex(g.trick, game)) % 3;
      expect([0, g.declarer]).not.toContain(top);
      if (g.trick.length === 1) expect(g.declarer).toBe(1);
      const lead = leadOf(g.trick[0]!, game);
      const follow = g.hands[0].filter((c) => leadOf(c, game) === lead);
      const legal = follow.length ? follow : g.hands[0];
      expect(legal.some(isFull) && legal.some((c) => pointsOf(c) < 5)).toBe(true);
    }
  });

  it('survive being written down: what you know is the same, card by card and bid by bid', () => {
    for (const make of [firstLead, laterLead, grandLead, nullLead, partnersTrick])
      for (const g of deals(make, 'line').slice(0, 40)) {
        const view = viewOf(g, 0);
        const behind = new Map(view.hand.map((c, i) => [c, 3 * i]));
        const best = view.hand[0]!;
        const q = fromLine(toLine(g, best, behind));
        expect({ ...q.view }).toEqual({ ...view });
        expect(q.best).toBe(best);
        expect(new Map(q.behind)).toEqual(behind);
      }
  });
});

/** Questions per step at least. More are being dealt. */
const MANY = 10;
/** The same for each of two kinds that a step mixes. */
const SOME = 3;

describe('the stacks', () => {
  it('hold enough different questions for every step', () => {
    for (const id of ids)
      for (const [i, lines] of STACKS[id].steps.entries()) {
        console.log(`${id}, step ${i + 1}: ${lines.length} questions`);
        expect(lines.length, `${id}, step ${i + 1}`).toBeGreaterThanOrEqual(MANY);
      }
    const lines = cases.map((x) => x.line.split(' ').slice(0, -1).join(' '));
    expect(new Set(lines).size).toBe(lines.length);
  });

  it('are gone through from the first question to the last before one comes back, and then it has other suits', () => {
    const written = (q: CardQuestion): string => toLine(q.state, q.best, q.behind);
    for (const [id, most] of [
      ['first-lead', 6],
      ['lead-no-trump', 24],
    ] as const) {
      const [lines] = STACKS[id].steps as [readonly string[]];
      const n = lines.length;
      const all = Array.from({ length: most * n }, (_, i) => written(drawn(lines, 1000 * n + i)));
      const deals = (from: number): Set<unknown> =>
        new Set(all.slice(from, from + n).map((x) => x.split(' ')[0]));
      expect(deals(0).size).toBe(n);
      expect(deals(n)).toEqual(deals(0));
      // Every question in each of its looks, and most of them have more than one.
      const looks = lines.map(looksOf);
      expect(new Set(all).size).toBe(looks.reduce((x, y) => x + y, 0));
      expect(looks.filter((x) => x === most).length).toBeGreaterThan(n / 2);
    }
  });

  it('keep their suits if a bid points to one: nobody goes to 22 without spades', () => {
    for (const { line, q, at } of cases) {
      const { history } = q.state.bidding;
      const highest = Math.max(...history.flatMap((x) => ('value' in x && x.value ? [x.value] : [])), 0);
      if (highest > 18) expect(looksOf(line), at).toBe(1);
      else expect(looksOf(line), at).toBeGreaterThan(1);
    }
  });

  const sorted = (xs: readonly number[]): number[] => [...xs].sort((a, b) => a - b);
  it('are the same problem in other suits: same trumps, same tricks, and every card worth the same', () => {
    for (const { line, q, at } of cases) {
      const { game } = q.state.contract!;
      const problem = ({ state, view, hand, behind }: CardQuestion): unknown => ({
        trumps: state.hands.map((ten) => sorted(ten.filter((c) => isTrump(c, game)))),
        lengths: state.hands.map((ten) =>
          sorted([0, 1, 2, 3].map((s) => ten.filter((c) => leadOf(c, game) === s).length)),
        ),
        tricks: state.tricks.map((t) => [t.leader, t.winner, t.points, t.cards.map((c) => c % 8)]),
        points: sorted(hand.map(pointsOf)),
        bid: [view.bid, state.bidding.value],
        worth: [...behind].map(([c, n]) => [c % 8, n]),
      });
      for (let look = 0; look < looksOf(line); look++)
        expect(problem(fromLine(line, look)), `${at}, look ${look}`).toEqual(problem(q));
      expect(fromLine(line).view, at).toEqual(q.view);
    }
  });

  it('ask about suit games only in level 5, about Grand and Null only in level 6', () => {
    for (const { id, step, q, at } of cases) {
      const { game } = q.state.contract!;
      if (id !== 'lead-no-trump') expect(game, at).toBeLessThan(GRAND);
      else expect(step === 1 ? [GRAND] : step === 2 ? [NULL] : [GRAND, NULL], at).toContain(game);
    }
    const last = cases.filter((x) => x.id === 'lead-no-trump' && x.step === 3);
    for (const game of [GRAND, NULL])
      expect(last.filter((x) => x.q.state.contract!.game === game).length).toBeGreaterThanOrEqual(SOME);
  });

  it('get harder: clear cases, closer ones, then from any seat and with long hands', () => {
    const mean = (id: Id, step: number): number => {
      const all = cases.filter((x) => x.id === id && x.step === step);
      const cost = all.map(({ q }) => {
        const others = q.legal.filter((c) => c !== q.best).map((c) => Math.min(15, q.behind.get(c)!));
        return others.reduce((a, b) => a + b, 0) / others.length;
      });
      return cost.reduce((a, b) => a + b, 0) / cost.length;
    };
    expect(mean('first-lead', 1)).toBeGreaterThan(mean('first-lead', 2) + 1);
    expect(mean('smear-or-save', 1)).toBeGreaterThan(mean('smear-or-save', 2) + 1);
    for (const { id, step, q, at } of cases) {
      if (id === 'first-lead') expect(q.view.tricks.length > 0, at).toBe(step === 3);
      if (id === 'smear-or-save') expect(q.hand.length >= 7, at).toBe(step === 3);
      if (id === 'smear-or-save' && step === 1) expect(q.view.trick, at).toHaveLength(2);
    }
    // Both orders of the players turn up often enough.
    for (const step of [1, 2, 3])
      for (const declarer of [1, 2] as Seat[])
        expect(
          cases.filter((x) => x.id === 'first-lead' && x.step === step && x.q.state.declarer === declarer)
            .length,
          `step ${step}, declarer ${declarer}`,
        ).toBeGreaterThanOrEqual(SOME);
  });
});

describe('no question without a reason', () => {
  it('the first rule that comes to mind leads to the best card, and nothing that a rule praises is wrong without one, in any suit', () => {
    // The script looks at all suits before it writes a stack. Two of them, always others, are enough to see that it did.
    for (const [n, { id, line, at }] of cases.entries())
      for (const look of [0, 1 + n])
        expect(whyUnfair(fromLine(line, look), LEVEL[id]), `${at}, look ${look}`).toBeNull();
  });

  it('a rule speaks against a right card only if a stronger one names it, or if the best card is its twin', () => {
    let twins = 0;
    for (const { q, at } of cases) {
      const rules = consult(read(q.view));
      for (const c of q.legal) {
        if (outcomeOf(q.behind.get(c)!) !== 'right') continue;
        const pro = rules.find((f) => f.hit.pro.includes(c));
        const against = rules.filter((f) => f.weight >= 0.25 && f.hit.con.includes(c) && f.hit.but);
        const twin = suitOf(c) === suitOf(q.best) && Math.abs(pointsOf(c) - pointsOf(q.best)) === 1;
        if (twin && against.length) twins++;
        for (const f of against)
          expect(twin || (pro && pro.weight > f.weight), `${at}, ${cardText(c)}: ${f.maxim.id}`).toBe(true);
      }
    }
    // The ten beside its own ace, for example: the ace is a point better, and the ten is no mistake.
    expect(twins).toBeGreaterThan(5);
  });

  it('of two good cards the one no rule speaks against is called the best', () => {
    for (const { q, at } of cases) {
      const { cards, clean } = firstThought(q.view)!;
      expect(cards, at).toContain(q.best);
      if (!clean.includes(q.best)) for (const c of clean) expect(q.behind.get(c), at).toBeGreaterThan(1);
    }
  });

  it('is thrown out if there is nothing to choose, no rule, or a rule against the answer', () => {
    const { q } = cases.find((x) => x.id === 'first-lead')!;
    const level = LEVEL['first-lead'];
    const all = (n: number): CardQuestion => ({ ...q, behind: new Map(q.legal.map((c) => [c, n])) });
    expect(whyUnfair(all(0), level)).toBe('too little is wrong');
    const trump = q.legal.find((c) => leadOf(c, q.state.contract!.game) === TRUMP)!;
    expect(whyUnfair({ ...q, best: trump }, level)).toBe('the first rule is not among the best');
    // The rules of level 5 are news to somebody who is still in level 4.
    expect(whyUnfair(q, 'kreuz')).toBe('the rule comes later in the course');
    const praised = new Map(q.behind);
    for (const c of q.legal) if (c !== q.best && c !== trump) praised.set(c, 12);
    praised.set(trump, 0);
    const warned = consult(read(q.view)).some((f) => f.weight >= 0.25 && f.hit.con.includes(trump));
    expect(whyUnfair({ ...q, behind: praised }, level)).toBe(
      warned ? 'a rule warns of a card that is right' : null,
    );
  });

  it('every verdict has words: a rule of the coach, never the simulation', () => {
    each(({ text, thinking, saying: id }, c, { at }) => {
      const where = `${at}, ${cardText(c)}: ${text}`;
      expect(text.length, where).toBeGreaterThan(30);
      expect(`${text} ${thinking.join(' ')}`, where).not.toMatch(
        /[Ss]imulation|No rule|undefined|null|NaN|\[object|\s{2,}|\s[,.:;]|\.\.|, \.|!/,
      );
      expect(text, where).toMatch(/\.$/);
      expect(thinking.length, where).toBeGreaterThan(1);
      if (id) saying(id);
    });
  });
});

describe('one measure for one thing', () => {
  it('the verdict follows from the number on the card', () => {
    each(({ outcome, behind, best }, c, { q, at }) => {
      const n = behind.get(c)!;
      expect(outcome, at).toBe(n <= 3 ? 'right' : n >= 7 ? 'wrong' : 'close');
      expect(outcomeOf(n)).toBe(outcome);
      expect(best, at).toBe(q.best);
      expect(behind.get(best)).toBe(0);
    });
  });

  it('every number of wins in the text or in the thoughts is the one on the card that was played', () => {
    each(({ text, thinking, behind, outcome }, c, { at }) => {
      const numbers = [
        ...`${text} ${thinking.join(' ')}`.matchAll(/(\d+) (?:wins |deals )?(?:more )?in 100/g),
      ];
      const where = `${at}, ${cardText(c)}: ${text}`;
      for (const [, n] of numbers) expect(Number(n), where).toBe(behind.get(c));
      expect(numbers, where).toHaveLength(outcome !== 'right' || behind.get(c)! > 0 ? 1 : 0);
      // It says whose number it is: "That costs …" was read as the price of the better card.
      if (outcome !== 'right')
        expect(text, where).toMatch(new RegExp(`${cardText(c)} costs [^.]*wins in 100\\.$`));
    });
  });
});

describe('verdict and thoughts agree', () => {
  it('a card that was accepted is fine in the first thought already, whatever the thoughts lead to', () => {
    let other = 0;
    each(({ outcome, thinking, best, text, behind }, c, { q, at }) => {
      const where = `${at}, ${cardText(c)}: ${thinking[0]}`;
      const same = sameCard(read(q.view), c, best);
      if (outcome === 'right' && !same) {
        other++;
        const n = behind.get(c)!;
        expect(thinking[0], where).toBe(
          n > 0
            ? `${cardText(c)} is fine. ${cardText(best)} was even better, by ${n} in 100.`
            : `${cardText(c)} is fine, and ${cardText(best)} is just as good.`,
        );
      } else expect(thinking.join(' '), where).not.toMatch(/ is fine/);
      // Praise does not end with a price, and all thoughts end at the best card.
      if (outcome === 'right') expect(text, where).not.toMatch(/ costs [^.]* in 100/);
      expect(thinking.at(-1), where).toContain(cardText(best));
    });
    expect(other).toBeGreaterThan(100);
  });
});

describe('a wrong card hears first what is wrong with it', () => {
  it('if the coach has a rule against it, and then what is better', () => {
    const heard: Record<string, number> = {};
    each(({ outcome, text, best }, c, { q, at }) => {
      if (outcome === 'right') return;
      const against = consult(read(q.view)).find(
        (f) => f.hit.con.includes(c) && f.hit.but && !f.hit.con.includes(best),
      );
      const where = `${at}, ${cardText(c)}: ${text}`;
      if (against) {
        heard[against.maxim.id] = (heard[against.maxim.id] ?? 0) + 1;
        expect(text.startsWith(against.hit.but!(c, best)), where).toBe(true);
      }
      expect(text, where).toContain(cardText(c));
      const { why } = consult(read(q.view)).find((f) => f.hit.pro.includes(best))!.hit;
      expect(text.includes(cardText(best)) || text.includes(why(best)), where).toBe(true);
    });
    console.log(`warnings heard: ${JSON.stringify(heard)}`);
    // The ten without its ace was the example of the learner who missed this.
    for (const id of ['ten-small', 'no-trump-lead', 'under-the-ace', 'smear']) {
      expect(maxim(id), id).toBeDefined();
      expect(heard[id], id).toBeGreaterThan(10);
    }
  });
});

describe('one text recommends one card', () => {
  it('a warning that names the card to play instead names the best one', () => {
    let named = 0;
    each(({ outcome, text, best }, c, { at }) => {
      if (outcome === 'right') return;
      const where = `${at}, ${cardText(c)}: ${text}`;
      for (const [, given, low] of text.matchAll(
        /(\S+) was (?:waiting for exactly that|the one to give)|low cards, like (\S+)\./g,
      )) {
        named++;
        expect(given ?? low, where).toBe(cardText(best));
      }
      // Nobody is told to lead low and then to lead a king.
      if (/worries about low cards/.test(text)) expect('789', where).toContain(cardText(best).slice(1));
    });
    expect(named).toBeGreaterThan(100);
  });
});

describe('the screen shows what a player at the table would know', () => {
  const screen = (id: Id, step: number, seed: number): string =>
    renderToString(h(DRILLS.find((d) => d.id === id)!.Component, { step, seed }));

  /** Worked out from the tricks alone, without the engine's own knowledge. */
  function seenBy(g: GameState): { voids: Set<number>[]; gone: Set<Card> } {
    const { game } = g.contract!;
    const voids = [new Set<number>(), new Set<number>(), new Set<number>()];
    const gone = new Set<Card>();
    for (const { leader, cards } of [...g.tricks, { leader: g.leader, cards: g.trick }])
      cards.forEach((c, i) => {
        gone.add(c);
        const led = leadOf(cards[0]!, game);
        if (leadOf(c, game) !== led) voids[(leader + i) % 3]!.add(led);
      });
    return { voids, gone };
  }

  it('who has shown to be out of a suit, and which aces and tens are gone', () => {
    let shown = 0;
    for (const [id, step] of [
      ['smear-or-save', 1],
      ['smear-or-save', 2],
      ['smear-or-save', 3],
      ['first-lead', 3],
    ] as const)
      for (let seed = 0; seed < 12; seed++) {
        const { state, view } = drawn(STACKS[id].steps[step - 1]!, seed);
        const html = screen(id, step, seed);
        const at = `${id}, step ${step}, ${seed}`;
        const { voids, gone } = seenBy(state);
        const labels = [...html.matchAll(/none left: ([^"]*)"/g)].map((m) => m[1]!.split(', '));
        for (const s of [1, 2]) {
          const names = [...voids[s]!].map((l) => (l === TRUMP ? 'trumps' : SUIT_NAME[l]!));
          if (!names.length) continue;
          shown++;
          expect(
            labels.some((x) => names.every((name) => x.includes(name))),
            `${at}: ${names.join(' ')}`,
          ).toBe(true);
        }
        const fulls = /<span class="pl-fulls on-card">([\s\S]*?)<\/i><\/span><\/span>/.exec(html)![1]!;
        const states = [...fulls.matchAll(/<i class="(out|held|gone)"><em>(A|10)<\/em>/g)].map((m) => m[1]);
        expect(states, at).toHaveLength(8);
        const expected = [3, 2, 1, 0]
          .flatMap((suit) => [suit * 8 + 6, suit * 8 + 5])
          .map((c) => (gone.has(c) ? 'gone' : view.hand.includes(c) ? 'held' : 'out'));
        expect(states, at).toEqual(expected);
      }
    expect(shown).toBeGreaterThan(20);
  });
});

describe('answers that hold', () => {
  it('in less than 2 of 100 questions the answer changes when everything is counted again with other numbers', () => {
    for (const id of ids)
      for (const [i, x] of STACKS[id].again.entries()) {
        const rate = (100 * x.changed) / x.questions;
        console.log(
          `${id}, step ${i + 1}: ${x.changed} of ${x.questions} answers changed (${rate.toFixed(1)}%), in ${x.moved} a verdict moved by one place, ${x.layouts} layouts`,
        );
        expect(x.questions).toBe(STACKS[id].steps[i]!.length);
        expect(x.layouts).toBeGreaterThanOrEqual(600);
        expect(rate, `${id}, step ${i + 1}`).toBeLessThan(2);
      }
    const all = ids.flatMap((id) => STACKS[id].again);
    // Until the second count is there, the sample below has to do.
    if (all.length === 0) return expect(cases.length).toBeGreaterThan(0);
    const sum = (f: (x: (typeof all)[number]) => number): number => all.reduce((n, x) => n + f(x), 0);
    // The margin: over all steps together it has to be half of that.
    expect(sum((x) => x.changed) / sum((x) => x.questions)).toBeLessThan(0.01);
  });

  it('and a sample counted right now agrees', () => {
    let changed = 0;
    let n = 0;
    for (const id of ids)
      STACKS[id].steps.forEach((lines, i) => {
        // First leads against a suit game take ten times as long as the rest.
        const some = id === 'first-lead' && i < 2 ? 1 : 3;
        for (let k = 0; k < some; k++) {
          const q = drawn(lines, 17 * k + i);
          if (recount(q, 500, rng(99 + k)).changed) changed++;
          n++;
        }
      });
    console.log(`counted again right now: ${changed} of ${n} answers changed`);
    // A third of the layouts, so one or two may move that hold in the full count.
    expect(changed).toBeLessThanOrEqual(2);
  }, 180_000);
});
