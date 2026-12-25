/** Annotated games and puzzles can tell of tables that play Kontra, Ramsch and Schieberamsch. */
import { describe, expect, it } from 'vitest';
import { gameAtQuestion, type Scenario, yourWord } from '../src/content/scenario.ts';
import { parseActions, replay, startOf, type Walkthrough } from '../src/content/walkthrough.ts';
import { apply, type HouseRules, parseCards, toAct } from '../src/engine/index.ts';

const PUB: HouseRules = { kontra: 'bidders', ramsch: 'push' };
/** Dealer 2: you lead, Left sits in the middle, Right deals. */
const DEAL = {
  dealer: 2,
  hands: [
    'CJ C9 C7 S10 S8 H9 H7 DK D9 D7',
    'SJ HJ CA CK C8 SA SK HA HQ DA',
    'DJ C10 CQ SQ S9 S7 H10 HK H8 D10',
  ],
  skat: 'DQ D8',
} satisfies Pick<Walkthrough, 'dealer' | 'hands' | 'skat'>;

const scenario = (kind: Scenario['kind'], rules: HouseRules | undefined, before: string): Scenario => ({
  ...DEAL,
  ...(rules ? { rules } : {}),
  before,
  kind,
  id: 'test',
  level: 'ramsch',
  title: 'Test',
  titleDe: 'Probe',
  situation: '',
  question: '',
  options: [],
  think: [],
  takeaway: '',
});

describe('the words of house rules in annotated games', () => {
  it('are read into actions', () => {
    expect(parseActions('kontra left; re; kontra you; kontra right')).toEqual([
      { type: 'kontra', seat: 1 },
      { type: 're' },
      { type: 'kontra', seat: 0 },
      { type: 'kontra', seat: 2 },
    ]);
    const [a, b] = parseCards('CA HK');
    expect(parseActions('pickup; push CA HK; shove')).toEqual([
      { type: 'pickup' },
      { type: 'push', cards: [a, b] },
      { type: 'shove' },
    ]);
  });

  it('are refused if they do not say who, or how many cards', () => {
    expect(() => parseActions('kontra')).toThrow(/you, left or right/);
    expect(() => parseActions('kontra dealer')).toThrow(/you, left or right/);
    expect(() => parseActions('push CA')).toThrow(/Two cards/);
    expect(() => parseActions('push CA HK DA')).toThrow(/Two cards/);
  });

  it('play by the rules of the table, and by the official ones if nothing is said', () => {
    expect(startOf(DEAL).rules).toEqual({ kontra: 'off', ramsch: 'off' });
    expect(startOf({ ...DEAL, rules: PUB }).rules).toEqual(PUB);
    const states = replay({
      ...DEAL,
      rules: PUB,
      id: 'test',
      level: 'ramsch',
      title: '',
      titleDe: '',
      intro: '',
      takeaways: [],
      steps: [
        { text: '', do: 'pass; pass; pass' },
        { text: '', do: 'pickup; push S10 DK; pickup; push CA HA; shove' },
        { text: '', do: 'C7 CK CQ' },
      ],
    });
    expect(states.map((g) => g.phase)).toEqual(['bidding', 'push', 'play', 'play']);
    expect(states[2]!.ramsch).toMatchObject({ shoved: [2], turn: null });
    expect(states[2]!.skat).toEqual(parseCards('CA HA'));
    expect(states[3]!.tricks[0]).toMatchObject({ winner: 1, points: 7 });
  });
});

describe('questions about a word', () => {
  const auction = 'bid 18; hold; bid 20; pass; pass; pickup; declare S HQ C8';

  it('may be asked out of turn: a defender doubles whenever the ten cards are still in hand', () => {
    const early = gameAtQuestion(scenario('kontra', PUB, auction));
    expect(yourWord(early)).toBe('kontra');
    expect(toAct(early)).toBe(0);
    // Once you have led, it is too late.
    expect(() => gameAtQuestion(scenario('kontra', PUB, `${auction}; H7`))).toThrow(/not your turn/);
    expect(() => gameAtQuestion(scenario('kontra', undefined, auction))).toThrow(/not your turn/);
  });

  it('ask the declarer for Re only after a Kontra', () => {
    const mine = 'bid 18; hold; pass; bid 20; hold; pass; pickup; declare C DK D9';
    const g = gameAtQuestion(scenario('kontra', PUB, `${mine}; kontra right`));
    expect(g.declarer).toBe(0);
    expect(yourWord(g)).toBe('re');
    expect(yourWord(apply(g, { type: 're' }))).toBeNull();
    expect(() => gameAtQuestion(scenario('kontra', PUB, mine))).toThrow(/not your turn/);
  });

  it('do not get in the way of the other kinds', () => {
    expect(() => gameAtQuestion(scenario('play', PUB, `${auction}; H7`))).toThrow(/not your turn/);
    expect(gameAtQuestion(scenario('push', PUB, 'pass; pass; pass; pickup')).hands[0]).toHaveLength(12);
  });
});
