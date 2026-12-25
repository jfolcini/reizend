"""Fits src/ai/defenseWeights.ts: what the ten cards of one defender say about the declarer's chances.

lab/bin/sim kontra --n 16000 --skats 60 --seed 71 --out lab/out/kontra.csv
python3 lab/fit_defense.py

A logistic regression on a handful of counts. docs/ai.md says what the players do with it; data/lab/kontra.json shows
the same games as plain tables.
"""

import sys
from pathlib import Path
from typing import NamedTuple

import numpy as np
from cards import SURE, Floats
from numpy.typing import NDArray
from output import OUT, ROOT
from scipy.optimize import minimize

TARGET = ROOT.parent / "src" / "ai" / "defenseWeights.ts"
GRAND, NULL = 4, 5
# Every number that can be said, as far as anybody goes here.
NUMBERS = (
    18,
    20,
    22,
    23,
    24,
    27,
    30,
    33,
    35,
    36,
    40,
    44,
    45,
    46,
    48,
    50,
    54,
    55,
    59,
    60,
    63,
    66,
    70,
    72,
    77,
    80,
    81,
    84,
)
NUMBERS += (
    88,
    90,
    96,
    99,
    100,
    108,
    110,
    117,
    120,
    121,
    126,
    130,
    132,
    135,
    140,
    143,
    144,
    150,
    153,
    154,
    156,
    160,
    162,
)
# The steps that numbers fall into: 18, up to 24, up to 46, and from 48, where somebody has a Grand in mind.
STEPS = ((18, 20), (20, 27), (27, 48), (48, 999))
JACK, ACE, TEN = 7, 6, 5
# How strongly a weight is pulled to zero. LEVEL is for the levels by trumps or jacks, which rest on plenty of games.
LEVEL, EXTRA = 0.3, 1.0


class Defenders(NamedTuple):
    """One row for each defender of each game."""

    game: NDArray[np.int64]
    won: Floats  # by the declarer
    hand: NDArray[np.int64]
    bid: NDArray[np.int64]  # what the game was played for
    partner: NDArray[np.int64]  # the highest number the other defender has said or held, 0 if none


def after(number: int) -> int:
    return next((n for n in NUMBERS if n > number), 999)


def spoken(limits: list[int]) -> list[int]:
    """The highest number each seat has said or held, from how far everybody was ready to go: the auction of sim.c."""
    fore, middle, rear = limits
    said = [0, 0, 0]
    who, bid = 0, 0
    if middle and fore >= middle:
        bid = said[0] = said[1] = middle
    elif middle:
        who, bid = 1, after(fore)
        said[0], said[1] = fore, bid
    if rear >= after(bid):
        said[who] = max(said[who], min(limits[who], rear))
        said[2] = rear if limits[who] >= rear else after(max(limits[who], bid))
    return said


def read(path: Path) -> Defenders:
    """Games with the skat that were played to the end. Fields: see sim.c."""
    rows = []
    for line in path.read_text().splitlines():
        f = line.split(",")
        if len(f) != 19 or f[2] == "-1" or f[8] == "1" or int(f[3]) > NULL:
            continue  # thrown in, overbid, or an open Null
        declarer, said = int(f[2]), spoken([int(x) for x in f[9:12]])
        for i, partner in ((15, declarer + 2), (17, declarer + 1)):
            rows.append((int(f[3]), int(f[7]), int(f[i]), int(f[5]), said[partner % 3]))
    game, won, hand, bid, partner = np.array(rows, dtype=np.int64).T
    return Defenders(game, won.astype(float), hand, bid, partner)


def held(d: Defenders, rank: int, suit: int) -> Floats:
    return ((d.hand >> (8 * suit + rank)) & 1).astype(float)


def side(d: Defenders, rank: int) -> Floats:
    """Cards of this rank that are not trumps."""
    return np.sum([np.where(d.game != s, held(d, rank, s), 0) for s in range(4)], axis=0)


def own(d: Defenders, rank: int) -> Floats:
    """The card of this rank in the suit that is trump."""
    return np.sum([np.where(d.game == s, held(d, rank, s), 0) for s in range(4)], axis=0)


def empty_suits(d: Defenders) -> Floats:
    return np.sum([(d.game != s) & ((d.hand >> (8 * s)) & 127 == 0) for s in range(4)], axis=0).astype(float)


def jacks(d: Defenders) -> Floats:
    return np.sum([held(d, JACK, s) for s in range(4)], axis=0)


def heard(d: Defenders) -> dict[str, tuple[Floats, float]]:
    """What the auction adds. A game played for 18, with a partner who has said nothing, is the starting point."""
    partner = {f"partner{low}": ((d.partner >= low) & (d.partner < end)).astype(float) for low, end in STEPS}
    bid = {f"bid{low}": ((d.bid >= low) & (d.bid < end)).astype(float) for low, end in STEPS[1:]}
    return {name: (column, EXTRA) for name, column in (partner | bid).items()}


def fit(won: Floats, columns: dict[str, tuple[Floats, float]]) -> dict[str, float]:
    """Logistic regression. Every column comes with its pull to zero."""
    X = np.column_stack([c for c, _ in columns.values()])
    pull = np.array([p for _, p in columns.values()])

    def loss(w: Floats) -> tuple[float, Floats]:
        z = X @ w
        slope = X.T @ (1 / (1 + np.exp(-z)) - won) + pull * w
        return float(np.sum(np.logaddexp(0, z) - won * z) + 0.5 * np.sum(pull * w * w)), slope

    w = minimize(loss, np.zeros(X.shape[1]), jac=True).x
    return {name: round(float(x), 2) for name, x in zip(columns, w, strict=True)}


