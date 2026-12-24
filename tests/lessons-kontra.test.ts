/** Everything lesson 5 claims about cards, points and odds is recomputed here. */
import { describe, expect, it } from 'vitest';
import { openValues } from '../src/ai/direct.ts';
import { advisePlay, type PlaySettings } from '../src/ai/play.ts';
import { load, moveValues, solve } from '../src/ai/solver.ts';
import {
  DEAD_LINES,
  KONTRA_SPOTS,
  LEAD_CHOICES,
  LEAD_DEAL,
  SEVENS_LINES,
  SHARP_LINES,
  SIXTY_GAME,
} from '../src/content/games/kontra.ts';
import type { Spot } from '../src/content/games/kreuz.ts';
import { saying } from '../src/content/sayings.ts';
import { parseActions, replay, startOf } from '../src/content/walkthrough.ts';
import {
  apply,
  type Card,
  cardCode,
  type GameState,
  HEARTS,
  isTrump,
  isVoid,
  knowledge,
  leadOf,
  legalCards,
  parseCard,
  parseCards,
  pointsBySide,
  type Seat,
  sumPoints,
  toAct,
  toMask,
  viewOf,
} from '../src/engine/index.ts';
import { HOLDINGS, page, QUESTIONS, VOID_ROUNDS } from '../src/lessons/kontra.tsx';
import { labGroup, labTest, pct } from '../src/ui/widgets/LabPairs.tsx';
import { leadOutcome, ORDER } from '../src/ui/widgets/LeadBySeat.tsx';
import { cardLeads, signed } from '../src/ui/widgets/LeadChart.tsx';
import { playLine, spotGame } from '../src/ui/widgets/Spot.tsx';
import { proofs, voidState } from '../src/ui/widgets/VoidDrill.tsx';

const H = parseCards;
const SAMPLES: PlaySettings = { layouts: 40, budget: 20_000, atLeast: 40, deals: 600, exact: 6 };

/** Final points of the defenders after each legal card, everybody seeing everything from then on. */
function openSpot(s: Spot): Map<string, number> {
  load({
    game: spotGame(s),
    declarer: s.declarer as Seat,
    hands: s.hands.map((h) => toMask(H(h))) as unknown as [number, number, number],
    leader: s.leader as Seat,
    trick: H(s.trick),
    points: s.declarerHas,
  });
  const out = new Int32Array(32).fill(-1);
  moveValues(out);
  const m = new Map<string, number>();
  out.forEach((v, c) => {
    if (v >= 0) m.set(cardCode(c), 120 - v);
  });
  return m;
}

const open = (g: GameState): Map<string, number> =>
  new Map(openValues(g).map((v) => [cardCode(v.card), 120 - v.declarerPoints]));

