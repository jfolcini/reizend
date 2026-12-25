import { describe, expect, it, vi } from 'vitest';
import { declarerChance, EVEN, type Heard, SAY_BELOW } from '../src/ai/defense.ts';
import { DirectAi } from '../src/ai/direct.ts';
import { KONTRA_CLUB, KONTRA_MASTER, kontraSteps } from '../src/ai/kontra.ts';
import { dealLayouts, plausibility } from '../src/ai/layouts.ts';
import { finish } from '../src/ai/play.ts';
import { simpleKontra } from '../src/ai/simple.ts';
import {
  announcements,
  apply,
  type Card,
  contract,
  DECK,
  type Game,
  type GameState,
  GRAND,
  type HouseRules,
  isTrump,
  knowledge,
  legalCards,
  minimumCall,
  NULL,
  newGame,
  PUB_RULES,
  parseCards,
  rng,
  type Seat,
  shuffled,
  toAct,
  toMask,
  viewOf,
} from '../src/engine/index.ts';

const H = (text: string): number => toMask(parseCards(text));
const CLUBS = 3 as Game;
/** A game played for 18, and the partner has not said a word. */
const QUIET: Heard = { partner: 0, bid: 18 };
const WITHOUT_LIMIT = { ...KONTRA_CLUB, budget: Number.POSITIVE_INFINITY };

/** Seat 1 leads (seat 0 has dealt) and has won the auction at 18. Seat 2 holds `hand`; seat 1 what is given, the rest is dealt at random. */
function named(o: {
  hand: string;
  declarer?: string;
  game: Game;
  rules?: HouseRules;
  seed?: number;
  ouvert?: boolean;
  upTo?: number;
}): GameState {
  const mine = parseCards(o.hand);
  const his = parseCards(o.declarer ?? '');
  const rest = shuffled(
    DECK.filter((c) => !mine.includes(c) && !his.includes(c)),
    rng(o.seed ?? 1),
  );
  const take = (n: number): Card[] => rest.splice(0, n);
  const hands: [Card[], Card[], Card[]] = [take(10), [...his, ...take(10 - his.length)], mine];
  const [a, b] = take(2);
  if (a === undefined || b === undefined) throw new Error('The deck is too small.');
  let g = newGame(0, 0, { hands, skat: [a, b] }, o.rules ?? PUB_RULES);
  // Middlehand (seat 2) says 18, or everything up to `upTo`, and then gives up. So the pub rule lets it say Kontra.
  for (let value = 18; value <= (o.upTo ?? 18); value = minimumCall(g.bidding) ?? Number.POSITIVE_INFINITY) {
    g = apply(g, { type: 'bid', value });
    g = apply(g, { type: 'hold' });
  }
  g = apply(g, { type: 'pass' });
  g = apply(g, { type: 'pass' });
  return apply(g, { type: 'declare', contract: contract(o.game, { hand: true, ouvert: o.ouvert ?? false }) });
}
const advice = (g: GameState, seat: Seat, settings = WITHOUT_LIMIT) =>
  finish(kontraSteps(viewOf(g, seat), settings));

