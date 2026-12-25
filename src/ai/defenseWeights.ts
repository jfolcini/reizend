/**
 * How a defender's cards bear on the declarer's chances, in log-odds. Fitted on 15,446 simulated games with both defenders' hands
 * (`lab/bin/sim kontra`, see docs/lab.md); defense.ts adds the numbers up.
 */
export const DEFENSE = {
  suit: {
    /** By the number of trumps: 0 to 4, and 5 or more. Two or three are normal, one can be good news: then the partner has them. */
    trumps: [0.96, 1.45, 1.98, 1.96, 0.64, -0.53],
    /** Per top trump (jacks, ace, ten) above or below the usual, with three trumps and with four. With five it no longer matters. */
    topsThree: -0.14,
    topsFour: -0.34,
    /** Per side ace above or below one: with at most one trump, two or three, four. */
    acesFew: -0.45,
    acesMid: -0.29,
    acesFour: -0.39,
    voids: -0.55,
    tens: -0.12,
    spoke: -0.22,
  },
  grand: {
    /**
     * By the number of jacks: 0 to 4. Against three he still wins two in three, because whoever plays a Grand with a single jack has
     * the suits for it. Four are a guess: nobody in the simulation ever played a Grand without a jack.
     */
    jacks: [2.45, 2.98, 1.43, 1.11, -1],
    aces: -0.22,
    acesWithTwo: -0.64,
    jackOfClubs: -0.35,
    voids: -0.51,
    tens: -0.2,
    spoke: -0.49,
  },
  /** Null, not open, by the number of sevens and eights: 0 to 4 or more. Without any of them nobody can get under him. */
  null: [0.98, -0.03, -0.02, -0.29, -0.29],
} as const;