/** Where the positions of the page come from: the deal and everything played before. Simulated players on all three seats. */
const HISTORY = {
  whichFull: {
    dealer: 0,
    hands: [
      'CA CQ C9 C7 SK S9 S8 S7 D10 D8',
      'DA DK D9 D7 DJ HA H10 HQ H8 H7',
      'CJ CK C8 SJ SA S10 HJ DQ HK H9',
    ],
    skat: 'C10 SQ',
    before: 'pass; pass; bid 18; pickup; declare H C10 SQ; H7 H9 CQ HJ S7 H8 SJ C7 HQ DQ D8 DK DJ CJ',
  },
  notYet: {
    dealer: 0,
    hands: [
      'H8 SJ S10 S7 CA C9 C8 C7 D10 DQ',
      'CJ H10 HK HQ S9 HJ DJ DA DK D8',
      'HA H9 H7 SA SK SQ S8 CK D9 D7',
    ],
    skat: 'C10 CQ',
    before:
      'pass; pass; bid 18; pickup; declare H C10 CQ; S9 SA S7 S8 S10 DJ CJ H7 H8 HJ H9 SJ CA HK CK HQ HA C7 SQ',
  },
  leaveIt: {
    dealer: 0,
    hands: [
      'HK H7 SQ HJ CA DJ D10 DQ D9 D7',
      'SA S10 S9 S8 C10 CK CQ C8 DA DK',
      'CJ HA H10 HQ H9 H8 SJ S7 C9 C7',
    ],
    skat: 'SK D8',
    before: 'bid 18; pass; pass; pickup; declare H SK D8; C8 C9 CA DQ DA H8 SJ H7 S8 C7 D10 C10 CQ S7',
  },
  second: {
    dealer: 1,
    hands: [
      'H10 HK S10 S7 CA CQ C8 DA DK D9',
      'CJ H9 SA SK SQ S8 C10 CK C9 DQ',
      'HA HQ H8 H7 SJ S9 HJ DJ D8 D7',
    ],
    skat: 'C7 D10',
    before: 'pass; pass; bid 18; pickup; declare H C7 D10; D7 DA DQ S10 SA S9 C9 H7 C8 DJ H10 CJ H9 HJ HK D8',
  },
  takeOver: {
    dealer: 0,
    hands: [
      'CA CK C9 C7 SJ S9 DK DQ D8 D7',
      'CJ C10 C8 HA HQ H9 SQ S7 D10 D9',
      'H10 HK H8 H7 HJ SA S10 SK DJ DA',
    ],
    skat: 'CQ S8',
    before:
      'bid 18; pass; pass; pickup; declare H CQ S8; S7 S10 S9 H7 SJ HQ CK C8 H8 DJ DQ H9 HJ D7 CJ HA HK C7 C10 SK',
  },
} as const;

type Known = keyof typeof HISTORY;
const stateOf = (id: Known): GameState => {
  const h = HISTORY[id];
  let g = startOf({
    dealer: h.dealer as Seat,
    hands: [...h.hands] as [string, string, string],
    skat: h.skat,
  });
  for (const a of parseActions(h.before)) g = apply(g, a);
  return g;
};
const codes = (cards: readonly Card[]): string[] => cards.map(cardCode).sort();

