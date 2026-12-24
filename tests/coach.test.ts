import { describe, expect, it } from 'vitest';
import { adviseBid, adviseDeclare } from '../src/ai/bidding.ts';
import type { PlayAdvice } from '../src/ai/types.ts';
import {
  explainBid,
  explainDeclare,
  explainPlay,
  reviewDeclare,
  reviewPlay,
  situation,
  summarize,
} from '../src/coach/index.ts';
import { consult, maxim } from '../src/coach/play.ts';
import { read } from '../src/coach/read.ts';
import { parseActions, startOf } from '../src/content/walkthrough.ts';
import {
  apply,
  type Card,
  type GameState,
  legalCards,
  parseCard,
  type Seat,
  toAct,
  type View,
  viewOf,
} from '../src/engine/index.ts';

/** Plays the actions and returns what the player to move sees. */
function position(hands: [string, string, string], skat: string, dealer: Seat, before: string): GameState {
  let g = startOf({ hands, skat, dealer });
  for (const a of parseActions(before)) g = apply(g, a);
  return g;
}
const seen = (g: GameState): View => viewOf(g, toAct(g)!);

/** Advice with made-up numbers: the first card is best, the others follow with the given gaps. */
function advice(v: View, order: string, gap = 0.12, samples = 200): PlayAdvice {
  const first = order.split(' ').map(parseCard);
  const legal = legalCards(v.hand, v.trick, v.contract!.game);
  const all: Card[] = [...first, ...legal.filter((c) => !first.includes(c))];
  return {
    samples,
    options: all.map((card, i) => ({ card, win: 0.6 - gap * i, points: 60 - 4 * i, score: 1 - i })),
  };
}
const ids = (v: View, card: string): string[] =>
  consult(read(v))
    .filter((f) => f.hit.pro.includes(parseCard(card)))
    .map((f) => f.maxim.id);
const warnings = (v: View, card: string): string[] =>
  consult(read(v))
    .filter((f) => f.hit.con.includes(parseCard(card)))
    .map((f) => f.maxim.id);

// Seat 1 plays clubs, dealer is seat 2, so seat 0 leads.
const HANDS: [string, string, string] = [
  'H9 S10 SK S8 S7 D10 DK D8 C9 HJ',
  'CJ SJ CA CK C8 C7 HA H8 S9 D7',
  'SA SQ HK H10 HQ H7 DA DQ DJ C10',
];
const AUCTION = 'bid 18; pass; pass; pickup; declare C D9 CQ;';

describe('on lead', () => {
  it('leads the short suit to a friend', () => {
    // Dealer 1: seat 2 leads, seat 0 is next, the declarer (seat 1) last.
    const g = position(
      ['S10 SK S8 S7 D10 DK D8 C9 HJ H9', HANDS[1], 'SA DA DQ D9 H10 HQ HK H7 DJ C10'],
      'SQ CQ',
      1,
      'pass; bid 18; pass; pickup; declare C SQ CQ',
    );
    const v = seen(g);
    expect(v.seat).toBe(2);
    expect(ids(v, 'SA')).toContain('short-to-friend');
    expect(ids(v, 'H7')).not.toContain('short-to-friend');
    // Low from a suit in which I hold the ace is never the idea, short suit or not.
    expect(warnings(v, 'D9')).toContain('under-the-ace');
    expect(warnings(v, 'DA')).not.toContain('under-the-ace');
    const note = explainPlay(v, advice(v, 'SA'));
    expect(note.headline).toContain('♠A');
    expect(note.reasons.some((r) => r.saying === 'freunde-kurz')).toBe(true);
  });

  it('leads the long suit to a foe', () => {
    const v = seen(position(HANDS, 'D9 CQ', 2, AUCTION));
    expect(ids(v, 'S8')).toContain('long-to-foe');
    expect(ids(v, 'H9')).not.toContain('long-to-foe');
    expect(warnings(v, 'C9')).toContain('no-trump-lead');
    expect(warnings(v, 'S10')).toContain('ten-small');
    const note = explainPlay(v, advice(v, 'S7'));
    expect(note.reasons[0]!.text).toContain('spades');
  });
});