describe('what a defender makes of the own hand', () => {
  it('trusts the declarer less with every trump above three', () => {
    // Clubs are trumps. One small heart after the other becomes a club.
    const hands = [
      'CJ C9 C8 H7 H8 H9 HQ SK S9 D8',
      'CJ C9 C8 C7 H8 H9 HQ SK S9 D8',
      'CJ C9 C8 C7 CQ H9 HQ SK S9 D8',
    ];
    const chances = hands.map((h) => declarerChance(H(h), CLUBS, QUIET));
    expect(chances[1]).toBeLessThan(chances[0]!);
    expect(chances[2]).toBeLessThan(chances[1]!);
    expect(chances[2]).toBeLessThan(SAY_BELOW);
  });

  it('counts a side ace for the defenders, whatever the hand', () => {
    const random = rng(5);
    let compared = 0;
    for (let i = 0; i < 600; i++) {
      const ten = shuffled(DECK, random).slice(0, 10);
      const game = Math.floor(random() * 5) as Game;
      const chance = declarerChance(toMask(ten), game, QUIET);
      // Swap a small plain card for the ace of its suit.
      const small = ten.find((c) => (c & 7) <= 2 && !isTrump(c, game));
      if (small === undefined || ten.includes((small & 24) | 6)) continue;
      const better = declarerChance(
        toMask(ten.map((c) => (c === small ? (small & 24) | 6 : c))),
        game,
        QUIET,
      );
      // Five trumps are bad news for him already, no ace makes them worse.
      const trumps = game === GRAND ? 0 : ten.filter((c) => isTrump(c, game)).length;
      if (trumps >= 5) expect(better).toBe(chance);
      else expect(better, `hand ${ten.join(' ')} game ${game}`).toBeLessThan(chance);
      compared++;
    }
    expect(compared).toBeGreaterThan(300);
  });

  it('listens to the auction: a partner who has bid, and a Grand that was not to be had for 18', () => {
    const random = rng(6);
    for (let i = 0; i < 200; i++) {
      const ten = toMask(shuffled(DECK, random).slice(0, 10));
      const game = Math.floor(random() * 5) as Game;
      for (const partner of [18, 20, 24, 30, 48, 72])
        expect(declarerChance(ten, game, { partner, bid: 72 }), `partner ${partner}`).toBeLessThan(
          declarerChance(ten, game, { partner: 0, bid: 72 }),
        );
      for (const bid of [20, 24, 33, 48, 96])
        expect(declarerChance(ten, GRAND, { partner: 0, bid }), `played for ${bid}`).toBeLessThan(
          declarerChance(ten, GRAND, QUIET),
        );
      expect(declarerChance(ten, NULL, { partner: 0, bid: 23 })).toBe(declarerChance(ten, NULL, QUIET));
    }
  });

  it('doubles a Grand with four jacks, and leaves it alone without any', () => {
    const four = named({ hand: 'CJ SJ HJ DJ CA C7 H8 H9 S9 D8', game: GRAND });
    expect(advice(four, 2)).toMatchObject({ say: true, even: EVEN });
    const none = named({ hand: 'CK CQ C9 C8 H8 H9 HQ S9 S8 D8', game: GRAND });
    expect(advice(none, 2).say).toBe(false);
    expect(advice(none, 2).declarerWins).toBeGreaterThan(0.8);
  });

  it('doubles a Grand at 48 with a sure jack trick and two aces, and not one that was to be had for 18', () => {
    // Dealt again and again around these ten cards, the declarer won 36 ± 2 of 100 in the lab (lab/lesson-kontra.sh).
    const hand = 'SJ HJ SA SK S8 DA D10 C9 C8 H7';
    const dear = advice(named({ hand, declarer: 'CJ DJ', game: GRAND, upTo: 48 }), 2);
    expect(dear.say).toBe(true);
    expect(dear.declarerWins).toBeLessThan(0.5);
    const cheap = advice(named({ hand, declarer: 'CJ DJ', game: GRAND }), 2);
    expect(cheap.say).toBe(false);
    expect(cheap.declarerWins).toBeGreaterThan(dear.declarerWins + 0.2);
  });

  it('leaves a suit game alone without a trump, whatever else it holds', () => {
    for (const hand of ['HA HK HQ H9 SA SK SQ DA DK DQ', 'H7 H8 H9 HQ S7 S8 S9 D7 D8 DQ'])
      expect(advice(named({ hand, game: CLUBS }), 2).say, hand).toBe(false);
  });

  it('nearly always doubles a Null, unless it cannot get under anything', () => {
    expect(advice(named({ hand: 'C7 C8 H7 HA HK SA S9 SK DA DQ', game: NULL }), 2).say).toBe(true);
    expect(advice(named({ hand: 'CA CK CQ HA HK HQ SA SK SQ DA', game: NULL }), 2).say).toBe(false);
  });
});

describe('who may speak', () => {
  const strong = 'CJ SJ CA C10 C9 C8 HA H7 SA D8';

  it('never advises a Kontra that the table does not allow', () => {
    const g = named({ hand: strong, game: CLUBS });
    expect(advice(g, 2).say).toBe(true);
    expect(advice(named({ hand: strong, game: CLUBS, rules: { kontra: 'off', ramsch: 'off' } }), 2).say).toBe(
      false,
    );
    expect(advice(named({ hand: strong, game: NULL, ouvert: true }), 2).say).toBe(false);
    // Once somebody has said it, nobody else can.
    expect(advice(apply(g, { type: 'kontra', seat: 2 }), 2).say).toBe(false);
  });

  it('is asked before the own first card, also when others have played', () => {
    let g = named({ hand: strong, game: CLUBS });
    const lead = viewOf(g, 1).hand.find((c) => c !== undefined)!;
    g = apply(g, { type: 'play', card: lead });
    expect(toAct(g)).toBe(2);
    expect(advice(g, 2).say).toBe(true);
    expect(advice(g, 2).declarerWins).toBe(advice(named({ hand: strong, game: CLUBS }), 2).declarerWins);
  });
});

