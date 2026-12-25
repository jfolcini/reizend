"""Hand-made starting weights (roughly the club hand count). Only used to pick plausible hands for the first round of
simulations; everything is refitted afterwards.

python3 lab/bootstrap.py lab/out/bootstrap.txt
"""

import sys

from cards import LOSE, POP8, SURE
from weightsio import Weights, save, zeros

A, T, K = 64, 32, 16


def side(m: int) -> float:
    """What a side suit is worth: high cards that make tricks, minus the losers."""
    n = m.bit_count()
    if n == 0:
        return 0.5
    v = 0.0
    if m & A and m & T:
        v = 2.4 if m & K else 2.0
    elif m & A:
        v = 1.3 if m & K else 1.1
    elif m & T:
        v = 0.3 if m & K else -0.3
        if n == 1:
            v = -0.6
    elif m & K and n >= 2:
        v = 0.1
    return v - 0.45 * float(LOSE[m])


def null_suit(m: int, step: float) -> float:
    """Minus the risk of a suit in a Null: `step` for every rank that a card lies above the hole it has to go under."""
    held = [r for r in range(8) if m >> r & 1]
    holes = [r for r in range(8) if not m >> r & 1]
    # The longer list has cards without a partner; they can never be caught.
    return -sum((r - hole) * step for r, hole in zip(held, holes, strict=False) if r > hole)


def starting_weights() -> Weights:
    w = zeros()
    w["s_cnt"][:] = [1.15 * (n - 7.6) for n in range(12)]
    for bucket in range(6):
        w["s_jack"][bucket] = 0.8 * SURE + 0.15 * POP8[:16]
        w["s_side"][bucket] = [side(m) for m in range(128)]
        w["s_fore"][bucket] = 0.4
        w["s_pts"][bucket] = 0.5
    w["s_own"][:] = [(0.7 if m & A else 0) + (0.6 if m & T else 0) + (0.2 if m & K else 0) for m in range(128)]
    for lead in range(2):
        w["g_jack"][lead] = [-6.5 + 1.3 * j.bit_count() + (1.0 if j & 8 else 0) + 1.2 * lead for j in range(16)]
    for bucket in range(4):
        w["g_side"][bucket] = [1.2 * side(m) for m in range(128)]
        w["g_pts"][bucket] = 0.5
    w["n_suit"][:] = [null_suit(m, 0.45) for m in range(256)]
    w["o_suit"][:] = [null_suit(m, 0.55) for m in range(256)]
    w["n_misc"][0] = 3.0
    w["o_misc"][0] = 3.0
    return w


if __name__ == "__main__":
    save(starting_weights(), sys.argv[1])
