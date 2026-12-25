"""Reads and writes lab/weights.txt, the tables described in eval.h."""
import numpy as np

SHAPES = {
    "s_cnt": (12,), "s_jack": (6, 16), "s_own": (128,), "s_side": (6, 128), "s_lose": (6, 10),
    "s_fore": (6,), "s_pts": (6,),
    "g_jack": (2, 16), "g_side": (4, 128), "g_sidef": (128,), "g_lose": (4, 12), "g_pts": (4,), "g_noace": (1,),
    "n_suit": (256,), "n_misc": (4,), "o_suit": (256,), "o_misc": (4,),
}


def zeros():
    return {k: np.zeros(v) for k, v in SHAPES.items()}


def save(w, path):
    with open(path, "w") as f:
        for k in SHAPES:
            a = np.asarray(w[k], dtype=float).ravel()
            assert a.size == int(np.prod(SHAPES[k])), k
            f.write(f"{k} {a.size}\n" + " ".join(f"{x:.3f}" for x in a) + "\n")


def load(path):
    w = zeros()
    tok = open(path).read().split()
    i = 0
    while i < len(tok):
        k, n = tok[i], int(tok[i + 1])
        w[k] = np.array([float(x) for x in tok[i + 2 : i + 2 + n]]).reshape(SHAPES[k])
        i += 2 + n
    return w


def losers():
    out = np.zeros(128, int)
    for m in range(128):
        w = 0
        r = 6
        while r >= 0 and m >> r & 1:
            w += 1
            r -= 1
        out[m] = bin(m).count("1") - w
    return out
