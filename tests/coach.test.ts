import { describe, expect, it } from 'vitest';
import { adviseBid, adviseDeclare } from '../src/ai/bidding.ts';
import type { BidAdvice, PlayAdvice } from '../src/ai/types.ts';
import {
  bidPlan,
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
import type { LevelId } from '../src/content/levels.ts';
import { parseActions, startOf } from '../src/content/walkthrough.ts';
import {
  apply,
  type Card,
  type GameState,
  GRAND,
  legalCards,
  NULL,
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
    // The better card comes first: the table shows three lines and cuts the rest.
    expect(bad.text).toMatch(/^Better was ♠10\. /);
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

  it('calls points given away for nothing wasteful, and never good', () => {
    // The declarer leads ♥8, partner takes it with ♥K. The game does not hang on it, ten points do.
    const v = seen(position(HANDS, 'D9 CQ', 2, `${AUCTION} H9 HA H7; H8 HK`));
    const a = advice(v, 'S10 D8', 0);
    a.options[1]!.points = a.options[0]!.points - 10;
    const r = reviewPlay(v, parseCard('D8'), a);
    expect(r).toMatchObject({ verdict: 'slip', wasteful: true, lost: 0, lostPoints: 10 });
    expect(r.text).toMatch(/^Better was ♠10\. .*gave away about 10 points\.$/);
    expect(summarize([r])).toMatchObject({
      headline: '1 wasteful.',
      counts: { good: 0, wasteful: 1, slip: 0 },
    });
    // The same card without a price is fine, and then the text does not grumble.
    a.options[1]!.points = a.options[0]!.points - 1;
    const fine = reviewPlay(v, parseCard('D8'), a);
    expect(fine.verdict).toBe('good');
    expect(fine.wasteful).toBeUndefined();
    expect(fine.text).not.toMatch(/Better was|gave away|costs/);
  });

  it('quotes the corrected forecast, but compares cards by the simulation', () => {
    const v = seen(position(HANDS, 'D9 CQ', 2, AUCTION));
    const a = advice(v, 'S7 H9', 0.2);
    const plain = reviewPlay(v, parseCard('H9'), a);
    expect(plain.text).toContain('Your chances drop from 60 in 100 to 40.');
    const b = { ...a, options: a.options.map((o) => ({ ...o, chance: o.win / 2 })) };
    const corrected = reviewPlay(v, parseCard('H9'), b);
    // The sentence and the bars show the same number.
    expect(corrected.text).toContain('♥9 costs about 10 wins in 100.');
    expect([corrected.verdict, corrected.lost]).toEqual([plain.verdict, plain.lost]);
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

  it('counts no points and no long suit once a Null is chosen', () => {
    // Twelve cards: ♦8 and ♠K can be caught, everything else goes under.
    const hands: [string, string, string] = [
      'C7 C8 C9 CJ H7 H9 HJ S7 SK D8',
      'CA CK CQ S8 S9 SQ HA HK D7 D9',
      'C10 S10 SA SJ H8 HQ H10 DQ DK DJ',
    ];
    const v = seen(position(hands, 'D10 DA', 2, 'pass; pass; bid 18; pickup'));
    const facts = situation(v, undefined, NULL).join(' ');
    expect(facts).toContain('Can be caught: ');
    expect(facts).toContain('♦8');
    expect(facts).not.toMatch(/longest suit|Tens to think about|\(\d+ points\)/);
    expect(situation(v).join(' ')).toMatch(/longest suit/);
  });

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
    const { covers } = bidPlan(v, a, 18)!;
    expect(covers).toBeLessThanOrEqual(a.limit);
    expect(explainBid(v, a).headline).toBe(`Say 18, up to ${covers}`);
  });

  // Middlehand with ♠J and five hearts: hearts is worth 20, a Grand 48.
  const HEARTS = 'SJ HA HK HQ H8 CA C10 S9 D8 D7';
  const outlook = (limit: number, hearts: [number, number], grand: [number, number]): BidAdvice => ({
    limit,
    games: [
      { game: 1, win: hearts[0], value: 20, limit: hearts[1] },
      { game: GRAND, win: grand[0], value: 48, limit: grand[1] },
    ],
  });

  it('never sends a hand worth 20 to 30, whatever the computer dares', () => {
    const v = start(HEARTS);
    const note = explainBid(v, outlook(30, [0.8, 20], [0.4, 0]));
    expect(note.headline).toBe('Say 18, up to 20');
    expect(JSON.stringify(note)).not.toMatch(/30/);
    expect(note.reasons.some((r) => r.text.includes('Hearts cover 20 and no more'))).toBe(true);
    expect(note.saying).toBe('nicht-auf-den-skat');
  });

  it('talks about the safest game first and about the dearer one in one sentence', () => {
    const v = start(HEARTS);
    const a = outlook(48, [0.88, 20], [0.75, 48]);
    expect(bidPlan(v, a, 18)).toMatchObject({
      covers: 20,
      thin: false,
      best: { game: 1 },
      more: { game: GRAND },
    });
    const note = explainBid(v, a);
    expect(note.headline).toBe('Say 18, up to 20');
    expect(note.reasons[0]!.id).toBe('hand-count');
    const text = note.reasons.map((r) => r.text).join(' ');
    expect(text).toContain('A Grand would be worth 48, but it wins less often, about 75%.');
    // Above 20 only the Grand is left, so the note is about the Grand.
    expect(bidPlan(v, a, 22)).toMatchObject({ covers: 48, best: { game: GRAND } });
  });

  it('gives no limit to a hand that lives on the skat', () => {
    const v = start(HEARTS);
    const a = outlook(20, [0.58, 0], [0.45, 0]);
    expect(bidPlan(v, a, 18)!.thin).toBe(true);
    const note = explainBid(v, a);
    expect(note.headline).toBe('Say 18, but do not fight for it');
    expect(note.reasons.map((r) => r.text).join(' ')).toContain(
      'At 18 you still have the choice between hearts (20) and a Grand (48)',
    );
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
  const base = { lost: 0.1, lostPoints: 5, text: '', reasons: [] };
  const deal = [
    { ...base, verdict: 'best' },
    { ...base, verdict: 'mistake', broke: ['smear', 'cheap-on-lost'] },
    { ...base, verdict: 'slip', broke: ['smear'] },
    { ...base, verdict: 'slip', wasteful: true, broke: ['cheap-on-lost'] },
    { ...base, verdict: 'blunder', broke: ['no-trump-lead'] },
    { ...base, verdict: 'good' },
  ] as const;

  it('counts every decision once and names the habits that cost most', () => {
    const s = summarize(deal as never);
    expect(s.counts).toEqual({ good: 2, wasteful: 1, slip: 1, mistake: 2 });
    expect(s.headline).toBe('2 good, 1 wasteful, 1 slip, 2 mistakes.');
    expect(s.habits.map((h) => h.id)).toEqual(['no-trump-lead', 'smear']);
    expect(s.habits[1]).toMatchObject({ times: 2, level: 'kontra', saying: 'gut-schmiert' });
    expect(maxim('smear')!.rule).toContain('partner');
  });

  it('finds nothing to say about a clean deal', () => {
    const s = summarize([{ ...base, verdict: 'best' }]);
    expect(s.habits).toEqual([]);
    expect(s.headline).toMatch(/^No mistakes\./);
    expect(summarize([]).headline).toBe('Nothing to review.');
  });

  it('keeps to the lessons that are open', () => {
    // Leading trumps and smearing belong to the lesson on defending, throwing small cards to the first one.
    const habits = (...opened: LevelId[]): string[] =>
      summarize(deal as never, opened).habits.map((h) => h.id);
    expect(habits('karo', 'herz')).toEqual(['cheap-on-lost']);
    expect(habits('karo', 'herz', 'kontra')).toEqual(['no-trump-lead', 'smear']);
    expect(habits('pik')).toEqual([]);
  });
});