describe('the declarer', () => {
  const sure = 'CJ SJ HJ CA C10 CK CQ C9 HA SA';
  const thin = 'HJ DJ CK CQ C9 C8 HA H8 S8 D9';

  it('answers with Re on a hand that nothing can stop, and not on a thin one', () => {
    const doubled = (declarer: string): GameState =>
      apply(
        named({
          hand: `${declarer.includes('DJ') ? 'SJ' : 'DJ'} C7 HK HQ H9 S10 SK S9 D10 DK`,
          declarer,
          game: CLUBS,
        }),
        {
          type: 'kontra',
          seat: 2,
        },
      );
    const yes = advice(doubled(sure), 1);
    expect(yes.say).toBe(true);
    expect(yes.samples).toBe(KONTRA_CLUB.layouts);
    expect(advice(doubled(thin), 1).say).toBe(false);
  });

  it('believes a Kontra: the own chance goes down', () => {
    for (let seed = 1; seed < 9; seed++) {
      const g = named({
        hand: 'DJ C7 HK HQ H9 S10 SK S9 D10 DK',
        declarer: 'CJ SJ CA CK C9 HA',
        game: CLUBS,
        seed,
      });
      const before = advice(g, 1);
      const after = advice(apply(g, { type: 'kontra', seat: 2 }), 1);
      expect(before.say).toBe(false); // there is nothing to answer yet
      expect(after.declarerWins, `deal ${seed}`).toBeLessThan(before.declarerWins - 0.02);
    }
  });

  it('can still answer after a whole trick, and counts what happened in it', () => {
    // He leads, the third player says Kontra before the own first card, and he takes his time.
    const start = named({ hand: 'DJ C7 HK HQ H9 S10 SK S9 D10 DK', declarer: sure, game: CLUBS });
    let g = apply(start, { type: 'play', card: parseCards('CJ')[0]! });
    const [first] = legalCards(g.hands[2], g.trick, CLUBS);
    // Kontra comes from the seat behind him, then both follow.
    g = apply(g, { type: 'kontra', seat: 2 });
    g = apply(g, { type: 'play', card: first! });
    const [second] = legalCards(g.hands[0], g.trick, CLUBS);
    g = apply(g, { type: 'play', card: second! });
    expect(g.tricks).toHaveLength(1);
    const late = advice(g, 1);
    expect(late.say).toBe(true);
    expect(late.declarerWins).toBeGreaterThan(0.9);
    // Once the second card is out it is too late.
    expect(advice(apply(g, { type: 'play', card: parseCards('SJ')[0]! }), 1).say).toBe(false);
  });

  it('stops at its time limit, whatever a layout costs', () => {
    const g = apply(named({ hand: 'DJ C7 HK HQ H9 S10 SK S9 D10 DK', declarer: sure, game: CLUBS }), {
      type: 'kontra',
      seat: 2,
    });
    let now = 0;
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => {
      now += 50;
      return now;
    });
    const { samples } = finish(kontraSteps(viewOf(g, 1), KONTRA_MASTER));
    clock.mockRestore();
    // The first layouts are free. After that one look at the clock per layout.
    expect(samples).toBeGreaterThanOrEqual(KONTRA_MASTER.atLeast);
    expect(samples).toBeLessThanOrEqual(KONTRA_MASTER.atLeast + KONTRA_MASTER.budget / 50);
  });

  it('comes to an end at once when somebody is in a hurry', () => {
    const g = apply(named({ hand: 'DJ C7 HK HQ H9 S10 SK S9 D10 DK', declarer: sure, game: CLUBS }), {
      type: 'kontra',
      seat: 2,
    });
    const settings = { ...KONTRA_MASTER, budget: Number.POSITIVE_INFINITY };
    const steps = kontraSteps(viewOf(g, 1), settings, rng(1), { hurry: true });
    expect(finish(steps).samples).toBe(settings.atLeast);
  });
});