describe('the annotated game', () => {
  const states = replay(SIXTY_GAME);
  const ours = (g: GameState): number => pointsBySide(g).defenders;
  /** State after the step with these actions. */
  const at = (text: string): GameState => {
    const i = SIXTY_GAME.steps.findIndex((s) => s.do === text);
    expect(i, text).toBeGreaterThanOrEqual(0);
    return states[i + 1]!;
  };

  it('ends 61 to 59, with three points in the skat', () => {
    const end = states.at(-1)!;
    expect(end.result).toMatchObject({ won: false, declarerPoints: 59, defenderPoints: 61 });
    expect(sumPoints(end.skat)).toBe(3);
    expect(pointsBySide(end).declarer).toBe(56);
  });

  it('is worth 60 to 60 with open cards', () => {
    const start = states[SIXTY_GAME.steps.findIndex((s) => s.do?.startsWith('pickup')) + 1]!;
    expect(Math.max(...open(start).values())).toBe(60);
  });

  it('has the counts of the comments', () => {
    expect(ours(at('SA S8 S7'))).toBe(11);
    expect(ours(at('S10 S9 DA'))).toBe(32);
    expect(sumPoints(H('S10 S9 DA'))).toBe(21);
    expect(sumPoints(H('SQ DJ C9'))).toBe(5);
    expect(sumPoints(H('SJ HK HQ'))).toBe(9);
    expect(ours(at('DK'))).toBe(47);
    expect(60 - ours(at('DK'))).toBe(13);
    expect(ours(at('CK D8 C10'))).toBe(61);
    // Trumps after the fifth trick: seven gone, four out.
    const g = at('SJ HK HQ');
    const out = knowledge(viewOf(g, 0)).trumpsOut;
    expect(codes(out)).toEqual(codes(H('HA H10 H9 H7')));
    // Before the tenth card of the declarer shows: three cards each, two of his are trumps.
    const late = at('D10 CQ H9');
    expect(late.hands[1].filter((c) => isTrump(c, HEARTS))).toEqual(H('H10'));
    // The ten cards the reader names at the end.
    const taken = states.at(-1)!.tricks.map((t) => t.cards[(4 - t.leader) % 3]!);
    expect(codes(taken)).toEqual(codes(H('CJ SJ DJ H10 H9 H7 CA CK S9 S8')));
  });

  it('asks three times, and each time the card played is the right answer', () => {
    const asks = SIXTY_GAME.steps.filter((s) => s.ask);
    expect(asks).toHaveLength(3);
    for (const s of asks) {
      const right = s.ask!.options.filter((o) => o.right);
      expect(right).toHaveLength(1);
      const card = parseCard(s.do!.split(' ')[0]!);
      expect(right[0]!.text).toContain(['♦', '♥', '♠', '♣'][card >> 3]! + cardCode(card).slice(1));
    }
    for (const s of SIXTY_GAME.steps) if (s.say) saying(s.say);
  });

  it('loses the last three tricks if the ten of clubs goes on the heart ace', () => {
    const i = SIXTY_GAME.steps.findIndex((s) => s.do === 'DK');
    const v = open(states[i]!);
    expect(v.get('DK')!).toBeGreaterThanOrEqual(60);
    expect(v.get('C10')!).toBeLessThan(60);
  });

  it('gives away points against open cards only where the comments say so', () => {
    const slips: Record<string, number> = {};
    let g = states[0]!;
    for (const step of SIXTY_GAME.steps)
      for (const a of parseActions(step.do ?? '')) {
        if (a.type === 'play') {
          const v = open(g);
          const declarer = toAct(g) === g.declarer;
          const best = (declarer ? Math.min : Math.max)(...v.values());
          const loss = Math.abs(v.get(cardCode(a.card))! - best);
          if (loss) slips[`${g.tricks.length + 1} ${cardCode(a.card)}`] = loss;
        }
        g = apply(g, a);
      }
    // One point from the declarer's chair, and the game is lost either way.
    expect(slips).toEqual({ '5 SJ': 1 });
  });

  it('is played the way the strong computer player would play it, in every question', () => {
    SIXTY_GAME.steps.forEach((s, i) => {
      if (!s.ask) return;
      const o = advisePlay(viewOf(states[i]!, 0), SAMPLES).options;
      const card = parseCard(s.do!.split(' ')[0]!);
      const mine = o.find((x) => x.card === card)!;
      expect(
        mine.win,
        `step ${i + 1}: ${o.map((x) => `${cardCode(x.card)} ${x.win.toFixed(2)}`).join(', ')}`,
      ).toBeGreaterThanOrEqual(o[0]!.win - 0.08);
    });
  });
});