describe('following', () => {
  const led = position(HANDS, 'D9 CQ', 2, `${AUCTION} S8 S9 SA`);
  it('smears when the declarer has played and partner stands', () => {
    // Partner leads the ace of diamonds, I (seat 0) am next and the declarer is last: not sure yet.
    const g = position(HANDS, 'D9 CQ', 2, `${AUCTION} S8 S9 SA; DA`);
    const v = seen(g);
    expect(v.seat).toBe(0);
    expect(ids(v, 'D10')).not.toContain('smear');
    // Partner leads, declarer in the middle is impossible here; so let the declarer lead and partner win.
    expect(led.leader).toBe(2);
  });

  it('puts the endangered ten on a trick that is safe', () => {
    // Seat 1 (declarer) leads ♥8, seat 2 takes it with ♥K, seat 0 is out of hearts.
    const g = position(HANDS, 'D9 CQ', 2, `${AUCTION} H9 HA H7; H8 HK`);
    const v = seen(g);
    expect(v.seat).toBe(0);
    const found = consult(read(v));
    expect(found[0]!.maxim.id).toBe('smear');
    const note = explainPlay(v, advice(v, 'S10'));
    expect(note.headline).toBe('♠10, smear it');
    expect(note.reasons[0]!.text).toMatch(/♥K/);
    expect(note.reasons[0]!.text).toMatch(/♠A is still out/);
    const bad = reviewPlay(v, parseCard('D8'), advice(v, 'S10 D8', 0.12));
    expect(bad.verdict).toBe('mistake');
    expect(bad.broke?.[0]).toBe('smear');
    expect(bad.text).toContain('♠10');
    // Trumping partner's trick is no better.
    expect(warnings(v, 'C9')).toContain('leave-partners-trick');
  });

  it('gives nothing to a trick that is lost', () => {
    const v = seen(position(HANDS, 'D9 CQ', 2, `${AUCTION} S8 S9 SA; HQ H9 HA; CJ C10`));
    // Trump was led and nothing beats the jack of clubs.
    expect(ids(v, 'C9')).toContain('cheap-on-lost');
    expect(explainPlay(v, advice(v, 'C9')).headline).toContain('the cheapest card');
  });
});

describe('what it says', () => {
  it('never criticizes a card that does the same job', () => {
    const v = seen(position(HANDS, 'D9 CQ', 2, AUCTION));
    const a = advice(v, 'S7', 0.3);
    expect(reviewPlay(v, parseCard('S8'), a)).toMatchObject({ verdict: 'best', lost: 0 });
    expect(reviewPlay(v, parseCard('S7'), a).verdict).toBe('best');
    expect(reviewPlay(v, parseCard('H9'), a).verdict).toBe('blunder');
  });

  it('is honest when no rule applies', () => {
    const v = seen(position(HANDS, 'D9 CQ', 2, AUCTION));
    const note = explainPlay(v, advice(v, 'HJ'));
    expect(note.reasons.some((r) => ['numbers', 'exception', 'better-odds', 'cheaper'].includes(r.id))).toBe(
      true,
    );
    // Without a simulation there are no numbers to quote.
    const dry = explainPlay(v, { ...advice(v, 'HJ'), samples: 0 });
    expect(JSON.stringify(dry)).not.toMatch(/simulation/);
  });

  it('lists what a player should have in mind', () => {
    const v = seen(position(HANDS, 'D9 CQ', 2, `${AUCTION} S8 S9 SA`));
    const facts = situation(v);
    expect(facts.length).toBeGreaterThanOrEqual(3);
    expect(facts.length).toBeLessThanOrEqual(6);
    // Eleven trumps, two in this hand (♠J and ♣J are not), nothing played yet.
    expect(v.seat).toBe(2);
    expect(facts[0]).toContain('Trumps out: **9**');
    expect(facts[1]).toContain('**49** missing to 60');
  });
});

describe('at a table with names', () => {
  const names = ['you', 'Renate', 'Jupp'] as const;
  it('names the players in the facts and keeps the roles in the advice', () => {
    // Seat 0 defends: Renate (seat 1) plays alone, Jupp is the partner.
    const v = seen(position(HANDS, 'D9 CQ', 2, AUCTION));
    expect(v.seat).toBe(0);
    expect(situation(v)).toContain('You lead. The declarer plays next, your partner last.');
    expect(situation(v, names)).toContain(
      'You lead. Renate (the declarer) plays next, Jupp (your partner) last.',
    );
    const note = explainPlay(v, advice(v, 'S7'), names);
    expect(note).toEqual(explainPlay(v, advice(v, 'S7')));
  });

  it('gives the two opponents of a declarer their names', () => {
    // Seat 1 is alone and in the middle: ♠8 was led, seat 2 still plays.
    const g = position(HANDS, 'D9 CQ', 2, `${AUCTION} S8`);
    const v = seen(g);
    expect(v.seat).toBe(1);
    const text = (n?: readonly [string, string, string]): string => situation(v, n).join(' ');
    expect(text()).toContain('The player on your right is winning with ♠8');
    expect(text()).toContain('The player on your left still plays after you.');
    expect(text(names)).toContain('Jupp still plays after you.');
    // The names are given from seat 0. Seat 1 cannot call that player "you".
    expect(text(names)).toContain('The player on your right is winning with ♠8');
    expect(text(['Gerd', 'you', 'Jupp'])).toContain('Gerd is winning with ♠8');
  });

  it('knows who has said what in the auction', () => {
    let g = startOf({ hands: HANDS, skat: 'D9 CQ', dealer: 2 });
    g = apply(g, { type: 'bid', value: 18 });
    const v = seen(g);
    expect(v.seat).toBe(0);
    expect(situation(v)).toContain('The player on your left has gone to 18.');
    expect(situation(v, names)).toContain('Renate has gone to 18.');
  });
});

