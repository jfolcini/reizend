import { describe, expect, it } from 'vitest';
import {
  asksForGame,
  equalCards,
  framesAfter,
  gameOf,
  judge,
  optionOrder,
  sayLabel,
  trickText,
} from '../src/app/scenario-judge.ts';
import { gameAtQuestion, type Scenario } from '../src/content/scenario.ts';
import { SCENARIOS } from '../src/content/scenarios/index.ts';
import {
  type Card,
  cardCode,
  contract,
  type GameState,
  GRAND,
  legalCards,
  NULL,
  parseCard,
  parseCards,
  type Seat,
} from '../src/engine/index.ts';

const C = parseCard;
/** You sit in forehand and play diamonds. */
const alone = {
  level: 'karo' as const,
  dealer: 2 as const,
  hands: [
    'CJ HJ DA DK D9 D7 SA S8 C10 H8',
    'SJ DQ D8 CA C8 S10 SQ S7 HK H9',
    'DJ D10 CK C9 C7 SK S9 H10 HQ H7',
  ] as [string, string, string],
  skat: 'HA CQ',
  titleDe: '',
  situation: '',
  question: '',
  think: ['One.', 'Two.'],
  takeaway: '',
};
/** The same deal, one seat on: the player on your left plays diamonds, your partner sits on your right. */
const defending = {
  ...alone,
  dealer: 0 as const,
  hands: [alone.hands[2], alone.hands[0], alone.hands[1]] as [string, string, string],
};
const AUCTION = 'pass; bid 18; hold; pass; pickup';

const last: Scenario = {
  ...alone,
  id: 't-last',
  title: 'Last to play',
  kind: 'play',
  before: `${AUCTION}; declare D C10 CQ; CJ D8 DJ; HJ SJ D10; CA CK`,
  options: [
    { pick: 'DA', verdict: 'best', why: 'The ace.' },
    { pick: 'D7', verdict: 'fine', why: 'The seven.' },
  ],
  otherwise: 'Something else.',
  after: 'DA; DK DQ C7; HA H9 H7; SA S7 S9; S8 S10 SK; HK H10 H8; C9 D7 C8; D9 SQ HQ',
};
const two: Scenario = {
  ...alone,
  id: 't-two',
  title: 'Two cards',
  kind: 'discard',
  before: AUCTION,
  options: [
    { pick: 'C10 CQ D', verdict: 'best', why: 'Clubs away.' },
    { pick: 'S8 H8 D', verdict: 'fine', why: 'Two losers.' },
    { pick: 'C10 H8 D', verdict: 'bad', why: 'Half of it.' },
    { pick: 'C10 CQ N', verdict: 'bad', why: 'With six trumps?' },
  ],
};
const bid: Scenario = {
  ...alone,
  id: 't-bid',
  title: 'Achtzehn',
  kind: 'bid',
  before: 'pass; bid 18',
  options: [
    { pick: 'hold', verdict: 'best', why: 'Yes.' },
    { pick: 'pass', verdict: 'bad', why: 'No.' },
  ],
  after: 'hold; pass; pickup; declare D C10 CQ; CJ D8 DJ; HJ SJ D10',
};

