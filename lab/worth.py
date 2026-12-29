"""data/lab/worth.json: what is a card worth? The items of the club hand count, each with the weight that the simulation
gives it.

Logistic regression of the played result on the count's own items (dealt ten cards, before the skat), scaled so that one
trump is worth one point, next to the points the rule gives."""

import math

import numpy as np
import scipy.sparse as sp

from cards import POP8, SURE, Bools, Floats, Ints, Masks, jacks, suit_bytes
from fit import fit, sigmoid
from output import CAVEAT, OUT, PLAYED, Row, about, pct, r3, write
from refine import good_rows
from samples import suit_strata, suit_stratum

# The items of the count, what the rule gives for each, and what a shorter count gives that follows from the fit.
RULE = {
    "each trump": 1,
    "trump ace, on top": 1,
    "trump ten, on top": 1,
    "each sure jack trick, on top": 1,
    "each side ace": 1,
    "ten next to the ace, on top": 1,
    "king next to ace and ten, on top": 0.5,
    "ten with king, no ace": 1,
    "ten without ace and king": 0.5,
    "king, queen and a small one": 0.5,
    "each empty side suit": 0,
    "forehand": 0.5,
}
SHORT = {
    "each trump": 1,
    "trump ace, on top": 0.5,
    "trump ten, on top": 0.5,
    "each sure jack trick, on top": 0.5,
    "each side ace": 1,
    "ten next to the ace, on top": 0.5,
    "ten with king, no ace": 0.5,
}


def items(ten: Masks, fore: Bools) -> Floats:
    """How often each item of RULE is there, one column per item. Clubs are trumps."""
    b = suit_bytes(ten)
    j = jacks(ten)
    own, side = b[:, 3] & 127, b[:, :3] & 127
    a, t, k, q = ((side >> r & 1) for r in (6, 5, 4, 3))
    low = (side & 7) > 0
    found: dict[str, Ints | Bools] = {
        "each trump": POP8[own] + POP8[j],
        "trump ace, on top": own >> 6 & 1,
        "trump ten, on top": own >> 5 & 1,
        "each sure jack trick, on top": SURE[j],
        "each side ace": a.sum(1),
        "ten next to the ace, on top": (a & t).sum(1),
        "king next to ace and ten, on top": (a & t & k).sum(1),
        "ten with king, no ace": ((1 - a) & t & k).sum(1),
        "ten without ace and king": ((1 - a) & t & (1 - k)).sum(1),
        "king, queen and a small one": ((1 - a) & (1 - t) & k & q & low).sum(1),
        "each empty side suit": (POP8[side] == 0).sum(1),
        "forehand": fore,
    }
    return np.column_stack([found[name] for name in RULE]).astype(float)


def ranking(score: Floats, won: Floats, w: Floats) -> float:
    """Weighted area under the curve: how often does a winning hand count more than a losing one?"""
    hit = below = 0.0
    for v in np.unique(score):
        k = score == v
        wins, losses = (w[k] * won[k]).sum(), (w[k] * (1 - won[k])).sum()
        hit += wins * (below + losses / 2)
        below += losses
    return float(hit / ((w * won).sum() * (w * (1 - won)).sum()))


def win_rate(k: Bools, won: Floats, w: Floats) -> Row:
    p = (w[k] * won[k]).sum() / w[k].sum()
    se = math.sqrt((w[k] ** 2 * (won[k] - p) ** 2).sum()) / w[k].sum()
    return {"win": r3(p), "se": r3(se), "n": int(k.sum())}


def short_count(X: Floats, won: Floats, w: Floats) -> Row:
    """How well the shorter count does, on the same deals."""
    short = X @ np.array([SHORT.get(name, 0) for name in RULE])
    club = X @ np.array(list(RULE.values()))
    return {
        "rule": "1 per trump, 1 per side ace, 1/2 each for the trump ace, the trump ten, a sure jack trick and a ten "
        "next to its ace or king",
        "exactly7": win_rate(short == 7, won, w),
        "exactly7half": win_rate(short == 7.5, won, w),
        "from7": win_rate(short >= 7, won, w),
        "ranking": {"clubCount": r3(ranking(club, won, w)), "shortCount": r3(ranking(short, won, w))},
        "note": "Measured on the same deals it was fitted on. ranking: how often a winning hand counts more than a "
        "losing one (0.5 = guessing).",
    }


