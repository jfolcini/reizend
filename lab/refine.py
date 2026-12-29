"""Second fitting step: from open cards to real play.

    python3 lab/refine.py --start lab/out/w0.txt --out lab/weights.txt suit=… grand=… null=… open=…

The open-card runs are cheap, so they fix the shape of the evaluator (fit.py). Games between players who do not see each
other's cards are expensive; they correct it. In suit games and Grand the correction is deliberately small: a new scale
and a handful of terms (trumps, jacks, aces, points in the skat, the lead; in Grand also empty suits and hands without
any ace). An earlier version adjusted every table entry and looked better in cross-validation, but the played hands all
had the best discard, and for other discards it was off by 15 points (see "Checks" in docs/lab.md).

Inputs: .bin files of gen --play 1, .csv files of exp hands / exp grands, sim_*.csv, or x_void.csv / x_ten.csv (both
discards of each deal, joined with h_void.csv / h_ten.csv from --dry 1).
"""

import argparse
import csv
import json
from pathlib import Path
from typing import Any, override

import numpy as np
from scipy.optimize import minimize

from cards import POP8, Bools, Floats, Ints, Records
from fit import (
    DEAL,
    NULL_X,
    OTHERS,
    SAFE,
    NullModel,
    features,
    job,
    logloss,
    predict,
    report,
    sigmoid,
)
from weightsio import Weights, load, save

# What tables.py says about the quality of the models.
QUALITY = Path(__file__).resolve().parent / "out" / "evaluator.json"

FOLDS = 5


# ---- reading played games -----------------------------------------------------------------------------------------


def good_rows(path: str | Path) -> list[list[float]]:
    """Rows of exp hands / exp grands, without damaged lines and repeated deals."""
    seen: set[tuple[int, int, float]] = set()
    out = []
    with Path(path).open(errors="replace") as f:
        for r in csv.reader(f):
            try:
                v = [float(x) for x in r[1:]]
                dealt, dealt_skat, ten, skat = (int(v[i]) for i in range(1, 5))
            except (ValueError, IndexError):
                continue
            whole = len(v) == 10 and dealt.bit_count() == 10 and ten.bit_count() == 10
            if not whole or (ten | skat) != (dealt | dealt_skat):
                continue
            deal = (dealt, dealt_skat, v[6])
            if deal not in seen:
                seen.add(deal)
                out.append(v)
    return out


def from_hands(path: Path) -> Records:
    """Games of exp hands / exp grands."""
    rows = np.array(good_rows(path))
    d = np.zeros(len(rows), DEAL)
    d["ten"], d["skat"], d["game"], d["leader"], d["win"], d["extra"] = (rows[:, i] for i in (3, 4, 5, 6, 7, 8))
    return d


def from_auction(path: Path) -> Records:
    """Games of sim deals; the open-card result is not known there (extra = 0)."""
    with path.open() as f:
        rows = np.array([[float(x) for x in r[1:]] for r in csv.reader(f) if r and r[2] != "-1" and r[8] == "0"])
    d = np.zeros(len(rows), DEAL)
    d["game"], d["win"], d["ten"], d["skat"], d["leader"] = (rows[:, i] for i in (2, 6, 11, 12, 13))
    return d


def from_discards(path: Path) -> Records:
    """Both discards of every played deal of exp void / exp ten."""
    with path.with_name(path.name.replace("x_", "h_")).open() as f:
        choices = {int(r[2]): r for r in csv.reader(f) if r[1] == "play"}
    out = []
    with path.open() as f:
        for r in csv.reader(f):
            if r[1] != "play" or int(r[2]) not in choices:
                continue
            c = choices[int(r[2])]
            twelve = int(c[5])
            for pick, won in ((6, 7), (7, 8)):
                skat = int(c[pick])
                out.append((twelve & ~skat, skat, int(c[3]), int(c[4]), int(r[won]), 0))
    return np.array(out, DEAL)


GAMES = {"suit": (0, 1, 2, 3), "grand": (4,), "null": (5,), "open": (6,)}


