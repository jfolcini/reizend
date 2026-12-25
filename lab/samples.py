"""The stratified samples of `exp hands` and `exp grands`: hands of every strength, and how often they win."""

import math
from collections.abc import Callable

import numpy as np

from cards import POP8, Bools, Floats, Ints, Masks, Records, jacks, suit_bytes
from fit import DEAL, predict, sigmoid
from output import OUT, Row, r3
from refine import good_rows
from weightsio import Weights


def comb(n: int, k: int) -> int:
    return math.comb(n, k) if 0 <= k <= n else 0


class Played:
    """A small sample that was played out and a large one that only has the evaluator's opinion. An average is the
    evaluator's mean over the large sample plus the mean error of the evaluator on the played one, so it is unbiased
    whatever the evaluator thinks, just less noisy. Names that end in _l belong to the large sample."""

    def __init__(
        self,
        name: str,
        w: Weights,
        strata: Floats,
        stratum: Callable[[Masks, Ints], Ints],
    ) -> None:
        """strata: the probability of each kind of hand; stratum: which kind a hand is of."""
        rows = np.array(good_rows(OUT / f"a_{name}.csv"))
        self.dealt: Masks = rows[:, 1].astype(np.uint32)
        self.d = np.zeros(len(rows), DEAL)
        for field, column in (("ten", 3), ("skat", 4), ("game", 5), ("leader", 6), ("win", 7)):
            self.d[field] = rows[:, column]
        large = np.fromfile(OUT / f"l_{name}.bin", dtype=np.dtype([("dealt", "<u4"), ("s", DEAL)]))
        self.dealt_l: Masks = large["dealt"]
        self.d_l: Records = large["s"]
        self.won: Floats = self.d["win"].astype(float)
        self.guess = sigmoid(predict(w, self.d))
        self.guess_l = sigmoid(predict(w, self.d_l))
        # weight of a hand = probability of its stratum / number of hands drawn from it
        self.w = self._weights(stratum(self.dealt, self.d["leader"]), strata)
        self.w_l = self._weights(stratum(self.dealt_l, self.d_l["leader"]), strata)

    @staticmethod
    def _weights(s: Ints, strata: Floats) -> Floats:
        n = np.bincount(s, minlength=len(strata))
        return np.where(n[s] > 0, strata[s] / np.maximum(n[s], 1), 0)

    def mean(self, chosen: Bools, chosen_l: Bools) -> Row | None:
        """Weighted win rate over a subgroup with its standard error and the number of played deals."""
        w, w_l = self.w[chosen], self.w_l[chosen_l]
        n = int(chosen.sum())
        if n < 2 or w.sum() == 0 or w_l.sum() == 0:
            return None
        error = self.won[chosen] - self.guess[chosen]
        guess_l = self.guess_l[chosen_l]
        level = (w_l * guess_l).sum() / w_l.sum()
        correction = (w * error).sum() / w.sum()
        se = math.sqrt((w**2 * (error - correction) ** 2).sum()) / w.sum()
        se_l = math.sqrt((w_l**2 * (guess_l - level) ** 2).sum()) / w_l.sum()
        p = min(max(level + correction, 0.0), 1.0)
        # a sample without a single loss still leaves room for about one in n
        return {"win": r3(p), "se": r3(max(math.hypot(se, se_l), 1 / (n + 2))), "n": n}

    def rate(self, chosen: Bools, chosen_l: Bools) -> Row:
        """The same for a group that cannot be empty."""
        m = self.mean(chosen, chosen_l)
        if m is None:
            raise ValueError("There are no hands in this group.")
        return m

    def share(self, chosen_l: Bools) -> float:
        return float(self.w_l[chosen_l].sum())


# ---- suit games: clubs are trumps ---------------------------------------------------------------------------------


def clubs_features(dealt: Masks) -> tuple[Ints, Ints, Ints]:
    """Number of trumps, number of side aces, jacks held."""
    b = suit_bytes(dealt)
    j = jacks(dealt)
    return POP8[b[:, 3] & 127] + POP8[j], ((b[:, :3] >> 6) & 1).sum(1), j


def suit_strata() -> Floats:
    prob = np.zeros(24 * 3)
    for t in range(4, 10):
        for a in range(4):
            p = comb(11, t) * comb(3, a) * comb(18, 10 - t - a) / comb(32, 10)
            for s in range(3):
                prob[((t - 4) * 4 + a) * 3 + s] = p / 3
    return prob


def suit_stratum(dealt: Masks, leader: Ints) -> Ints:
    t, a, _ = clubs_features(dealt)
    return ((t - 4) * 4 + a) * 3 + leader


def suit_sample(w: Weights) -> Played:
    return Played("hands", w, suit_strata(), suit_stratum)


# ---- Grand --------------------------------------------------------------------------------------------------------


def grand_features(dealt: Masks) -> tuple[Ints, Ints]:
    """Number of jacks, number of aces."""
    return POP8[jacks(dealt)], ((suit_bytes(dealt) >> 6) & 1).sum(1)


def grand_strata() -> Floats:
    prob = np.zeros(20 * 2)
    for j in range(1, 5):
        for a in range(5):
            if j + a < 3:
                continue
            p = comb(4, j) * comb(4, a) * comb(24, 10 - j - a) / comb(32, 10)
            prob[((j - 1) * 5 + a) * 2 + 1] = p / 3
            prob[((j - 1) * 5 + a) * 2] = p * 2 / 3
    return prob


def grand_stratum(dealt: Masks, leader: Ints) -> Ints:
    j, a = grand_features(dealt)
    return ((j - 1) * 5 + a) * 2 + (leader == 0)


def grand_sample(w: Weights) -> Played:
    return Played("grands", w, grand_strata(), grand_stratum)
