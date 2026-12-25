/** What a finished game is worth and how that is said. Mutation tests have asked for this: the borders, and every word. */
import { describe, expect, it } from 'vitest';
import {
  type Contract,
  contract,
  type Game,
  GRAND,
  gameValue,
  NULL,
  parseCards,
  settle,
} from '../src/engine/index.ts';

const HEARTS: Game = 1;
const CLUBS: Game = 3;
/** With two: the jacks of clubs and spades, but not the one of hearts. */
const WITH_TWO = parseCards('CJ SJ HA H10 HK HQ CA C10 SA D7 D8 S7');
/** Without two: the first jack is the one of hearts. */
const WITHOUT_TWO = parseCards('HJ DJ HA H10 HK HQ CA C10 SA D7 D8 S7');

interface Finish {
  game?: Game;
  said?: Partial<Contract>;
  /** Card points of the declarer, skat included. */
  points?: number;
  tricks?: number;
  bid?: number;
}
const finish = ({ game = HEARTS, said = {}, points = 70, tricks = 6, bid = 18 }: Finish) =>
  settle(WITH_TWO, contract(game, said), bid, {
    declarerPoints: points,
    declarerTricks: tricks,
    defenderTricks: 10 - tricks,
  });

describe('the borders of a result', () => {
  it('61 points win, and 60 do not', () => {
    expect(finish({ points: 61 })).toMatchObject({ won: true, score: 30 });
    expect(finish({ points: 60 })).toMatchObject({ won: false, score: -60 });
  });

  it('a side is Schneider with 30 points and out of it with 31', () => {
    expect(finish({ points: 89 })).toMatchObject({ schneider: false, score: 30 });
    expect(finish({ points: 90 })).toMatchObject({ schneider: true, score: 40 });
    expect(finish({ points: 31 })).toMatchObject({ schneider: false, score: -60 });
    expect(finish({ points: 30 })).toMatchObject({ schneider: true, score: -80 });
  });

  it('a side is Schwarz without a single trick, and out of it with one', () => {
    expect(finish({ points: 118, tricks: 9 })).toMatchObject({ schwarz: false, score: 40 });
    expect(finish({ points: 120, tricks: 10 })).toMatchObject({ schwarz: true, score: 50 });
    expect(finish({ points: 4, tricks: 1 })).toMatchObject({ schwarz: false, score: -80 });
    expect(finish({ points: 4, tricks: 0 })).toMatchObject({ schwarz: true, score: -100 });
  });

  it('a game may be worth exactly what was bid, and not a point less', () => {
    expect(finish({ bid: 30 })).toMatchObject({ overbid: false, won: true, score: 30 });
    // The next step of hearts that covers 33 is 40, and a lost game costs twice its value.
    expect(finish({ bid: 33 })).toMatchObject({ overbid: true, won: false, score: -80 });
    expect(finish({ bid: 40 })).toMatchObject({ overbid: true, won: false, score: -80 });
  });

  it('a promise is kept with 90 points, or with every trick', () => {
    const schneider = { hand: true, schneiderAnnounced: true };
    expect(finish({ said: schneider, points: 90 })).toMatchObject({ won: true, score: 60 });
    expect(finish({ said: schneider, points: 89 })).toMatchObject({ won: false, score: -120 });
    const schwarz = { ...schneider, schwarzAnnounced: true };
    expect(finish({ said: schwarz, points: 120, tricks: 10 })).toMatchObject({ won: true, score: 80 });
    expect(finish({ said: schwarz, points: 118, tricks: 9 })).toMatchObject({ won: false, score: -160 });
  });

  it('a Null knows neither Schneider nor Schwarz, and cannot be overbid', () => {
    for (const tricks of [0, 1])
      expect(finish({ game: NULL, points: 0, tricks, bid: 23 })).toMatchObject({
        won: tricks === 0,
        overbid: false,
        schneider: false,
        schwarz: false,
        score: tricks === 0 ? 23 : -46,
      });
  });
});

describe('the reason of a result', () => {
  const schneider = { hand: true, schneiderAnnounced: true };
  it.each<[string, Finish]>([
    ['The declarer took 61 points.', { points: 61 }],
    ['The declarer took 90 points: the defenders are Schneider.', { points: 90 }],
    ['The declarer took every trick: Schwarz.', { points: 120, tricks: 10 }],
    ['The declarer took 59 points and needed 61.', { points: 59 }],
    ['Sixty each. A tie loses for the declarer, who needs 61.', { points: 60 }],
    ['Schneider was announced but the defenders got more than 30 points.', { said: schneider, points: 89 }],
    [
      'Schwarz was announced but the defenders took a trick.',
      { said: { ...schneider, schwarzAnnounced: true }, points: 118, tricks: 9 },
    ],
    ['Overbid: the game was worth less than the 33 that was bid.', { bid: 33 }],
    ['The declarer took no trick.', { game: NULL, points: 0, tricks: 0 }],
    ['The declarer had to take a trick.', { game: NULL, points: 3, tricks: 1 }],
  ])('%s', (reason, how) => {
    expect(finish(how).reason).toBe(reason);
  });
});

describe('the chant', () => {
  const everything = { hand: true, schneiderAnnounced: true, schwarzAnnounced: true, ouvert: true };

  it('counts every step from the jacks to the open cards, in both languages', () => {
    const v = gameValue(WITH_TWO, contract(GRAND, everything));
    expect(v.spoken).toBe(
      'Mit 2, Spiel 3, Hand 4, Schneider 5, angesagt 6, Schwarz 7, angesagt 8, ouvert 9, mal Grand 24: 216',
    );
    expect(v.steps.map((s) => s.label)).toEqual([
      'with 2',
      'game',
      'hand',
      'Schneider',
      'Schneider announced',
      'Schwarz',
      'Schwarz announced',
      'open',
    ]);
  });

  it('starts with "ohne" if the jack of clubs is missing, and ends with the name of the suit', () => {
    const v = gameValue(WITHOUT_TWO, contract(CLUBS), { schneider: true });
    expect(v.spoken).toBe('Ohne 2, Spiel 3, Schneider 4, mal Kreuz 12: 48');
    expect(v.steps[0]).toEqual({ label: 'without 2', de: 'ohne 2', total: 2 });
  });

  it.each<[string, number, Partial<Contract>]>([
    ['Null', 23, {}],
    ['Null Hand', 35, { hand: true }],
    ['Null ouvert', 46, { ouvert: true }],
    ['Null ouvert Hand', 59, { hand: true, ouvert: true }],
  ])('of a %s is its name and nothing to count', (name, value, said) => {
    const v = gameValue(WITH_TWO, contract(NULL, said));
    expect(v).toMatchObject({ value, base: value, multiplier: 1, spoken: `${name}: ${value}` });
    expect(v.steps).toEqual([{ label: name, de: name, total: value }]);
  });
});