describe('positions', () => {
  it('account for all cards and 120 points', () => {
    for (const [id, s] of Object.entries(KONTRA_SPOTS) as [string, Spot][]) {
      const all = [...s.hands.flatMap(H), ...H(s.trick), ...H(s.skat)];
      expect(new Set(all).size, id).toBe(all.length);
      expect((32 - all.length) % 3, id).toBe(0);
      expect(s.declarerHas, id).toBeGreaterThanOrEqual(sumPoints(H(s.skat)));
      const rest = 120 - s.declarerHas - sumPoints([...s.hands.flatMap(H), ...H(s.trick)]);
      // "You two …" on the page
      const said = {
        whichFull: 10,
        notYet: 29,
        leaveIt: 31,
        second: 49,
        takeOver: 24,
        dead: 45,
        sevens: 35,
        sharp: 40,
      };
      expect(rest, id).toBe(said[id as keyof typeof said]);
      const legal = legalCards(H(s.hands[0]), H(s.trick), spotGame(s));
      expect([...openSpot(s).keys()].sort(), id).toEqual(codes(legal));
    }
  });

  it('come from real games', () => {
    for (const id of Object.keys(HISTORY) as Known[]) {
      const g = stateOf(id);
      const s: Spot = KONTRA_SPOTS[id];
      expect(toAct(g), id).toBe(0);
      expect(g.declarer, id).toBe(s.declarer);
      expect(g.leader, id).toBe(s.leader);
      expect(g.trick.map(cardCode).join(' '), id).toBe(s.trick);
      for (const p of [0, 1, 2] as Seat[])
        expect(codes(g.hands[p]), `${id} ${p}`).toEqual(codes(H(s.hands[p]!)));
      expect(codes(g.skat), id).toEqual(codes(H(s.skat)));
      expect(pointsBySide(g).declarer + sumPoints(g.skat), id).toBe(s.declarerHas);
    }
  });

  it('safe trick: every full is far better than a dud, the bare ten is not worse than the ace', () => {
    const v = openSpot(KONTRA_SPOTS.whichFull);
    expect(v.get('D10')! + 1).toBeGreaterThanOrEqual(v.get('CA')!);
    for (const dud of ['C9', 'S9', 'S8']) expect(v.get(dud)!).toBeLessThanOrEqual(v.get('D10')! - 10);
    // Nobody has seen the ace of diamonds, and the declarer has it.
    const g = stateOf('whichFull');
    expect(g.tricks.flatMap((t) => t.cards)).not.toContain(parseCard('DA'));
    expect(g.hands[1]).toContain(parseCard('DA'));
  });

  it('not safe yet: the clubs cost nothing, a full costs the trick', () => {
    const v = openSpot(KONTRA_SPOTS.notYet);
    expect(v.get('C9')).toBe(v.get('C8'));
    expect(v.get('D10')!).toBeLessThan(v.get('C9')!);
    expect(v.get('DQ')!).toBeLessThan(v.get('C9')!);
    expect(sumPoints(H('SQ D10 H10'))).toBe(23);
    expect(codes(H(KONTRA_SPOTS.notYet.hands[1]).filter((c) => isTrump(c, HEARTS)))).toEqual(['H10']);
  });

  it('leave it: the queen beats him, a trump on your own trick gives him the game', () => {
    const v = openSpot(KONTRA_SPOTS.leaveIt);
    expect(v.get('SQ')).toBe(Math.max(...v.values()));
    expect(v.get('SQ')!).toBeGreaterThanOrEqual(60);
    for (const t of ['HK', 'HJ', 'DJ']) expect(v.get(t)!, t).toBeLessThan(60);
    for (const d of ['D9', 'D7']) expect(v.get(d)!, d).toBeGreaterThanOrEqual(60);
  });

  it('second hand high: 63 with the king, 59 with the nine', () => {
    const v = openSpot(KONTRA_SPOTS.second);
    expect([v.get('DK'), v.get('D9')]).toEqual([63, 59]);
    expect(49 + sumPoints(H('D8 DK C10'))).toBe(63);
    expect(49 + sumPoints(H('D8 D9 C10'))).toBe(59);
    expect([...v.keys()].sort()).toEqual(['D9', 'DK']);
  });

  it('taking over: 25 points now, or nothing for the ace later', () => {
    const s = KONTRA_SPOTS.takeOver;
    const v = openSpot(s);
    expect(v.get('CA')!).toBeGreaterThan(v.get('C9')!);
    expect(sumPoints(H('C10 SK CA'))).toBe(25);
    expect([...v.keys()].sort()).toEqual(['C9', 'CA']);
    const his = H(s.hands[2]);
    expect(his.some((c) => leadOf(c, HEARTS) === 3)).toBe(false);
    expect(his.some((c) => isTrump(c, HEARTS))).toBe(true);
  });

  it('the strong player agrees when it sees only its own cards', () => {
    const best: Record<Known, string[]> = {
      whichFull: ['D10'],
      notYet: ['C9', 'C8'],
      leaveIt: ['SQ'],
      second: ['DK'],
      takeOver: ['CA'],
    };
    for (const id of Object.keys(best) as Known[]) {
      const o = advisePlay(viewOf(stateOf(id), 0), SAMPLES).options;
      const text = `${id}: ${o.map((x) => `${cardCode(x.card)} ${x.win.toFixed(2)}`).join(', ')}`;
      const mine = Math.max(...o.filter((x) => best[id].includes(cardCode(x.card))).map((x) => x.win));
      expect(mine, text).toBeGreaterThanOrEqual(o[0]!.win - 0.05);
    }
  });

  it('two sevens: only the diamond beats him, and neither he nor partner has thrown anything away', () => {
    const s = KONTRA_SPOTS.sevens;
    const v = openSpot(s);
    expect([...v].filter(([, p]) => p >= 60).map(([c]) => c)).toEqual(['D7']);
    const [lead, threw] = s.trick.split(' ') as [string, string];
    const partner: Spot = { ...s, trick: lead, hands: [s.hands[0], s.hands[1], `${s.hands[2]} ${threw}`] };
    // The declarer to lead, then partner to throw: both cards are as good as any other.
    load({
      game: HEARTS,
      declarer: 1,
      hands: [toMask(H(partner.hands[0])), toMask(H(`${s.hands[1]} ${lead}`)), toMask(H(partner.hands[2]))],
      leader: 1,
      trick: [],
      points: s.declarerHas,
    });
    expect(120 - solve()).toBe(61);
    expect(v.get('D7')).toBe(61);
  });

  it('plays the open lines as well as possible', () => {
    for (const [s, lines, ends] of [
      [KONTRA_SPOTS.dead, DEAD_LINES, [52, 60]],
      [KONTRA_SPOTS.sevens, SEVENS_LINES, [50, 61]],
      [KONTRA_SPOTS.sharp, SHARP_LINES, [55, 65]],
    ] as const) {
      const v = openSpot(s);
      expect(lines.map((l) => playLine(s, l.cards).defenders)).toEqual(ends);
      lines.forEach((l, i) => {
        expect(v.get(l.cards.split(' ')[0]!)).toBe(ends[i]);
      });
    }
    // The texts: fifteen points for the king of clubs, 15 for the small diamond, 25 for the ten.
    expect(playLine(KONTRA_SPOTS.dead, DEAD_LINES[1].cards).tricks[0]).toMatchObject({
      points: 15,
      winner: 2,
    });
    expect(playLine(KONTRA_SPOTS.sharp, SHARP_LINES[0].cards).tricks[0]).toMatchObject({
      points: 15,
      winner: 1,
    });
    expect(playLine(KONTRA_SPOTS.sharp, SHARP_LINES[1].cards).tricks[0]).toMatchObject({
      points: 25,
      winner: 1,
    });
    expect(
      SEVENS_LINES.map(
        (l) => playLine(KONTRA_SPOTS.sevens, l.cards).tricks.find((t) => t.winner === 2)!.points,
      ),
    ).toEqual([15, 26]);
    // "One real trick left for us, if any": every other trick we win is empty.
    for (const l of SHARP_LINES) {
      const won = playLine(KONTRA_SPOTS.sharp, l.cards).tricks.filter((t) => t.winner !== 2);
      expect(won.filter((t) => t.points > 0)).toHaveLength(1);
    }
  });
});

