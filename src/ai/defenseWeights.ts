/**
 * How a defender's cards bear on the declarer's chances, in log-odds. Fitted on 14,987 simulated games by
 * lab/fit_defense.py; defense.ts adds the numbers up.
 */
export const DEFENSE = {
  suit: {
    /** By the number of trumps: 0 to 4, and 5 or more. A single one can be good news: the partner has the others. */
    trumps: [1.21, 1.66, 2.14, 2.14, 0.77, -0.47],
    /** Per top trump (jacks, ace, ten) more or less than usual, with three and with four trumps, not with five. */
    topsThree: -0.25,
    topsFour: -0.43,
    /** Per side ace above or below one: with at most one trump, two or three, four. */
    acesFew: -0.51,
    acesMid: -0.33,
    acesFour: -0.43,
    voids: -0.46,
    tens: -0.13,
    /** What the partner has said, and what the game is played for: nothing, 18, up to 24, up to 46, 48 and more. */
    partner: [0, -0.42, -0.28, -0.4, -0.43],
    bid: [0, 0, -0.37, -0.04, 0.75],
  },
  grand: {
    /**
     * By the number of jacks: 0 to 4. Against three he still wins two in three, because whoever plays a Grand with a
     * single jack has the suits for it. Four are a guess: nobody in the simulation ever played a Grand without a jack.
     */
    jacks: [3.52, 3.73, 2.13, 1.97, -1],
    aces: -0.44,
    acesWithTwo: -0.49,
    /** A jack that is sure to win (clubs, or spades and hearts together) and two aces waiting for it. */
    trickAndAces: -0.33,
    jackOfClubs: -0.39,
    voids: -0.39,
    tens: -0.25,
    partner: [0, -0.47, -0.64, -0.54, -2.14],
    bid: [0, 0, -0.9, -1.26, -1.21],
  },
  /** Closed Null, by the number of sevens and eights: 0 to 4 or more. Without any of them nobody gets under him. */
  null: [0.98, -0.03, -0.02, -0.29, -0.29],
} as const;
