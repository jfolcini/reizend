/**
 * Plays deals, runs the coach on every decision and checks what it says: no exceptions, no broken texts, no claim
 * about hidden cards, no criticism of equal cards, and that everything called certain is certain.
 * COACH_DEALS=300 runs the long version and prints the statistics.
 */
import { expect, it } from 'vitest';
import { adviseBid, adviseDeclare, adviseSkat } from '../src/ai/bidding.ts';
import { SimpleAi } from '../src/ai/simple.ts';
import { load, moveValues } from '../src/ai/solver.ts';
import type { PlayAdvice, PlayOption } from '../src/ai/types.ts';
import {
  explainBid,
  explainDeclare,
  explainPlay,
  explainSkat,
  reviewDeclare,
  reviewPlay,
  situation,
} from '../src/coach/index.ts';
import { consult } from '../src/coach/play.ts';
import { after, canTake, mustHold, type Pos, read, sameCard, worlds } from '../src/coach/read.ts';
import { saying } from '../src/content/sayings.ts';
import {
  apply,
  type Card,
  cardText,
  contract,
  type GameState,
  type Lead,
  leadOf,
  legalCards,
  NULL,
  newGame,
  pointsOf,
  popcount,
  type Seat,
  toAct,
  type View,
  viewOf,
  winningIndex,
} from '../src/engine/index.ts';

const DEALS = Number(process.env['COACH_DEALS'] ?? 14);
const SAMPLES = Number(process.env['COACH_SAMPLES'] ?? 8);

/** A small sampling player, enough to have realistic numbers to talk about. */
function advise(v: View, n: number): PlayAdvice {
  const p = read(v);
  const out = new Int32Array(32);
  const win = new Map<Card, number>();
  const pts = new Map<Card, number>();
  const line = p.solo ? p.target : p.theirTarget;
  const ws = worlds(p).slice(0, n);
  for (const w of ws) {
    let hidden = 0;
    for (let c = 0; c < 32; c++)
      if (p.k.unseen.includes(c) && ([0, 1, 2] as Seat[]).some((s) => (w[s] >>> c) & 1))
        hidden += pointsOf(c);
    const skat = p.k.skatPoints ?? p.k.unseen.reduce((a, c) => a + pointsOf(c), 0) - hidden;
    load({
      game: p.game,
      declarer: p.decl,
      hands: w,
      leader: v.leader,
      trick: v.trick,
      points: p.k.declarerPoints + skat,
    });
    moveValues(out);
    for (const c of p.legal) {
      const d = out[c]!;
      const declarerWins = p.game === NULL ? d === 0 : d >= line;
      win.set(c, (win.get(c) ?? 0) + (declarerWins === p.solo ? 1 : 0));
      pts.set(c, (pts.get(c) ?? 0) + (p.game === NULL ? 0 : p.solo ? d : 120 - d));
    }
  }
  const options: PlayOption[] = p.legal.map((card) => {
    const w = win.get(card)! / ws.length;
    const x = pts.get(card)! / ws.length;
    return { card, win: w, points: x, score: w + x / 400 - pointsOf(card) / 1e5 };
  });
  options.sort((a, b) => b.score - a.score);
  return { options, samples: ws.length };
}