describe('the opening lead', () => {
  const deal = (seat: 'next' | 'last') => {
    const declarer: Seat = seat === 'next' ? 1 : 2;
    const hands: [Card[], Card[], Card[]] = [H(LEAD_DEAL.you), [], []];
    hands[declarer] = H(LEAD_DEAL.declarer);
    hands[(3 - declarer) as Seat] = H(LEAD_DEAL.partner);
    return { declarer, hands };
  };
  const skat = sumPoints(H(LEAD_DEAL.skat));

  it('is one complete deal', () => {
    const all = [LEAD_DEAL.you, LEAD_DEAL.declarer, LEAD_DEAL.partner, LEAD_DEAL.skat].flatMap(H);
    expect(new Set(all).size).toBe(32);
  });

  it('shows for both seats what each lead is worth, and a first trick of best play', () => {
    for (const seat of ['next', 'last'] as const)
      for (const c of LEAD_CHOICES) {
        const { declarer, hands } = deal(seat);
        const l = c[seat];
        const cards = H(l.cards);
        const from = (k: number): number => {
          const left = hands.map((h, i) => h.filter((x) => !(i < k && x === cards[i])));
          load({
            game: HEARTS,
            declarer,
            hands: left.map(toMask) as [number, number, number],
            leader: 0,
            trick: cards.slice(0, k),
            points: skat,
          });
          return 120 - solve();
        };
        for (const k of [1, 2]) expect(from(k), `${c.id} ${seat} after ${k}`).toBe(l.ours);
        const o = leadOutcome(l, seat);
        expect(ORDER[seat][o.winner] !== 'Declarer').toBe(o.ours);
        const rest = hands.map((h, i) => toMask(h.filter((x) => x !== cards[i]))) as [number, number, number];
        load({
          game: HEARTS,
          declarer,
          hands: rest,
          leader: o.winner as Seat,
          trick: [],
          points: skat + (o.ours ? 0 : o.points),
        });
        expect(120 - solve(), `${c.id} ${seat} after the trick`).toBe(l.ours);
      }
  });

  it('beats him with every suit in the middle, and only with the single club at the end', () => {
    const won = (seat: 'next' | 'last'): string[] =>
      LEAD_CHOICES.filter((c) => c[seat].ours >= 60).map((c) => c.id);
    expect(won('next')).toHaveLength(4);
    expect(won('last')).toEqual(['short']);
    expect(Math.max(...LEAD_CHOICES.map((c) => c.next.ours))).toBe(LEAD_CHOICES[0]!.next.ours);
    expect(LEAD_CHOICES.find((c) => c.id === 'middle')!.last.ours).toBe(59);
  });

  it('proves the skat in the first thinking block', () => {
    const { hands } = deal('next');
    const cards = H(LEAD_CHOICES[0]!.next.cards);
    expect(cards.map(cardCode)).toEqual(['D7', 'H9', 'H10']);
    const mine = hands[0].filter((c) => leadOf(c, HEARTS) === 0);
    expect(mine).toHaveLength(5);
    expect(codes(H(LEAD_DEAL.skat))).toEqual(['DK', 'DQ']);
    expect(skat).toBe(7);
    // "five or six trumps": he has five and five black cards
    expect(hands[1].filter((c) => isTrump(c, HEARTS))).toHaveLength(5);
    expect(hands[0].filter((c) => leadOf(c, HEARTS) === 3)).toHaveLength(1);
    expect(hands[0].filter((c) => leadOf(c, HEARTS) === 2)).toHaveLength(2);
  });
});

