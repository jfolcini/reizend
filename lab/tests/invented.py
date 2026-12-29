"""Random hands, and games that follow known weights."""

import numpy as np

from cards import Floats, Masks, Records
from fit import DEAL, predict, sigmoid
from weightsio import Weights


def deal(rng: np.random.Generator, n: int, cards: int) -> Masks:
    """n random sets of so many cards."""
    order = rng.random((n, 32)).argsort(1)[:, :cards]
    return (np.uint32(1) << order.astype(np.uint32)).sum(1, dtype=np.uint32)


def games(rng: np.random.Generator, n: int, kinds: tuple[int, ...]) -> Records:
    """Random hands with a random skat, not played yet."""
    d = np.zeros(n, DEAL)
    twelve = rng.random((n, 32)).argsort(1)[:, :12].astype(np.uint32)
    bits = np.uint32(1) << twelve
    d["ten"], d["skat"] = bits[:, :10].sum(1, dtype=np.uint32), bits[:, 10:].sum(1, dtype=np.uint32)
    d["game"], d["leader"] = rng.choice(kinds, n), rng.integers(0, 3, n)
    return d


def played(rng: np.random.Generator, d: Records, truth: Weights) -> Floats:
    """Plays the games as if the weights were the truth, and says how likely every win was."""
    p = sigmoid(predict(truth, d))
    d["win"] = rng.random(len(d)) < p
    return p