describe('judging an answer', () => {
  const g = gameAtQuestion(last);
  const play = (code: string) => judge(last, g, { kind: 'play', card: C(code) });

  it('finds the option that was played', () => {
    expect(play('DA')).toMatchObject({ verdict: 'best', why: 'The ace.' });
    expect(play('D7')).toMatchObject({ verdict: 'fine', why: 'The seven.' });
    expect(play('D7').best.pick).toBe('DA');
  });
  it('uses the common answer for every other card', () => {
    expect(play('S8')).toMatchObject({ verdict: 'bad', why: 'Something else.', option: null });
  });
  it('treats equal cards alike and says so', () => {
    // ♦8 has been played, so nothing is left between ♦9 and ♦7.
    const j = play('D9');
    expect(j.verdict).toBe('fine');
    expect(j.why).toBe('♦9 and ♦7 are the same card here. The seven.');
  });
  it('compares two cards and the game', () => {
    const at = gameAtQuestion(two);
    const put = (cards: string, game: string | null) =>
      judge(two, at, {
        kind: 'discard',
        cards: parseCards(cards) as [Card, Card],
        game: game === null ? null : gameOf(game),
      });
    expect(put('CQ C10', 'D')).toMatchObject({ verdict: 'best', why: 'Clubs away.' });
    expect(put('H8 S8', 'D')).toMatchObject({ verdict: 'fine' });
    expect(put('CQ C10', 'H')).toMatchObject({ verdict: 'bad', option: null });
    expect(put('CQ C10', 'H').why).toMatch(/cards are right/);
    expect(put('SA S8', 'D').why).toMatch(/game is right/);
    expect(put('SA S8', 'C').verdict).toBe('bad');
    expect(asksForGame(two)).toBe(true);
    // A question that fixes the game leaves the letter out, or has the same one everywhere.
    const fixed: Scenario = { ...two, options: [{ pick: 'C10 CQ', verdict: 'best', why: 'x' }] };
    expect(asksForGame(fixed)).toBe(false);
    expect(asksForGame({ ...two, options: two.options.slice(0, 2) })).toBe(false);
    expect(
      judge(fixed, at, { kind: 'discard', cards: parseCards('CQ C10') as [Card, Card], game: null }).verdict,
    ).toBe('best');
  });
  it('takes bids and written options by their text', () => {
    const at = gameAtQuestion(bid);
    expect(judge(bid, at, { kind: 'say', pick: 'hold' }).verdict).toBe('best');
    expect(judge(bid, at, { kind: 'say', pick: 'pass' }).verdict).toBe('bad');
    expect(sayLabel('hold', at)).toEqual({ en: 'Yes to 18', de: 'Ja' });
    expect(sayLabel('pass', at)).toEqual({ en: 'Pass', de: 'Weg' });
    expect(sayLabel('22', at)).toEqual({ en: 'Say 22', de: 'Zwo' });
    expect(gameOf('C10 CQ G')).toBe(GRAND);
    expect(gameOf('C10 CQ N')).toBe(NULL);
    expect(gameOf('C10 CQ')).toBeNull();
  });
});

describe('the order of the buttons', () => {
  const picks = (kind: 'bid' | 'choice', id: string, ...list: string[]) =>
    optionOrder({
      ...bid,
      id,
      kind,
      options: list.map((pick, i) => ({ pick, verdict: i ? 'bad' : 'best', why: '' })),
    }).map((o) => o.pick);

  it('goes yes, numbers, pass in the auction', () => {
    expect(picks('bid', 'a', 'pass', '22', '18', 'hold')).toEqual(['hold', '18', '22', 'pass']);
  });
  it('counts up when all answers are numbers', () => {
    expect(picks('choice', 'a', '48', '24', '110')).toEqual(['24', '48', '110']);
  });
  it('hides that the authors write the best answer first', () => {
    const list = ['right', 'wrong', 'worse', 'worst'];
    const at = Array.from({ length: 200 }, (_, i) =>
      picks('choice', `puzzle-${i}`, ...list).indexOf('right'),
    );
    for (const place of [0, 1, 2, 3]) {
      const share = at.filter((x) => x === place).length / at.length;
      expect(share).toBeGreaterThan(0.13);
      expect(share).toBeLessThan(0.37);
    }
    expect(picks('choice', 'x', ...list)).toEqual(picks('choice', 'x', ...list));
    expect(picks('choice', 'x', ...list).sort()).toEqual([...list].sort());
  });
});

describe('equal cards', () => {
  const at = (hand: string, trick: string, game: number): GameState => {
    const g = gameAtQuestion(last);
    return {
      ...g,
      contract: contract(game as 0),
      hands: [parseCards(hand), [], []],
      trick: parseCards(trick),
      tricks: [],
      skat: [],
      pickedUp: false,
    };
  };
  it('needs the same suit, the same points and nothing in between', () => {
    expect(equalCards(at('H7 H8 S7', '', 0), C('H7'), C('H8'))).toBe(true);
    expect(equalCards(at('H7 H8 S7', '', 0), C('H7'), C('S7'))).toBe(false);
    // ♥8 is still out there.
    expect(equalCards(at('H7 H9', '', 0), C('H7'), C('H9'))).toBe(false);
    // … or lies in the current trick, where it makes all the difference.
    expect(equalCards(at('H7 H9', 'H8', 0), C('H7'), C('H9'))).toBe(false);
    // King and queen touch, but one point is one point.
    expect(equalCards(at('HK HQ', '', 0), C('HK'), C('HQ'))).toBe(false);
    expect(equalCards(at('CJ SJ', '', 0), C('CJ'), C('SJ'))).toBe(true);
    expect(equalCards(at('CJ HJ', '', 0), C('CJ'), C('HJ'))).toBe(false);
    // ♦J is a trump, ♦7 is not in a hearts game.
    expect(equalCards(at('DJ D7', '', 1), C('DJ'), C('D7'))).toBe(false);
  });
  it('counts only the order in Null', () => {
    expect(equalCards(at('H9 H10', '', NULL), C('H9'), C('H10'))).toBe(true);
    expect(equalCards(at('HJ HQ', '', NULL), C('HJ'), C('HQ'))).toBe(true);
    expect(equalCards(at('H9 HJ', '', NULL), C('H9'), C('HJ'))).toBe(false);
  });
});