def suit_games(d: Defenders) -> dict[str, float]:
    trumps = jacks(d) + np.sum([own(d, r) for r in range(JACK)], axis=0)
    tops = jacks(d) + own(d, ACE) + own(d, TEN)
    aces = side(d, ACE)
    few, three, four = trumps <= 1, trumps == 3, trumps == 4
    return fit(
        d.won,
        {
            **{f"trumps{n}": ((np.minimum(trumps, 5) == n).astype(float), LEVEL) for n in range(6)},
            "topsThree": (np.where(three, tops - 1.5, 0), EXTRA),
            "topsFour": (np.where(four, tops - 2, 0), EXTRA),
            "acesFew": (np.where(few, aces - 1, 0), EXTRA),
            "acesMid": (np.where((trumps == 2) | three, aces - 1, 0), EXTRA),
            "acesFour": (np.where(four, aces - 1, 0), EXTRA),
            "voids": (empty_suits(d), EXTRA),
            "tens": (side(d, TEN), EXTRA),
            **heard(d),
        },
    )


def grands(d: Defenders) -> dict[str, float]:
    n, aces = jacks(d), side(d, ACE)
    pattern = np.sum([held(d, JACK, s) * (1 << s) for s in range(4)], axis=0).astype(int)
    trick_and_aces = (n >= 2) & (aces >= 2) & (SURE[pattern] >= 1)
    return fit(
        d.won,
        {
            **{f"jacks{k}": ((n == k).astype(float), LEVEL) for k in range(4)},
            "aces": (np.where(n <= 1, aces - 1, 0), EXTRA),
            "acesWithTwo": (np.where(n >= 2, aces - 1, 0), EXTRA),
            "trickAndAces": (trick_and_aces.astype(float), EXTRA),
            "jackOfClubs": (held(d, JACK, 3), EXTRA),
            "voids": (empty_suits(d), EXTRA),
            "tens": (side(d, TEN), EXTRA),
            **heard(d),
        },
    )


def nulls(d: Defenders) -> list[float]:
    """By the number of sevens and eights. Four more wins and losses each keep small groups from saying too much."""
    low = np.minimum(4, np.sum([held(d, r, s) for r in (0, 1) for s in range(4)], axis=0))
    groups = [d.won[low == n] for n in range(5)]
    return [round(float(np.log((g.sum() + 4) / ((1 - g).sum() + 4))), 2) for g in groups]


def pick(d: Defenders, rows: NDArray[np.bool_]) -> Defenders:
    return Defenders(d.game[rows], d.won[rows], d.hand[rows], d.bid[rows], d.partner[rows])


def auction(w: dict[str, float]) -> str:
    partner = ", ".join(str(w[f"partner{low}"]) for low, _ in STEPS)
    bid = ", ".join(str(w[f"bid{low}"]) for low, _ in STEPS[1:])
    return f"partner: [0, {partner}],\n    bid: [0, 0, {bid}],"


def write(n: int, s: dict[str, float], g: dict[str, float], null: list[float]) -> str:
    return f"""/**
 * How a defender's cards bear on the declarer's chances, in log-odds. Fitted on {n:,} simulated games by
 * lab/fit_defense.py; defense.ts adds the numbers up.
 */
export const DEFENSE = {{
  suit: {{
    /** By the number of trumps: 0 to 4, and 5 or more. A single one can be good news: the partner has the others. */
    trumps: [{", ".join(str(s[f"trumps{k}"]) for k in range(6))}],
    /** Per top trump (jacks, ace, ten) more or less than usual, with three and with four trumps, not with five. */
    topsThree: {s["topsThree"]},
    topsFour: {s["topsFour"]},
    /** Per side ace above or below one: with at most one trump, two or three, four. */
    acesFew: {s["acesFew"]},
    acesMid: {s["acesMid"]},
    acesFour: {s["acesFour"]},
    voids: {s["voids"]},
    tens: {s["tens"]},
    /** What the partner has said, and what the game is played for: nothing, 18, up to 24, up to 46, 48 and more. */
    {auction(s)}
  }},
  grand: {{
    /**
     * By the number of jacks: 0 to 4. Against three he still wins two in three, because whoever plays a Grand with a
     * single jack has the suits for it. Four are a guess: nobody in the simulation ever played a Grand without a jack.
     */
    jacks: [{", ".join(str(g[f"jacks{k}"]) for k in range(4))}, -1],
    aces: {g["aces"]},
    acesWithTwo: {g["acesWithTwo"]},
    /** A jack that is sure to win (clubs, or spades and hearts together) and two aces waiting for it. */
    trickAndAces: {g["trickAndAces"]},
    jackOfClubs: {g["jackOfClubs"]},
    voids: {g["voids"]},
    tens: {g["tens"]},
    {auction(g)}
  }},
  /** Closed Null, by the number of sevens and eights: 0 to 4 or more. Without any of them nobody gets under him. */
  null: [{", ".join(str(x) for x in null)}],
}} as const;
"""


if __name__ == "__main__":
    games = read(Path(sys.argv[1]) if len(sys.argv) > 1 else OUT / "kontra.csv")
    text = write(
        len(games.game) // 2,
        suit_games(pick(games, games.game < GRAND)),
        grands(pick(games, games.game == GRAND)),
        nulls(pick(games, games.game == NULL)),
    )
    TARGET.write_text(text)
    print("written", TARGET)