def read_played(paths: list[str], kind: str) -> Records:
    parts = []
    for path in map(Path, paths):
        if path.suffix == ".bin":
            parts.append(np.fromfile(path, dtype=DEAL))
        elif path.name.startswith("sim_"):
            parts.append(from_auction(path))
        elif path.name in {"x_void.csv", "x_ten.csv"}:
            parts.append(from_discards(path))
        else:
            parts.append(from_hands(path))
    d = np.concatenate(parts)
    return d[np.isin(d["game"], GAMES[kind])]


# ---- suit games and Grand: a new scale and a few terms ------------------------------------------------------------

# Every term comes with the change it makes in the tables, see apply_terms.
SUIT_TERMS = ["trumps", "trumps squared", "jacks", "side aces", "points in the skat", "lead"]
GRAND_TERMS = ["jacks", "jack of clubs", "aces", "points in the skat", "lead", "empty suits", "no ace"]


def terms(kind: str, d: Records, w0: Weights) -> Floats:
    """Columns: 1, old log-odds, then the correction terms."""
    f = features(d)
    n = len(d)
    cols: list[Ints | Floats | Bools] = [np.ones(n), predict(w0, d)]
    if kind == "suit":
        own = f.ten[np.arange(n), f.game] & 127
        t = POP8[own] + POP8[f.jacks] - 6
        aces = (np.take_along_axis(f.side, OTHERS[f.game], 1) >> 6 & 1).sum(1)
        cols += [t, t * t / 4, POP8[f.jacks] - 2, aces - 1, f.pts, f.fore]
    else:
        aces = (f.side >> 6 & 1).sum(1)
        cols += [POP8[f.jacks] - 2, f.jacks >> 3 & 1, aces - 2, f.pts, f.fore, (f.side == 0).sum(1), aces == 0]
    return np.column_stack(cols).astype(float)


def apply_terms(kind: str, b: Floats, w0: Weights) -> Weights:
    """The corrected tables."""
    ace = np.arange(128) >> 6 & 1
    pop = POP8[:16]
    if kind == "suit":
        w = {k: b[1] * w0[k] for k in ("s_cnt", "s_jack", "s_own", "s_side", "s_lose", "s_fore", "s_pts")}
        t = np.arange(12) - 6
        w["s_cnt"] = w["s_cnt"] + b[0] + b[2] * t + b[3] * t * t / 4 - b[5]
        w["s_jack"] = w["s_jack"] + b[4] * (pop - 2)
        w["s_side"] = w["s_side"] + b[5] * ace
        w["s_pts"] = w["s_pts"] + b[6]
        w["s_fore"] = w["s_fore"] + b[7]
        return w
    w = {k: b[1] * w0[k] for k in ("g_jack", "g_side", "g_sidef", "g_lose", "g_pts")}
    club = np.arange(16) >> 3 & 1
    w["g_jack"] = w["g_jack"] + b[0] + b[2] * (pop - 2) + b[3] * club - 2 * b[4] + b[6] * np.array([[0], [1]])
    w["g_side"] = w["g_side"] + b[4] * ace
    w["g_side"][:, 0] += b[7]
    w["g_pts"] = w["g_pts"] + b[5]
    w["g_noace"] = b[1] * w0["g_noace"] + b[8]
    return w


def solve(X: Floats, y: Floats) -> Floats:
    """Logistic regression that has to be talked out of "the old log-odds are right"."""
    prior = np.zeros(X.shape[1])
    prior[1] = 1
    penalty = np.ones(X.shape[1])
    penalty[:2] = 1e-3

    def loss(b: Floats) -> tuple[float, Floats]:
        z = X @ b
        value = (np.logaddexp(0, z) - y * z).sum() + 0.5 * (penalty * (b - prior) ** 2).sum()
        return float(value), X.T @ (sigmoid(z) - y) + penalty * (b - prior)

    return minimize(loss, prior, jac=True, method="L-BFGS-B").x


def folds(n: int) -> Ints:
    """Which fifth of the games is held back when, the same in every run."""
    return np.random.default_rng(3).integers(0, FOLDS, n)