describe('a beginner', () => {
  it('counts high cards, not trumps, and leaves a Null alone', () => {
    const says = (hand: string, game: Game): boolean => simpleKontra(viewOf(named({ hand, game }), 2)).say;
    expect(says('CJ HJ CA C7 HA H7 H8 S9 SQ D8', CLUBS)).toBe(true);
    expect(says('C10 HJ CA C7 H9 HA H8 S9 SQ D8', CLUBS)).toBe(true);
    // Five trumps would be reason enough, but only two of them are high.
    expect(says('CJ C10 C9 C8 C7 H7 H8 S9 SQ D8', CLUBS)).toBe(false);
    // The ten of a side suit is no trick in his eyes, and in a Grand no ten is.
    expect(says('CJ HJ CA H10 H7 H8 H9 S9 SQ D8', CLUBS)).toBe(false);
    expect(says('CJ HJ CA C10 H7 H8 H9 S9 SQ D8', GRAND)).toBe(false);
    expect(says('CJ HJ CA HA H7 H8 H9 S9 SQ D8', GRAND)).toBe(true);
    expect(says('C7 S7 H7 D7 CA CJ DJ HA SA DA', NULL)).toBe(false);
  });

  it('keeps to the rules of the table', () => {
    const hand = 'CJ SJ CA C10 HA SA DA H7 S9 D8';
    const g = named({ hand, game: CLUBS });
    expect(simpleKontra(viewOf(g, 2)).say).toBe(true);
    expect(simpleKontra(viewOf(apply(g, { type: 'kontra', seat: 2 }), 2)).say).toBe(false);
    const off = named({ hand, game: CLUBS, rules: { kontra: 'off', ramsch: 'off' } });
    expect(simpleKontra(viewOf(off, 2)).say).toBe(false);
  });

  it('answers with Re only on a hand that looks certain', () => {
    const answer = (declarer: string): boolean => {
      const g = named({ hand: 'C7 C8 HK HQ H9 S10 SK S9 D10 DK', declarer, game: CLUBS });
      expect(simpleKontra(viewOf(g, 1)).say).toBe(false); // nobody has said Kontra
      return simpleKontra(viewOf(apply(g, { type: 'kontra', seat: 2 }), 1)).say;
    };
    expect(answer('CJ SJ HJ CA C10 CK CQ C9 HA SA')).toBe(true);
    expect(answer('HJ DJ CK CQ C9 HA H8 S8 D9 D7')).toBe(false);
  });
});

describe('what the word tells the others', () => {
  /** Average number of trumps the declarer expects in the hand of seat 2. */
  function expected(g: GameState): number {
    const v = viewOf(g, 1);
    const k = knowledge(v);
    const l = dealLayouts(v, k, 3000, rng(9));
    plausibility(v, k, l);
    let sum = 0;
    let weight = 0;
    for (let i = 0; i < l.count; i++) {
      const trumps = DECK.filter((c) => ((l.hands[2][i]! >>> c) & 1) === 1 && isTrump(c, CLUBS)).length;
      sum += trumps * l.weight[i]!;
      weight += l.weight[i]!;
    }
    return sum / weight;
  }

  it('puts trumps into the hand of whoever has said Kontra', () => {
    const g = named({ hand: 'DJ C7 HK HQ H9 S10 SK S9 D10 DK', declarer: 'CJ SJ CA CK C9 HA', game: CLUBS });
    const quiet = expected(g);
    const loud = expected(apply(g, { type: 'kontra', seat: 2 }));
    expect(loud).toBeGreaterThan(quiet + 0.5);
  });
});

describe('whole deals with doubling', () => {
  it('are played legally at every strength, whatever is said', async () => {
    const ai = new DirectAi();
    let said = 0;
    let answered = 0;
    for (const [strength, deals] of [
      ['beginner', 40],
      ['club', 10],
    ] as const)
      for (let seed = 0; seed < deals; seed++) {
        let g = newGame(seed, (seed % 3) as Seat, undefined, PUB_RULES);
        while (g.phase !== 'done') {
          for (const a of announcements(g)) {
            const seat = a.type === 'kontra' ? a.seat : g.declarer!;
            // Somebody else may have been quicker.
            if (!announcements(g).some((x) => x.type === a.type)) continue;
            if (!(await ai.kontra(viewOf(g, seat), strength)).say) continue;
            g = apply(g, a);
            if (a.type === 're') answered++;
            else said++;
          }
          g = apply(g, await ai.act(viewOf(g, toAct(g)!), strength));
        }
      }
    expect(said).toBeGreaterThan(0);
    expect(answered).toBeLessThanOrEqual(said);
  });
});