const HEDGE = /\b(if|whether|hope|probably|unless|may|might|could|as if|either)\b/i;
function lint(text: string, where: string, v: View): void {
  const bad = (what: string): never => {
    throw new Error(`${where}: ${what} in "${text}"`);
  };
  if (!text) bad('nothing');
  if (/undefined|NaN|null\b|\[object|Infinity/.test(text)) bad('a hole');
  if (/ {2}|\s[.,:;?]|\.\.|,,/.test(text)) bad('odd spacing or punctuation');
  if (/!|—|–/.test(text)) bad('an exclamation mark or a dash');
  if ((text.match(/\*\*/g) ?? []).length % 2) bad('open emphasis');
  if (/\b(he|him|his|she|her|hers)\b/i.test(text)) bad('a guess about somebody’s sex');
  if (/\b(one|1) (trumps|points|cards|jacks|tricks|hearts|spades|clubs|diamonds)\b/i.test(text))
    bad('a wrong plural');
  if (/^[a-z]/.test(text)) bad('a lower-case start');
  if (/\d\s+%/.test(text)) bad('a space before the percent sign');
  if (text.length > 330) bad(`${text.length} characters`);
  // Saying where a hidden card is needs a hedge, unless the hand lies open.
  if (!v.open)
    for (const s of text.split(/(?<=[.?])\s/))
      if (
        /(partner|declarer|your left|your right|defender|Renate|Jupp)\)?s? (has|holds|have|hold) [♦♥♠♣](10|[789QKAJ])/.test(
          s,
        ) &&
        !HEDGE.test(s)
      )
        bad('a claim about a hidden card');
}

/** Everything the coach calls certain has to be true for the real cards, which it does not see. */
function checkCertainties(g: GameState, p: Pos): void {
  const { game } = p;
  for (const s of [0, 1, 2] as Seat[]) {
    if (s === p.me) continue;
    for (const l of [0, 1, 2, 3, 4] as Lead[])
      if (mustHold(p, s, l)) expect(g.hands[s].some((c) => leadOf(c, game) === l)).toBe(true);
  }
  for (const c of p.legal) {
    const a = after(p, c);
    const trick = [...p.v.trick, c];
    for (const s of p.k.playersAfter)
      if (!canTake(p, s, a.lead, a.top))
        for (const x of legalCards(g.hands[s], trick, game))
          expect(
            winningIndex([a.top, x], game) === 1 &&
              leadOf(x, game) !== undefined &&
              wins(x, a.top, a.lead, game),
          ).toBe(false);
    if (!a.sure && !a.lost) continue;
    // Every way the trick can end.
    const go = (cards: Card[], left: Seat[]): void => {
      if (!left.length) {
        const w = ((p.v.leader + winningIndex(cards, game)) % 3) as Seat;
        expect((w === p.decl) === p.solo).toBe(a.sure);
        return;
      }
      for (const x of legalCards(g.hands[left[0]!], cards, game)) go([...cards, x], left.slice(1));
    };
    go(trick, p.k.playersAfter);
  }
}
/** Does x beat `top` in a trick in which `lead` was led? */
const wins = (x: Card, top: Card, lead: Lead, game: Pos['game']): boolean =>
  winningIndex([top, x], game) === 1 && (leadOf(x, game) === lead || leadOf(x, game) === 4);

