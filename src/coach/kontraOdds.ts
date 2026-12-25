/**
 * Of 100 games, how many the declarer won when one defender held such a hand. From data/lab/kontra.json, the table that levels 5 and 8
 * show as well: about 15,000 deals between simulated players, without hand games and open cards. A test compares the numbers.
 *
 * It is the number of trumps that counts. With four of them, one sure trump trick or two made no difference (59 and 63), and aces outside
 * hardly any at all (80, 78 and 77 with none, one and two): the declarer knew that those cards were missing.
 */
export const DECLARER_WON = {
  /** Suit games against two trumps or three, against four, and against five and more. */
  twoOrThree: 84,
  four: { emptySuit: 52, noEmptySuit: 62 },
  fiveOrMore: 31,
  /** Grands against two jacks, by the number of aces: none, one, two and more. */
  twoJacks: [76, 65, 43],
  /** After a Kontra of the computer players. */
  doubled: { suit: 37, grand: 37, null: 47 },
} as const;
