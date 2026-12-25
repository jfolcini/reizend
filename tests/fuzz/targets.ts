/**
 * Everything that comes in from outside: what a browser has stored, what somebody types, what stands in an address, and the
 * small languages in which the texts are written. A target gets any text at all and complains if a promise is broken.
 *
 * The fuzzer (`npm run test:fuzz`) changes the texts in ./corpus and keeps those that reach code no other text has reached.
 * The normal test run only reads the corpus again (tests/fuzz.test.ts).
 */
import assert from 'node:assert/strict';
import { Fragment, h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { reached, rulesOf, skipsAuction, strengthOf } from '../../src/app/learn-next.ts';
import { dealNumber, readDealNumber } from '../../src/app/play/deal-number.ts';
import { readSaved } from '../../src/app/play/saved.ts';
import { replayLog, totals } from '../../src/app/play/state.ts';
import { clean, DEFAULTS, merge } from '../../src/app/progress.ts';
import { hashOf, parseRoute, tabOf } from '../../src/app/shell-route.ts';
import { findWords } from '../../src/content/find-words.ts';
import { LEVELS } from '../../src/content/levels.ts';
import { parseActions } from '../../src/content/walkthrough.ts';
import { apply, cardsCode, newGame, parseCards } from '../../src/engine/index.ts';
import { rich } from '../../src/ui/rich.tsx';
import { written } from '../helpers/written.ts';

/** What the parsers may say no with: a sentence for whoever wrote the text, and no accident on the way. */
function refused(e: unknown): void {
  assert.ok(e instanceof Error);
  assert.equal(e.constructor, Error, `${e.name}: ${e.message}`);
  assert.notEqual(e.message, '');
}

/**
 * What a store holds was written by JSON.stringify, and that never writes a minus zero. The comparisons in here would tell it
 * from a zero, and nothing else does. A text that is no JSON at all is as good as nothing.
 */
function fromStore(text: string): unknown {
  try {
    return JSON.parse(text, (_, x: unknown) => (x === 0 ? 0 : x));
  } catch {
    return null;
  }
}

/** The history of a learner, as a browser or another device has kept it. */
function progress(text: string): void {
  const p = clean(fromStore(text));
  assert.deepEqual(clean(JSON.parse(JSON.stringify(p))), p, 'what is clean stays as it is');
  // What is older than the last clean slate goes with the first look at it.
  const once = merge(p, p);
  assert.deepEqual(merge(once, once), once, 'it has nothing more to learn from itself');
  assert.deepEqual(merge(p, DEFAULTS), merge(DEFAULTS, p), 'both devices agree');
  for (const l of LEVELS) reached(l.id, p);
  assert.ok(['beginner', 'club', 'master'].includes(strengthOf(p)));
  assert.equal(typeof skipsAuction(p), 'boolean');
  assert.ok(['off', 'plain', 'push'].includes(rulesOf(p).ramsch));
}

/** The table with its cards and its sheet, as a browser has kept it. */
function table(text: string): void {
  const saved = readSaved(fromStore(text));
  if (!saved) return;
  assert.deepEqual(readSaved(JSON.parse(JSON.stringify(saved))), saved, 'nothing is left to repair');
  for (const t of totals(saved.sheet)) assert.ok(Number.isFinite(t.plain + t.tournament));
  if (!saved.deal) return;
  const g = replayLog(saved.deal.base, saved.deal.log);
  assert.equal(
    new Set([...g.hands.flat(), ...g.skat, ...g.trick, ...g.tricks.flatMap((t) => t.cards)]).size,
    32,
  );
}

/** Whatever follows the # leads somewhere, and to the same place if it is written down again. */
function addresses(text: string): void {
  const r = parseRoute(text);
  assert.deepEqual(parseRoute(hashOf(r)), r);
  assert.match(hashOf(r), /^#[a-z0-9-]+$/);
  assert.notEqual(tabOf(r), undefined);
}

/** The number of a deal, as somebody types it who has it from a friend. */
function deals(text: string): void {
  const d = readDealNumber(text);
  if (!d) return;
  assert.deepEqual(readDealNumber(dealNumber(d.seed, d.dealer)), d);
  const g = newGame(d.seed, d.dealer);
  assert.equal(new Set([...g.hands.flat(), ...g.skat]).size, 32);
}

/** Cards as they stand in puzzles and lessons: "CJ SJ HA H10". */
function cards(text: string): void {
  try {
    const cs = parseCards(text);
    assert.deepEqual(parseCards(cardsCode(cs)), cs);
  } catch (e) {
    refused(e);
  }
}

/** What happens in an annotated game: "bid 18; hold; pass; pickup; declare H D7 D8; HJ H9 SA". */
function actions(text: string): void {
  try {
    let g = newGame(1, 0);
    for (const a of parseActions(text)) g = apply(g, a);
    assert.equal([...g.hands.flat(), ...g.skat, ...g.trick, ...g.tricks.flatMap((t) => t.cards)].length, 32);
  } catch (e) {
    refused(e);
  }
}

/** Texts with *German words*, **emphasis** and cards (♣J). Nothing gets lost on the way to the screen. */
function markup(text: string): void {
  const shown = rich(text);
  // The ten may be written as "T", and is shown as "10", but between the asterisks of a German word nothing is a card.
  const tens = (s: string): string => s.replace(/([♦♥♠♣])T(?![a-z])/g, '$110');
  assert.equal(tens(written(shown)), tens(text));
  renderToString(h(Fragment, null, shown));
  let last = 0;
  for (const { start, end } of findWords(text)) {
    assert.ok(last <= start && start < end && end <= text.length);
    last = end;
  }
}

export const TARGETS: Readonly<Record<string, (text: string) => void>> = {
  progress,
  table,
  addresses,
  deals,
  cards,
  actions,
  markup,
};