it(`talks sense in ${DEALS} deals`, { timeout: 3_600_000 }, async () => {
  const ai = new SimpleAi();
  let decisions = 0;
  let covered = 0;
  let near = 0;
  for (let i = 0; i < DEALS; i++) {
    let g = newGame(7000 + i, (i % 3) as Seat);
    while (g.phase !== 'done') {
      const seat = toAct(g)!;
      const v = viewOf(g, seat);
      // Every other deal is played at a table with names, given from the chair of seat 0 like in the app.
      const names = i % 2 ? (['you', 'Renate', 'Jupp'] as const) : undefined;
      const where = `deal ${7000 + i}, ${g.phase}, trick ${g.tricks.length + 1}, seat ${seat}`;
      const facts = situation(v, names);
      expect(facts.length).toBeGreaterThanOrEqual(2);
      expect(facts.length).toBeLessThanOrEqual(6);
      for (const f of facts) lint(f, where, v);
      const check = (note: {
        headline: string;
        reasons: { text: string; saying?: string }[];
        thinking: string[];
        saying?: string;
      }): void => {
        lint(note.headline, where, v);
        expect(note.reasons.length).toBeLessThanOrEqual(4);
        expect(note.thinking.length).toBeLessThanOrEqual(5);
        for (const r of note.reasons) {
          lint(r.text, where, v);
          if (r.saying) saying(r.saying);
        }
        for (const t of note.thinking) lint(t, where, v);
        if (note.saying) saying(note.saying);
      };
      // The beginner decides, the coach comments on the advice of the beginner and of the strong player.
      if (g.phase === 'bidding') {
        check(explainBid(v, await ai.bid(v), names));
        check(explainBid(v, adviseBid(v), names));
      } else if (g.phase === 'skat') {
        check(explainSkat(v, await ai.skat(v)));
        check(explainSkat(v, adviseSkat(v)));
      } else if (g.phase === 'declare') {
        const a = await ai.declare(v);
        check(explainDeclare(v, a, names));
        check(explainDeclare(v, adviseDeclare(v, { finalists: 6, layouts: 0, budget: 0 })));
        const other: [Card, Card] = [v.hand[(i * 5) % 12]!, v.hand[(i * 5 + 3) % 12]!];
        for (const c of [a.options[0]!.contract, contract((i % 4) as 0 | 1 | 2 | 3)]) {
          const r = reviewDeclare(v, { contract: c, discard: other }, a);
          lint(r.text, where, v);
        }
        const same = reviewDeclare(
          v,
          { contract: a.options[0]!.contract, discard: a.options[0]!.discard },
          a,
        );
        expect(same.verdict).toBe('best');
      } else {
        const p = read(v);
        checkCertainties(g, p);
        for (const w of worlds(p).slice(0, 20))
          for (const s of [0, 1, 2] as Seat[]) expect(popcount(w[s])).toBe(g.hands[s].length);
        // Early tricks take long to solve; there the coach has to manage without numbers in the short version.
        const quick = p.left > 7 && DEALS < 100;
        const a = quick ? { options: (await ai.play(v)).options, samples: 0 } : advise(v, SAMPLES);
        const note = explainPlay(v, a, names);
        check(note);
        expect(explainPlay(viewOf(g, seat), a, names)).toEqual(note);
        // Whoever has a name is not called "the player on your left".
        if (names && seat === 0) expect(JSON.stringify([note, facts])).not.toMatch(/the player on/i);
        const best = a.options[0]!;
        for (const c of p.legal) {
          const r = reviewPlay(v, c, a, names);
          lint(r.text, where, v);
          if (names && seat === 0) expect(r.text).not.toMatch(/the player on/i);
          for (const x of r.reasons) lint(x.text, where, v);
          if (sameCard(p, c, best.card)) expect(r.verdict).toBe('best');
          // Who is told that a card was wrong is told first which one was better. Praise carries no criticism.
          if (['best', 'good'].includes(r.verdict)) {
            expect(r.wasteful).toBeUndefined();
            expect(r.text).not.toMatch(/Better was|gave away|costs about|chances drop/);
          } else {
            expect(r.text.slice(0, 60)).toContain(cardText(r.better!));
            expect(r.text).not.toMatch(/^Usually/);
          }
          if (r.wasteful) {
            expect(r.verdict).toBe('slip');
            expect(r.lostPoints).toBeGreaterThanOrEqual(2.5);
            expect(r.text).toMatch(/points/);
          }
          if (a.samples === 0) expect(r.verdict).not.toBe('blunder');
        }
        if (p.legal.length > 1) {
          decisions++;
          const found = consult(p).flatMap((f) => f.hit.pro);
          if (found.includes(best.card)) covered++;
          if (a.options.some((o) => best.win - o.win < 0.02 && found.includes(o.card))) near++;
        }
        g = apply(g, { type: 'play', card: best.card });
        continue;
      }
      g = apply(g, await ai.act(v));
    }
  }
  console.log(
    `coach: ${decisions} decisions, best card explained in ${((100 * covered) / decisions).toFixed(1)}%, it or an equally good one in ${((100 * near) / decisions).toFixed(1)}%`,
  );
  expect(near / decisions).toBeGreaterThan(0.7);
});