def refine_trumps(kind: str, d: Records, w0: Weights) -> tuple[Weights, dict[str, Any]]:
    y = d["win"].astype(float)
    X = terms(kind, d, w0)
    print(f"{kind}: {len(y)} played games, declarer wins {y.mean():.3f}")
    print(f"   open-card evaluator on played results: logloss {logloss(X[:, 1], y):.4f}")
    fold = folds(len(y))
    z = np.zeros(len(y))
    for k in range(FOLDS):
        z[fold == k] = X[fold == k] @ solve(X[fold != k], y[fold != k])
    quality = {"model": kind, **report(f"{kind} cross-validated", z, y)}
    b = solve(X, y)
    names = SUIT_TERMS if kind == "suit" else GRAND_TERMS
    print(
        f"   intercept {b[0]:+.2f}, scale {b[1]:.2f}, "
        + ", ".join(f"{n} {x:+.2f}" for n, x in zip(names, b[2:], strict=True))
    )
    new = apply_terms(kind, b, w0)
    off = np.abs(predict({**w0, **new}, d) - X @ b).max()
    if off > 1e-6:
        raise ArithmeticError(f"The corrected tables and the regression differ by {off}.")
    return new, quality


# ---- Null: the same model with the open-card risks as a starting point --------------------------------------------


class NullRefine(NullModel):
    """The parameters of the patterns are corrections of known log-risks, so the ridge pulls towards the old table."""

    def __init__(self, d: Records, risks: Floats) -> None:
        super().__init__(d)
        self.base = np.where(SAFE, 0, np.log(np.maximum(risks, 1e-3)))

    @override
    def risks(self, p: Floats) -> Floats:
        return np.where(SAFE, 0, np.exp(np.minimum(NULL_X @ p[: self.K] + self.base, 3.4)))


def refine_null(kind: str, d: Records, w0: Weights) -> tuple[Weights, dict[str, Any]]:
    y = d["win"].astype(float)
    prefix = kind[0]
    old, misc = w0[f"{prefix}_suit"], w0[f"{prefix}_misc"]
    print(f"{kind}: {len(y)} played games, declarer wins {y.mean():.3f}, open cards {d['extra'].mean():.3f}")
    print(f"   old evaluator on played results: logloss {logloss(predict(w0, d), y):.4f}")
    start = np.zeros(NullModel.K + 3)
    start[-3:] = np.log([max(misc[0], 1e-4), misc[1], max(misc[2], 1e-4)])
    fold = folds(len(y))
    tried = []
    for ridge in (1.5, 4, 12, 40):
        z = np.zeros(len(y))
        for k in range(FOLDS):
            train = fold != k
            p = NullRefine(d[train], old).fit(y[train], ridge=ridge, start=start)
            z[~train] = NullRefine(d[~train], old).logit(p)
        tried.append((logloss(z, y), ridge, z))
        print(f"   ridge {ridge}: cross-validated logloss {logloss(z, y):.4f}")
    _, ridge, z = min(tried, key=lambda t: t[0])
    quality = {"model": kind, **report(f"{kind} cross-validated", z, y)}
    m = NullRefine(d, old)
    return m.tables(m.fit(y, ridge=ridge, start=start), prefix), quality


def main() -> None:
    parser = argparse.ArgumentParser(description="Corrects the hand evaluator with played games.")
    parser.add_argument("jobs", nargs="+", type=job, metavar="kind=file,…")
    parser.add_argument("--start", required=True)
    parser.add_argument("--out", required=True)
    args = parser.parse_args()
    w0 = load(args.start)
    w = dict(w0)
    quality = []
    for kind, paths in args.jobs:
        refine = refine_trumps if kind in {"suit", "grand"} else refine_null
        tables, how_good = refine(kind, read_played(paths, kind), w0)
        w |= tables
        quality.append(how_good)
    save(w, args.out)
    QUALITY.write_text(json.dumps(quality))


if __name__ == "__main__":
    main()
