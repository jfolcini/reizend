"""Second fitting step: from open cards to real play.

    python3 lab/refine.py --start out/w0.txt --out weights.txt suit=... grand=... null=... open=...

The open-card runs are cheap, so they fix the shape of the evaluator (fit.py). Games between players who do not see
each other's cards are expensive; they correct it. In suit games and Grand the correction is deliberately small: a
new scale and a handful of terms (trumps, jacks, aces, points in the skat, the lead; in Grand also empty suits and hands without any ace). An earlier version adjusted every table
entry and looked better in cross-validation, but the played hands all had the best discard, and for other discards
it was off by 15 points (see "Checks" in docs/lab.md).

Inputs: .bin files of gen --play 1, .csv files of exp hands / exp grands, sim_*.csv, or x_void.csv / x_ten.csv (both
discards of each deal, joined with h_void.csv / h_ten.csv from --dry 1).
"""
import csv
import json
import sys
from pathlib import Path
import numpy as np
from scipy.optimize import minimize
from fit import DT, NullModel, POP8, SAFE, features, logloss, predict, report
from weightsio import load, save


REPORT = []  # calibration per model, written to lab/out/evaluator.json


def good_rows(path):
    """Rows of exp hands / exp grands, without damaged lines and repeated deals."""
    seen, out = set(), []
    for r in csv.reader(open(path, errors="replace")):
        try:
            v = [float(x) for x in r[1:]]
            dealt, sk0, ten, sk = (int(v[i]) for i in range(1, 5))
        except (ValueError, IndexError):
            continue
        ok = len(v) == 10 and bin(dealt).count("1") == 10 and bin(ten).count("1") == 10 and (ten | sk) == (dealt | sk0)
        if not ok or (dealt, sk0, v[6]) in seen:
            continue
        seen.add((dealt, sk0, v[6]))
        out.append(v)
    return out


def from_auction(path):
    """Games of sim deals; the open-card result is not known there (extra = 0)."""
    rr = np.array([[float(x) for x in r[1:]] for r in csv.reader(open(path)) if r and r[2] != "-1" and r[8] == "0"])
    d = np.zeros(len(rr), DT)
    d["game"], d["win"], d["ten"], d["skat"], d["leader"] = (rr[:, i] for i in (2, 6, 11, 12, 13))
    return d


def discard_pairs(path):
    """Both discards of every played deal of exp void / exp ten."""
    p = Path(path)
    dry = {int(r[2]): r for r in csv.reader(open(p.with_name(p.name.replace("x_", "h_")))) if r[1] == "play"}
    out = []
    for r in csv.reader(open(p)):
        if r[1] != "play" or int(r[2]) not in dry:
            continue
        q = dry[int(r[2])]
        twelve = int(q[5])
        for pick, won in ((6, 7), (7, 8)):
            out.append((twelve & ~int(q[pick]), int(q[pick]), int(q[3]), int(q[4]), int(r[won]), 0))
    return np.array(out, DT)


def read_played(paths, kind):
    parts = []
    for p in paths.split(","):
        if p.endswith(".bin"):
            parts.append(np.fromfile(p, dtype=DT))
            continue
        if "sim_" in p:
            parts.append(from_auction(p))
            continue
        if "x_void" in p or "x_ten" in p:
            parts.append(discard_pairs(p))
            continue
        rr = np.array(good_rows(p))
        d = np.zeros(len(rr), DT)
        d["ten"], d["skat"], d["game"], d["leader"], d["win"], d["extra"] = (rr[:, i] for i in (3, 4, 5, 6, 7, 8))
        parts.append(d)
    d = np.concatenate(parts)
    codes = {"suit": (0, 1, 2, 3), "grand": (4,), "null": (5,), "open": (6,)}[kind]
    return d[np.isin(d["game"], codes)]


SUIT_TERMS = ["trumps", "trumps squared", "jacks", "side aces", "points in the skat", "lead"]
GRAND_TERMS = ["jacks", "jack of clubs", "aces", "points in the skat", "lead", "empty suits", "no ace"]


def terms(kind, d, w0):
    """Columns: 1, old log-odds, then the correction terms."""
    ten, jacks, pts, fore, side, g, n = features(d)
    cols = [np.ones(n), predict(w0, d)]
    if kind == "suit":
        own = ten[np.arange(n), g] & 127
        t = POP8[own] + POP8[jacks] - 6
        others = np.array([[1, 2, 3], [0, 2, 3], [0, 1, 3], [0, 1, 2]])[g]
        aces = (np.take_along_axis(side, others, 1) >> 6 & 1).sum(1)
        cols += [t, t * t / 4, POP8[jacks] - 2, aces - 1, pts, fore]
    else:
        aces = (side >> 6 & 1).sum(1)
        cols += [POP8[jacks] - 2, jacks >> 3 & 1, aces - 2, pts, fore, (side == 0).sum(1), aces == 0]
    return np.column_stack(cols).astype(float)