describe('what the lab found', () => {
  it('the seat rule is hardly measurable', () => {
    const t = labTest('suit-length');
    const next = labGroup(t.played, 'declarer plays next');
    const last = labGroup(t.played, 'partner plays next');
    expect(next.diff).toBeGreaterThan(0);
    expect(Math.abs(last.diff)).toBeLessThan(0.01);
    for (const g of [next, last]) {
      expect(Math.abs(g.diff)).toBeLessThan(2 * g.se);
      // "below 3 or 4 may be chance"
      expect(Math.round(200 * g.se)).toBeGreaterThanOrEqual(3);
      expect(Math.round(200 * g.se)).toBeLessThanOrEqual(4);
    }
  });

  it('ranks the first cards the way the table does', () => {
    const { leads } = cardLeads();
    const diff = (start: string): number => leads.find((l) => l.lead.startsWith(start))!.diff;
    expect(diff('singleton')).toBe(Math.max(...leads.map((l) => l.diff)));
    expect(diff('ten without')).toBe(Math.min(...leads.map((l) => l.diff)));
    for (const good of ['singleton', 'ace', 'king or queen']) expect(diff(good)).toBeGreaterThan(0.02);
    expect(diff('dud from a doubleton')).toBeLessThan(0);
    // "The kind of card matters more than the length of the suit."
    expect(diff('singleton') - diff('ten without')).toBeGreaterThan(
      2 * labTest('suit-length').openCards.diff,
    );
    expect(HOLDINGS.map((h) => h[1])).toEqual(['yes', 'yes', 'yes', 'yes', 'no', 'no', 'no', 'no', 'no']);
    expect([signed(0.057), signed(0), signed(-0.016)]).toEqual(['+5.7', '0', '−1.6']);
  });

  it('is against trump leads, also in the cases that are supposed to be exceptions', () => {
    const t = labTest('trump-lead');
    expect(t.played.diff).toBeLessThan(-2 * t.played.se);
    expect(t.openCards.diff).toBeLessThan(-0.1);
    for (const g of ['declarer has 4 or 5', 'leader holds 4 or more'])
      for (const mode of [t.played, t.openCards]) expect(labGroup(mode, g).diff, g).toBeLessThan(0);
  });

  it('leans against dead suits, without proof', () => {
    const { played } = labTest('leave-suit');
    expect(pct(-played.diff)).toBeGreaterThanOrEqual(3);
    expect(-played.diff).toBeLessThan(3 * played.se);
  });
});

