"""Hand-made starting weights (roughly the club hand count). Only used to pick plausible hands for the first
round of simulations; everything is refitted afterwards."""
import sys
import numpy as np
from weightsio import losers, save, zeros

A, T, K, Q = 64, 32, 16, 8
L = losers()


def side(m):
    n = bin(m).count("1")
    if n == 0:
        return 0.5
    v = 0.0
    if m & A and m & T:
        v = 2.0 + (0.4 if m & K else 0)
    elif m & A:
        v = 1.1 + (0.2 if m & K else 0)
    elif m & T:
        v = 0.3 if m & K else -0.3
        if n == 1:
            v = -0.6
    elif m & K and n >= 2:
        v = 0.1
    return v - 0.45 * L[m]


def sure(j):
    debt = tricks = 0
    for s in (3, 2, 1, 0):
        if not j >> s & 1:
            debt += 1
        elif debt:
            debt -= 1
        else:
            tricks += 1
    return tricks


w = zeros()
w["s_cnt"][:] = [1.15 * (n - 7.6) for n in range(12)]
for b in range(6):
    w["s_jack"][b] = [0.8 * sure(j) + 0.15 * bin(j).count("1") for j in range(16)]
    w["s_side"][b] = [side(m) for m in range(128)]
    w["s_fore"][b] = 0.4
    w["s_pts"][b] = 0.5
w["s_own"][:] = [(0.7 if m & A else 0) + (0.6 if m & T else 0) + (0.2 if m & K else 0) for m in range(128)]
for f in range(2):
    w["g_jack"][f] = [-6.5 + 1.3 * bin(j).count("1") + (1.0 if j & 8 else 0) + 1.2 * f for j in range(16)]
for b in range(4):
    w["g_side"][b] = [1.2 * side(m) for m in range(128)]
    w["g_pts"][b] = 0.5


def null_suit(m, opened):
    mine = [r for r in range(8) if m >> r & 1]
    theirs = [r for r in range(8) if not m >> r & 1]
    risk = 0
    for i, r in enumerate(mine):
        if i < len(theirs) and r > theirs[i]:
            risk += (r - theirs[i]) * (0.55 if opened else 0.45)
    return -risk


w["n_suit"][:] = [null_suit(m, False) for m in range(256)]
w["o_suit"][:] = [null_suit(m, True) for m in range(256)]
w["n_misc"][0] = 3.0
w["o_misc"][0] = 3.0
save(w, sys.argv[1] if len(sys.argv) > 1 else "out/bootstrap.txt")
