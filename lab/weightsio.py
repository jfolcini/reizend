"""Reads and writes lab/weights.txt, the tables described in eval.h."""

import math
from pathlib import Path

import numpy as np

from cards import Floats

# The tables by name.
type Weights = dict[str, Floats]

SHAPES: dict[str, tuple[int, ...]] = {
    # suit games
    "s_cnt": (12,),
    "s_jack": (6, 16),
    "s_own": (128,),
    "s_side": (6, 128),
    "s_lose": (6, 10),
    "s_fore": (6,),
    "s_pts": (6,),
    # Grand
    "g_jack": (2, 16),
    "g_side": (4, 128),
    "g_sidef": (128,),
    "g_lose": (4, 12),
    "g_pts": (4,),
    "g_noace": (1,),
    # Null, and Null with open cards
    "n_suit": (256,),
    "n_misc": (4,),
    "o_suit": (256,),
    "o_misc": (4,),
}


def zeros() -> Weights:
    return {name: np.zeros(shape) for name, shape in SHAPES.items()}


def save(w: Weights, path: str | Path) -> None:
    lines = []
    for name, shape in SHAPES.items():
        a = np.asarray(w[name], dtype=float).ravel()
        if a.size != math.prod(shape):
            raise ValueError(f"{name} has {a.size} numbers instead of {math.prod(shape)}")
        lines += [f"{name} {a.size}", " ".join(f"{x:.3f}" for x in a)]
    Path(path).write_text("\n".join(lines) + "\n")


def load(path: str | Path) -> Weights:
    w = zeros()
    words = Path(path).read_text().split()
    i = 0
    while i < len(words):
        name, n = words[i], int(words[i + 1])
        w[name] = np.array([float(x) for x in words[i + 2 : i + 2 + n]]).reshape(SHAPES[name])
        i += 2 + n
    return w
