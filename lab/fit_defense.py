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
from cards import Floats
from numpy.typing import NDArray
from output import OUT, ROOT
from scipy.optimize import minimize

TARGET = ROOT.parent / "src" / "ai" / "defenseWeights.ts"
GRAND, NULL = 4, 5
JACK, ACE, TEN = 7, 6, 5
# How strongly a weight is pulled to zero. LEVEL is for the levels by trumps or jacks, which rest on plenty of games.
LEVEL, EXTRA = 0.3, 1.0


class Defenders(NamedTuple):
    """One row for each defender of each game."""

    game: NDArray[np.int64]
    won: Floats  # by the declarer
    hand: NDArray[np.int64]
    spoke: Floats  # did not refuse 18 with the first word


def read(path: Path) -> Defenders:
    """Games with the skat that were played to the end. Fields: see sim.c."""
    rows = []
    for line in path.read_text().splitlines():
        f = line.split(",")
        if len(f) != 19 or f[2] == "-1" or f[8] == "1" or int(f[3]) > NULL:
            continue  # thrown in, overbid, or an open Null
        rows += [(int(f[3]), int(f[7]), int(f[i]), int(f[i + 1] == "0")) for i in (15, 17)]
    game, won, hand, spoke = np.array(rows, dtype=np.int64).T
    return Defenders(game, won.astype(float), hand, spoke.astype(float))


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
            "spoke": (d.spoke, EXTRA),
        },
    )


def grands(d: Defenders) -> dict[str, float]:
    n, aces = jacks(d), side(d, ACE)
    return fit(
        d.won,
        {
            **{f"jacks{k}": ((n == k).astype(float), LEVEL) for k in range(4)},
            "aces": (np.where(n <= 1, aces - 1, 0), EXTRA),
            "acesWithTwo": (np.where(n >= 2, aces - 1, 0), EXTRA),
            "jackOfClubs": (held(d, JACK, 3), EXTRA),
            "voids": (empty_suits(d), EXTRA),
            "tens": (side(d, TEN), EXTRA),
            "spoke": (d.spoke, EXTRA),
        },
    )


def nulls(d: Defenders) -> list[float]:
    """By the number of sevens and eights. Four more wins and losses each keep small groups from saying too much."""
    low = np.minimum(4, np.sum([held(d, r, s) for r in (0, 1) for s in range(4)], axis=0))
    groups = [d.won[low == n] for n in range(5)]
    return [round(float(np.log((g.sum() + 4) / ((1 - g).sum() + 4))), 2) for g in groups]


def pick(d: Defenders, rows: NDArray[np.bool_]) -> Defenders:
    return Defenders(d.game[rows], d.won[rows], d.hand[rows], d.spoke[rows])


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
    spoke: {s["spoke"]},
  }},
  grand: {{
    /**
     * By the number of jacks: 0 to 4. Against three he still wins two in three, because whoever plays a Grand with a
     * single jack has the suits for it. Four are a guess: nobody in the simulation ever played a Grand without a jack.
     */
    jacks: [{", ".join(str(g[f"jacks{k}"]) for k in range(4))}, -1],
    aces: {g["aces"]},
    acesWithTwo: {g["acesWithTwo"]},
    jackOfClubs: {g["jackOfClubs"]},
    voids: {g["voids"]},
    tens: {g["tens"]},
    spoke: {g["spoke"]},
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