describe('the rest of the deal', () => {
  it('goes trick by trick and ends with the count', () => {
    const frames = framesAfter(last, gameAtQuestion(last));
    expect(frames).toHaveLength(8);
    expect(frames[0]!.text).toBe('Left leads ♣A, Right plays ♣K, you trump with ♦A. 26 points for you.');
    expect(frames[0]!.trick?.points).toBe(26);
    const end = frames.at(-1)!;
    expect(end.state.phase).toBe('done');
    expect(end.text).toContain('78 to 42');
  });
  it('sums up auction and announcement in one step', () => {
    const frames = framesAfter(bid, gameAtQuestion(bid));
    expect(frames[0]!.text).toBe(
      'You say yes. Right passes. You pick up the skat. You put ♣10 ♣Q away and announce *Karo*.',
    );
    expect(frames).toHaveLength(3);
  });
  it('is empty when there is nothing to show', () => {
    expect(framesAfter(two, gameAtQuestion(two))).toEqual([]);
  });
  it('names the side that gets the points', () => {
    const t = { leader: 2 as Seat, cards: parseCards('CA C7 C10'), winner: 2 as Seat, points: 21 };
    expect(trickText(t, 0, 1)).toBe('Right leads ♣A, you play ♣7, Left plays ♣10. 21 points for your side.');
    expect(trickText({ ...t, winner: 1 }, 0, 1)).toContain('for the declarer');
    expect(trickText({ ...t, winner: 1 }, 0, 0)).toContain('for them');
    expect(trickText({ ...t, cards: parseCards('C9 C7 C8'), points: 0 }, 0, 0)).toContain('No points');
    expect(trickText({ ...t, cards: parseCards('CA H7 C10') }, 0, 1)).toContain('you throw ♥7');
    expect(trickText(t, NULL, 1)).toContain('Right takes the trick.');
  });
  it('seats the defenders the way the puzzle says', () => {
    const s: Scenario = {
      ...defending,
      id: 't-def',
      title: '',
      kind: 'play',
      before: `${AUCTION}; declare D C10 CQ; CJ D8 DJ; HJ SJ D10; CA`,
      options: [{ pick: 'C7', verdict: 'best', why: '' }],
    };
    const g = gameAtQuestion(s);
    expect(g.declarer).toBe(1);
    expect(judge(s, g, { kind: 'play', card: C('CK') }).verdict).toBe('bad');
  });
});

/** The player has to cope with everything the authors write, so run the real puzzles through it as well. */
describe('the published puzzles', () => {
  it('open, accept their own answers and play on', () => {
    for (const s of SCENARIOS) {
      const g = gameAtQuestion(s);
      const best = s.options.find((o) => o.verdict === 'best');
      expect(best, s.id).toBeDefined();
      expect(s.id, 'ids are part of the address').toMatch(/^[a-z0-9-]+$/);
      expect(new Set(optionOrder(s))).toEqual(new Set(s.options));
      for (const o of s.options) {
        const cards = o.pick
          .split(/\s+/)
          .filter((w) => /^[DHSC](7|8|9|10|[QKAJ])$/.test(w))
          .map(C);
        const answer =
          s.kind === 'play'
            ? ({ kind: 'play', card: cards[0]! } as const)
            : s.kind === 'discard'
              ? ({ kind: 'discard', cards: cards as [Card, Card], game: gameOf(o.pick) } as const)
              : ({ kind: 'say', pick: o.pick } as const);
        expect(judge(s, g, answer).verdict, `${s.id}: ${o.pick}`).toBe(o.verdict);
      }
      if (s.kind === 'play')
        for (const c of legalCards(g.hands[0], g.trick, g.contract!.game))
          expect(judge(s, g, { kind: 'play', card: c }).why, `${s.id}: ${cardCode(c)}`).toBeTruthy();
      expect(() => framesAfter(s, g), s.id).not.toThrow();
    }
  });
});
