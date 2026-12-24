"""data/lab/worth.json: what is a card worth? The items of the club hand count, each with the weight the simulation gives it.

Logistic regression of the played result on the count's own items (dealt ten cards, before the skat), scaled so that one
trump is worth one point, next to the points the rule gives."""
import math
import numpy as np
from fit import DT, POP8, fit, suit_bytes
from handcount import SURE, jacks as jack_bits
from refine import good_rows
import tables as T


def features(ten, fore):
    b = suit_bytes(ten)
    j = jack_bits(ten)
    own = b[:, 3] & 127
    side = b[:, :3] & 127
    a, t, k, q = ((side >> r & 1) for r in (6, 5, 4, 3))
    low = (side & 7) > 0
    ln = POP8[side]
    cols = {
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
        "each empty side suit": (ln == 0).sum(1),
        "forehand": np.asarray(fore) * 1,
    }
    return list(cols), np.column_stack(list(cols.values())).astype(float)


RULE = [1, 1, 1, 1, 1, 1, 0.5, 1, 0.5, 0.5, 0, 0.5]


# one per trump and per side ace, a half for trump ace, trump ten, sure jack trick, ten next to its ace or king
SHORT = [1, 0.5, 0.5, 0.5, 1, 0.5, 0, 0.5, 0, 0, 0, 0]


def ranking(score, y, w):
    """Weighted area under the curve: how often does a winning hand count more than a losing one?"""
    hit = below = 0.0
    for v in np.unique(score):
        k = score == v
        won, lost = (w[k] * y[k]).sum(), (w[k] * (1 - y[k])).sum()
        hit += won * (below + lost / 2)
        below += lost
    return hit / ((w * y).sum() * (w * (1 - y)).sum())


def win_rate(sel, y, w):
    p = (w[sel] * y[sel]).sum() / w[sel].sum()
    return {"win": T.r3(p), "se": T.r3(math.sqrt((w[sel] ** 2 * (y[sel] - p) ** 2).sum()) / w[sel].sum()), "n": int(sel.sum())}


def make():
    rr = np.array(good_rows(T.OUT / "a_hands.csv"))
    d = np.zeros(len(rr), DT)
    d["leader"] = rr[:, 6]
    dealt = rr[:, 1].astype(np.uint32)
    y = rr[:, 7]
    names, X = features(dealt, d["leader"] == 0)
    t = X[:, 0]
    keep = (t >= 4) & (t <= 7)  # the range where anything is at stake
    s = T.suit_stratum(dealt, d["leader"])
    prob = T.suit_strata()
    w = prob[s] / np.bincount(s, minlength=len(prob))[s]
    short, club = X @ np.array(SHORT), X @ np.array(RULE)
    check = {
        "rule": "1 per trump, 1 per side ace, 1/2 each for the trump ace, the trump ten, a sure jack trick and a ten next to its ace or king",
        "exactly7": win_rate(short == 7, y, w),
        "exactly7half": win_rate(short == 7.5, y, w),
        "from7": win_rate(short >= 7, y, w),
        "ranking": {"clubCount": T.r3(ranking(club, y, w)), "shortCount": T.r3(ranking(short, y, w))},
        "note": "Measured on the same deals it was fitted on. ranking: how often a winning hand counts more than a losing one (0.5 = guessing).",
    }
    # population weights, flattened a little so that rare strong hands still count
    w = np.sqrt(w)
    X, y, w = X[keep], y[keep], w[keep] / w[keep].mean()
    A = np.column_stack([np.ones(len(y)), X])
    b = fit(__import__("scipy.sparse").sparse.csr_matrix(A), y, 1e-3, weight=w)
    p = 1 / (1 + np.exp(-A @ b))
    H = (A * (w * p * (1 - p))[:, None]).T @ A
    G = (A * (w * (p - y))[:, None])
    V = np.linalg.solve(H, np.linalg.solve(H, G.T @ G).T)
    unit = b[1]
    items = []
    for i, n in enumerate(names):
        r = b[i + 1] / unit
        # delta method for the ratio to one trump
        g = np.zeros(len(b))
        g[i + 1] += 1 / unit
        g[1] -= b[i + 1] / unit**2
        items.append({"item": n, "rule": RULE[i], "fitted": round(float(r), 2),
                      "se": None if i == 0 else round(float(math.sqrt(g @ V @ g)), 2)})
    half = -b[0] / unit
    out = {
        "about": T.about(
            "Logistic regression on played suit games: the items of the club hand count on the ten dealt cards, rescaled so that one "
            "more trump is one point. rule: what the count gives, fitted: what the simulation says. Hands with four to seven "
            "trumps. " + T.PLAYED, len(y),
            "Average effects over all hands with four to seven trumps, not exact for any single hand. The simulated declarer probably makes too little of the lead, "
            "so the value of forehand is a lower limit (see seats.json). " + T.CAVEAT),
        "items": items,
        "logOddsPerPoint": round(float(unit), 2),
        "evenChancesAt": round(float(half), 1),
        "twoThirdsAt": round(float(half + math.log(2) / unit), 1),
    }
    v = {i["item"]: i["fitted"] for i in items}
    out["shortCount"] = check
    out["reading"] = [
        f"A side ace is worth {v['each side ace']:.1f} of a trump. The trump ace, the trump ten and each sure jack trick add about half a point, not a whole one.",
        f"A ten counts when its ace or king is with it (about {v['ten next to the ace, on top']:.1f} each); alone it is worth {v['ten without ace and king']:.1f}.",
        f"On this scale a hand has even chances at {out['evenChancesAt']} points and wins two times out of three at {out['twoThirdsAt']}. That makes a shorter count: one per trump, "
        f"one per side ace, a half for the trump ace, the trump ten, each sure jack trick and each ten next to its ace or king. Exactly seven points win {T.pct(check['exactly7']['win'])} (± {100 * check['exactly7']['se']:.0f}), "
        f"seven and a half {T.pct(check['exactly7half']['win'])}. It ranks hands about as well as the club count ({check['ranking']['shortCount']:.2f} against "
        f"{check['ranking']['clubCount']:.2f}). This is our own fit, not a club rule.",
    ]
    T.write("worth.json", out)
    return out


if __name__ == "__main__":
    o = make()
    for i in o["items"]:
        print(f"{i['item']:36s} rule {i['rule']:<4} fitted {i['fitted']:5.2f} ± {i['se']}")
    print({k: v for k, v in o.items() if k not in ("about", "items")})