def apply_terms(kind, b, w0):
    """The corrected tables."""
    ace = np.array([m >> 6 & 1 for m in range(128)])
    pop = np.array([bin(j).count("1") for j in range(16)])
    if kind == "suit":
        keys = ["s_cnt", "s_jack", "s_own", "s_side", "s_lose", "s_fore", "s_pts"]
        w = {k: b[1] * w0[k] for k in keys}
        t = np.arange(12) - 6
        w["s_cnt"] = w["s_cnt"] + b[0] + b[2] * t + b[3] * t * t / 4 - b[5]
        w["s_jack"] = w["s_jack"] + b[4] * (pop - 2)
        w["s_side"] = w["s_side"] + b[5] * ace
        w["s_pts"] = w["s_pts"] + b[6]
        w["s_fore"] = w["s_fore"] + b[7]
        return w
    keys = ["g_jack", "g_side", "g_sidef", "g_lose", "g_pts"]
    w = {k: b[1] * w0[k] for k in keys}
    club = np.array([j >> 3 & 1 for j in range(16)])
    w["g_jack"] = w["g_jack"] + b[0] + b[2] * (pop - 2) + b[3] * club - 2 * b[4] + b[6] * np.array([[0], [1]])
    w["g_side"] = w["g_side"] + b[4] * ace
    w["g_side"][:, 0] += b[7]
    w["g_pts"] = w["g_pts"] + b[5]
    w["g_noace"] = np.array([b[8]])
    return w


def linear(kind, d, w0):
    y = d["win"].astype(float)
    X = terms(kind, d, w0)
    prior = np.zeros(X.shape[1])
    prior[1] = 1
    penalty = np.ones(X.shape[1])
    penalty[:2] = 1e-3

    def solve(X, y):
        def f(b):
            z = X @ b
            p = 1 / (1 + np.exp(-z))
            return ((np.logaddexp(0, z) - y * z).sum() + 0.5 * (penalty * (b - prior) ** 2).sum(),
                    X.T @ (p - y) + penalty * (b - prior))

        return minimize(f, prior, jac=True, method="L-BFGS-B").x

    print(f"{kind}: {len(y)} played games, declarer wins {y.mean():.3f}")
    print(f"   open-card evaluator on played results: logloss {logloss(X[:, 1], y):.4f}")
    fold = np.random.default_rng(3).integers(0, 5, len(y))
    z = np.zeros(len(y))
    for k in range(5):
        z[fold == k] = X[fold == k] @ solve(X[fold != k], y[fold != k])
    REPORT.append({"model": kind, **report(kind + " cross-validated", z, y)})
    b = solve(X, y)
    names = SUIT_TERMS if kind == "suit" else GRAND_TERMS
    print(f"   intercept {b[0]:+.2f}, scale {b[1]:.2f}, " + ", ".join(f"{n} {x:+.2f}" for n, x in zip(names, b[2:])))
    new = {**w0, **apply_terms(kind, b, w0)}
    assert np.abs(predict(new, d) - X @ b).max() < 1e-6
    return apply_terms(kind, b, w0)


class NullRefine(NullModel):
    """The same risk model with the open-card risks as a starting point."""

    def __init__(self, d, risks, misc):
        super().__init__(d)
        self.base = np.where(SAFE, 0, np.log(np.maximum(risks, 1e-3)))
        self.misc = misc

    def risks(self, p):
        from fit import NULL_X

        return np.where(SAFE, 0, np.exp(np.minimum(NULL_X @ p[: self.K] + self.base, 3.4)))


def null(kind, d, w0, ridges=(1.5, 4, 12, 40)):
    y = d["win"].astype(float)
    pre = kind[0]
    z0 = predict(w0, d)
    misc = w0[pre + "_misc"]
    print(f"{kind}: {len(y)} played games, declarer wins {y.mean():.3f}, open cards {d['extra'].mean():.3f}")
    print(f"   old evaluator on played results: logloss {logloss(z0, y):.4f}")
    k = NullModel.K
    start = np.zeros(k + 3)
    start[k] = np.log(max(misc[0], 1e-4))
    start[k + 1] = np.log(misc[1])
    start[k + 2] = np.log(max(misc[2], 1e-4))
    fold = np.random.default_rng(3).integers(0, 5, len(y))
    best = None
    for r in ridges:
        z = np.zeros(len(y))
        for f in range(5):
            tr = fold != f
            m = NullRefine(d[tr], w0[pre + "_suit"], misc)
            p = m.fit(y[tr], ridge=r, start=start)
            z[~tr] = NullRefine(d[~tr], w0[pre + "_suit"], misc).logit(p)
        ll = logloss(z, y)
        print(f"   ridge {r}: cross-validated logloss {ll:.4f}")
        if best is None or ll < best[0]:
            best = (ll, r, z)
    REPORT.append({"model": kind, **report(kind + " cross-validated", best[2], y)})
    m = NullRefine(d, w0[pre + "_suit"], misc)
    p = m.fit(y, ridge=best[1], start=start)
    return m.tables(p, pre)


def main():
    a = sys.argv[1:]
    w0 = load(a[a.index("--start") + 1])
    out = a[a.index("--out") + 1]
    w = dict(w0)
    for x in a:
        if "=" not in x:
            continue
        kind, paths = x.split("=")
        d = read_played(paths, kind)
        w.update((linear if kind in ("suit", "grand") else null)(kind, d, w0))
    save(w, out)
    with open(Path(__file__).resolve().parent / "out" / "evaluator.json", "w") as f:
        json.dump(REPORT, f)


if __name__ == "__main__":
    main()