def regression(X: Floats, won: Floats, w: Floats) -> tuple[Floats, Floats]:
    """Coefficients (a constant first) and their covariance, which does not trust the weights to be right."""
    A = np.column_stack([np.ones(len(won)), X])
    b = fit(sp.csr_matrix(A), won, 1e-3, weight=w)
    p = sigmoid(A @ b)
    H = (A * (w * p * (1 - p))[:, None]).T @ A
    G = A * (w * (p - won))[:, None]
    return b, np.linalg.solve(H, np.linalg.solve(H, G.T @ G).T)


def in_trumps(b: Floats, V: Floats) -> list[Row]:
    """Every item on a scale on which one more trump is one point, with its standard error (delta method)."""
    unit = b[1]
    out = []
    for i, (name, rule) in enumerate(RULE.items(), start=1):
        g = np.zeros(len(b))
        g[i] += 1 / unit
        g[1] -= b[i] / unit**2
        se = None if i == 1 else round(math.sqrt(g @ V @ g), 2)
        out.append({"item": name, "rule": rule, "fitted": round(float(b[i] / unit), 2), "se": se})
    return out


def reading(o: Row) -> list[str]:
    v = {r["item"]: r["fitted"] for r in o["items"]}
    c = o["shortCount"]
    return [
        (
            f"A side ace is worth {v['each side ace']:.1f} of a trump. The trump ace, the trump ten and each sure jack "
            "trick add about half a point, not a whole one."
        ),
        (
            f"A ten counts when its ace or king is with it (about {v['ten next to the ace, on top']:.1f} each); alone "
            f"it is worth {v['ten without ace and king']:.1f}."
        ),
        (
            f"On this scale a hand has even chances at {o['evenChancesAt']} points and wins two times out of three at "
            f"{o['twoThirdsAt']}. That makes a shorter count: one per trump, one per side ace, a half for the trump "
            "ace, the trump ten, each sure jack trick and each ten next to its ace or king. Exactly seven points win "
            f"{pct(c['exactly7']['win'])} (± {100 * c['exactly7']['se']:.0f}), seven and a half "
            f"{pct(c['exactly7half']['win'])}. It ranks hands about as well as the club count "
            f"({c['ranking']['shortCount']:.2f} against {c['ranking']['clubCount']:.2f}). This is our own fit, not a "
            "club rule."
        ),
    ]


def measure() -> Row:
    rows = np.array(good_rows(OUT / "a_hands.csv"))
    dealt: Masks = rows[:, 1].astype(np.uint32)
    leader = rows[:, 6].astype(int)
    won = rows[:, 7]
    X = items(dealt, leader == 0)
    stratum, strata = suit_stratum(dealt, leader), suit_strata()
    w = strata[stratum] / np.bincount(stratum, minlength=len(strata))[stratum]
    short = short_count(X, won, w)
    # The range where anything is at stake; population weights, flattened so that rare strong hands still count.
    k = (X[:, 0] >= 4) & (X[:, 0] <= 7)
    w = np.sqrt(w)[k]
    b, V = regression(X[k], won[k], w / w.mean())
    unit = float(b[1])
    even = float(-b[0]) / unit
    return {
        "about": about(
            "Logistic regression on played suit games: the items of the club hand count on the ten dealt cards, "
            "rescaled so that one more trump is one point. rule: what the count gives, fitted: what the simulation "
            f"says. Hands with four to seven trumps. {PLAYED}",
            int(k.sum()),
            "Average effects over all hands with four to seven trumps, not exact for any single hand. The simulated "
            "declarer probably makes too little of the lead, so the value of forehand is a lower limit (see "
            f"seats.json). {CAVEAT}",
        ),
        "items": in_trumps(b, V),
        "logOddsPerPoint": round(unit, 2),
        "evenChancesAt": round(even, 1),
        "twoThirdsAt": round(even + math.log(2) / unit, 1),
        "shortCount": short,
    }


def make() -> Row:
    o = measure()
    o["reading"] = reading(o)
    write("worth.json", o)
    return o


if __name__ == "__main__":
    result = make()
    for r in result["items"]:
        print(f"{r['item']:36s} rule {r['rule']:<4} fitted {r['fitted']:5.2f} ± {r['se']}")
    print({key: value for key, value in result.items() if key not in {"about", "items"}})