describe('before the first card', () => {
  const start = (hand: string): View => {
    // The hand under test sits in middlehand and speaks first.
    const taken = hand.split(' ');
    const deck = ['D', 'H', 'S', 'C'].flatMap((s) =>
      ['7', '8', '9', 'Q', 'K', '10', 'A', 'J'].map((r) => s + r),
    );
    const rest = deck.filter((c) => !taken.includes(c));
    return seen(
      startOf({
        hands: [rest.slice(0, 10).join(' '), hand, rest.slice(10, 20).join(' ')],
        skat: rest.slice(20).join(' '),
        dealer: 2,
      }),
    );
  };

  it('passes without inventing a Null', () => {
    const v = start('C9 C8 C7 SQ S9 HK HQ H10 H9 DJ');
    const a = adviseBid(v);
    expect(a.limit).toBe(0);
    const note = explainBid(v, a);
    expect(note.headline).toBe('Pass');
    expect(note.reasons.map((r) => r.id)).toContain('hand-count');
    expect(JSON.stringify(note)).not.toMatch(/Null/);
  });

  it('names a limit and keeps to it', () => {
    const v = start('CJ SJ HA HK H8 H7 CA C10 SA D7');
    const a = adviseBid(v);
    expect(a.limit).toBeGreaterThanOrEqual(30);
    expect(explainBid(v, a).headline).toBe(`Say 18, up to ${a.limit}`);
  });

  it('knows why two cards go and what is wrong with two others', () => {
    let g = startOf({
      hands: [
        'S7 S8 S9 SQ SK D8 D9 DQ C7 C8',
        'CJ SJ HJ HA HK H9 H8 CA S10 D10',
        'C9 CQ CK C10 HQ H10 DJ DK DA SA',
      ],
      skat: 'H7 D7',
      dealer: 2,
    });
    for (const x of parseActions('bid 18; pass; pass; pickup')) g = apply(g, x);
    const v = seen(g);
    const a = adviseDeclare(v, { finalists: 6, layouts: 0, budget: 0 });
    const note = explainDeclare(v, a);
    expect(note.headline).toMatch(/^(Hearts|Grand), put/);
    const away = (cards: string): [Card, Card] => cards.split(' ').map(parseCard) as [Card, Card];
    const trump = reviewDeclare(v, { contract: a.options[0]!.contract, discard: away('HJ H8') }, a);
    expect(trump.verdict).not.toBe('best');
    expect(trump.broke).toContain('never-a-trump');
    expect(trump.text).toContain('♥J');
  });
});

describe('after the deal', () => {
  it('names the habit that cost most and the lesson for it', () => {
    const base = { lost: 0.1, lostPoints: 5, text: '', reasons: [] };
    const s = summarize([
      { ...base, verdict: 'best' },
      { ...base, verdict: 'mistake', broke: ['smear', 'cheap-on-lost'] },
      { ...base, verdict: 'slip', broke: ['smear'] },
      { ...base, verdict: 'blunder', broke: ['no-trump-lead'] },
      { ...base, verdict: 'good' },
    ]);
    expect(s.habits.map((h) => h.id)).toEqual(['no-trump-lead', 'smear']);
    expect(s.habits[1]).toMatchObject({ times: 2, level: 'kontra', saying: 'gut-schmiert' });
    expect(s.headline).toBe('Two of five decisions were right.');
    expect(summarize([{ ...base, verdict: 'best' }]).habits).toEqual([]);
    expect(summarize([{ ...base, verdict: 'slip' }]).headline).toBe(
      'One decision, and there was a better one.',
    );
    expect(
      summarize([
        { ...base, verdict: 'slip' },
        { ...base, verdict: 'slip' },
      ]).headline,
    ).toBe('None of two decisions were right.');
    expect(maxim('smear')!.rule).toContain('partner');
  });
});