describe('the void drill', () => {
  it('has legal tricks, and the texts say what the cards prove', () => {
    const found = VOID_ROUNDS.map((r) => {
      const g = voidState(r);
      const all = [...g.tricks.flatMap((t) => t.cards), ...g.hands.flat(), ...g.skat];
      expect(new Set(all).size).toBe(32);
      const k = knowledge(viewOf(g, 0));
      const list = proofs(g).map(
        (p) => `${p.seat === g.declarer ? 'declarer' : 'partner'} ${'♦♥♠♣T'[p.lead]}`,
      );
      for (const p of proofs(g)) expect(isVoid(k, p.seat, p.lead)).toBe(true);
      return { list: list.sort(), out: codes(k.trumpsOut), k, g };
    });
    expect(found.map((f) => f.list)).toEqual([
      ['declarer ♠', 'partner ♦'],
      ['declarer ♠', 'partner T'],
      ['declarer ♥', 'declarer ♦', 'partner ♥'],
    ]);
    // Round 2: three trumps out, all with the declarer.
    expect(found[1]!.out).toEqual(codes(H('CJ C10 C8')));
    for (const c of H('CJ C10 C8')) expect(found[1]!.g.hands[found[1]!.g.declarer!]).toContain(c);
    // Every void the engine knows about is a box in the grid with a proof.
    for (const f of found)
      for (const seat of [1, 2] as Seat[])
        for (const lead of [0, 1, 2, 3, 4] as const)
          if (lead !== f.g.contract!.game && isVoid(f.k, seat, lead))
            expect(proofs(f.g).some((p) => p.seat === seat && p.lead === lead)).toBe(true);
  });
});

describe('page and quiz', () => {
  it('has one right option per question, not always in the same place', () => {
    expect(page.description.length).toBeLessThan(500);
    expect(QUESTIONS.length).toBeGreaterThanOrEqual(8);
    expect(QUESTIONS.length).toBeLessThanOrEqual(10);
    for (const q of QUESTIONS) {
      expect(q.options[q.answer]).toBeTruthy();
      expect(new Set(q.options).size).toBe(q.options.length);
      if (q.cards) expect(new Set(H(q.cards)).size).toBe(H(q.cards).length);
      // Cards named in the options are in the hand shown.
      if (q.cards)
        for (const o of q.options) {
          const c = o.match(/^[♦♥♠♣](?:10|[789QKAJ])/)?.[0];
          if (c) expect(H(q.cards), o).toContain(parseCard(c));
        }
    }
    for (const place of [0, 1, 2])
      expect(QUESTIONS.filter((q) => q.answer === place).length).toBeLessThanOrEqual(4);
  });

  it('counts the sharp ten right', () => {
    expect(39 + sumPoints(H('D10 DA'))).toBe(60);
    expect(39 + sumPoints(H('D8 DA DK'))).toBeLessThan(60);
  });
});
