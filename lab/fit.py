"""Fits the hand evaluator (tables in eval.h) by logistic regression.

    python3 lab/fit.py --out lab/weights.txt suit=a.bin,b.bin grand=c.bin null=d.bin open=e.bin

Every table entry is the sum of a shared part and small deviations; a ridge penalty keeps deviations at zero unless the
data insist. Games that are missing on the command line keep the weights of --start.
"""

import argparse
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any, NamedTuple

import numpy as np
import scipy.sparse as sp
from numpy.typing import ArrayLike
from scipy.optimize import minimize

from cards import LOSE, POP8, Bools, Floats, Ints, Masks, Records, jacks, suit_bytes
from weightsio import Weights, load, save, zeros

# One finished game, as gen and exp write it.
DEAL = np.dtype([("ten", "<u4"), ("skat", "<u4"), ("game", "u1"), ("leader", "u1"), ("win", "u1"), ("extra", "u1")])
RANK_PTS = (0, 0, 0, 3, 4, 10, 11, 2)
PATTERN_PTS: Ints = np.array([sum(p for r, p in enumerate(RANK_PTS) if m >> r & 1) for m in range(256)])
# canonical side-suit pattern: which of A 10 K Q, and how many of 7 8 9
CANON: Ints = np.array([(m >> 3) * 4 + (m & 7).bit_count() for m in range(128)])
# In a Null the ten stands between nine and jack, the jack between ten and queen.
NULL_RANK = (0, 1, 2, 5, 6, 3, 7, 4)
TO_NULL: Ints = np.array([sum(1 << n for r, n in enumerate(NULL_RANK) if m >> r & 1) for m in range(256)])
# The suits that are not trumps.
OTHERS: Ints = np.array([[1, 2, 3], [0, 2, 3], [0, 1, 3], [0, 1, 2]])


def promote(held: int, skat: int) -> int:
    """The cards held, moved up by one rank for every higher card that lies in the skat."""
    return sum(1 << (r + (skat >> (r + 1)).bit_count()) for r in range(7) if held >> r & 1)


PROMOTE: Ints = np.array(
    [[0 if h & k or k.bit_count() > 2 else promote(h, k) for k in range(128)] for h in range(128)],
)


def card_points(cards: Masks) -> Ints:
    return PATTERN_PTS[suit_bytes(cards)].sum(1)


def bucket(trumps: Ints) -> Ints:
    return np.clip(trumps, 4, 9) - 4


def jack_bucket(n: Ints) -> Ints:
    return np.maximum(n, 1) - 1


@dataclass
class Block:
    """Columns that belong together: one of `size`, or several, are switched on in every row."""

    start: int
    size: int
    scale: float
    columns: Ints
    values: Floats


class Design:
    """Sparse design matrix made of blocks of indicator columns."""

    def __init__(self, rows: int) -> None:
        self.rows = rows
        self.width = 0
        self.blocks: dict[str, Block] = {}

    def add(self, name: str, idx: Ints, size: int, scale: float = 1.0, value: ArrayLike | None = None) -> None:
        """idx: (n,) or (n, k) column numbers below size; scale < 1 means a stronger ridge."""
        columns = idx[:, None] if idx.ndim == 1 else idx
        v = np.ones(columns.shape) if value is None else np.broadcast_to(np.asarray(value)[:, None], columns.shape)
        self.blocks[name] = Block(self.width, size, scale, columns, v)
        self.width += size

    def matrix(self) -> sp.csr_matrix:
        blocks = self.blocks.values()
        rows = np.concatenate([np.repeat(np.arange(self.rows), b.columns.shape[1]) for b in blocks])
        cols = np.concatenate([(b.columns + b.start).ravel() for b in blocks])
        vals = np.concatenate([(b.values * b.scale).ravel() for b in blocks])
        return sp.csr_matrix((vals, (rows, cols)), shape=(self.rows, self.width))

    def unpack(self, w: Floats) -> Weights:
        return {name: w[b.start : b.start + b.size] * b.scale for name, b in self.blocks.items()}


class Features(NamedTuple):
    """What the evaluator sees of a trump game, one row per game."""

    ten: Ints  # patterns of the four suits
    jacks: Ints
    pts: Floats  # card points in the skat, in tens
    fore: Ints  # 1 = declarer leads
    side: Ints  # patterns of the four suits without jacks, moved up by what is in the skat
    game: Ints


def features(d: Records) -> Features:
    ten = suit_bytes(d["ten"])
    return Features(
        ten=ten,
        jacks=jacks(d["ten"]),
        pts=card_points(d["skat"]) / 10.0,
        fore=(d["leader"] == 0).astype(int),
        side=PROMOTE[ten & 127, suit_bytes(d["skat"]) & 127],
        game=d["game"].astype(int),
    )


class SuitHands(NamedTuple):
    """The same, seen from the trump suit."""

    own: Ints  # pattern of the trump suit without jacks
    trumps: Ints  # how many
    others: Ints  # patterns of the three side suits
    lose: Ints  # losers in them


def suit_hands(f: Features) -> SuitHands:
    own = f.ten[np.arange(len(f.game)), f.game] & 127
    others = np.take_along_axis(f.side, OTHERS[f.game], 1)
    return SuitHands(own, POP8[own] + POP8[f.jacks], others, np.minimum(LOSE[others].sum(1), 9))


def design_suit(d: Records) -> Design:
    f = features(d)
    h = suit_hands(f)
    b = bucket(h.trumps)
    n = len(d)
    X = Design(n)
    X.add("cnt", h.trumps, 12)
    X.add("jack", f.jacks, 16)
    X.add("jack_b", b * 16 + f.jacks, 96, 0.25)
    X.add("own", CANON[h.own], 64, 0.5)
    X.add("side", CANON[h.others], 64)
    X.add("side_b", b[:, None] * 64 + CANON[h.others], 384, 0.25)
    X.add("lose", h.lose, 10, 0.5)
    X.add("lose_b", b * 10 + h.lose, 60, 0.25)
    X.add("fore", b, 6, value=f.fore)
    X.add("pts", np.zeros(n, int), 1, value=f.pts)
    X.add("pts_b", b, 6, 0.25, value=f.pts)
    return X


def tables_suit(p: Weights) -> Weights:
    return {
        "s_cnt": p["cnt"],
        "s_jack": p["jack"][None, :] + p["jack_b"].reshape(6, 16),
        "s_own": p["own"][CANON],
        "s_side": (p["side"][None, :] + p["side_b"].reshape(6, 64))[:, CANON],
        "s_lose": p["lose"][None, :] + p["lose_b"].reshape(6, 10),
        "s_fore": p["fore"],
        "s_pts": p["pts"][0] + p["pts_b"],
    }


def design_grand(d: Records) -> Design:
    f = features(d)
    b = jack_bucket(POP8[f.jacks])
    n = len(d)
    lose = np.minimum(LOSE[f.side].sum(1), 11)
    X = Design(n)
    X.add("jack", f.jacks, 16)
    X.add("jackf", f.fore * 16 + f.jacks, 32, 0.5)
    X.add("side", CANON[f.side], 64)
    X.add("side_b", b[:, None] * 64 + CANON[f.side], 256, 0.25)
    # suits without the lead go to a dummy column
    X.add("sidef", np.where(f.fore[:, None] == 1, CANON[f.side], 64), 65, 0.4)
    X.add("lose", lose, 12, 0.5)
    X.add("lose_b", b * 12 + lose, 48, 0.25)
    X.add("pts", np.zeros(n, int), 1, value=f.pts)
    X.add("pts_b", b, 4, 0.25, value=f.pts)
    return X


def tables_grand(p: Weights) -> Weights:
    # The dummy column is shifted to zero, so that the table is relative to it.
    with_lead, without_lead = p["sidef"][:64], p["sidef"][64]
    return {
        "g_jack": p["jack"][None, :] + p["jackf"].reshape(2, 16) + 4 * without_lead,
        "g_side": (p["side"][None, :] + p["side_b"].reshape(4, 64))[:, CANON],
        "g_sidef": with_lead[CANON] - without_lead,
        "g_lose": p["lose"][None, :] + p["lose_b"].reshape(4, 12),
        "g_pts": p["pts"][0] + p["pts_b"],
    }


# ---- Null ---------------------------------------------------------------------------------------------------------


def null_gaps(m: int) -> list[int]:
    """For the i-th lowest card held: how far it lies above the i-th lowest card missing."""
    held = [r for r in range(8) if m >> r & 1]
    holes = [r for r in range(8) if not m >> r & 1]
    gaps = [max(0, r - hole) for r, hole in zip(held, holes, strict=False)]
    return (gaps + [0] * 4)[:4]


# Suits in which the declarer can always play under.
SAFE: Bools = np.array([not any(null_gaps(m)) for m in range(256)])


def null_columns() -> Floats:
    """What the risk of a suit is made of: the gaps of its four lowest cards, its length, and the pattern itself."""
    X = np.zeros((256, 41 + 9 + 256))
    for m in range(256):
        for i, gap in enumerate(null_gaps(m)):
            X[m, i * 8 + gap] += 1
        X[m, 41 + m.bit_count()] = 1
        X[m, 50 + m] = 0.5
    return X


NULL_X = null_columns()


class NullModel:
    """Null: every suit with a hole carries a risk of its own and the declarer has to survive all of them, so
    P(win) = exp(-(sum of risks)). Safe suits have risk zero.

    The parameters are the log-risks of the patterns (K of them, through NULL_X), then the logs of a base risk, of a
    factor for forehand, and of an extra risk for forehand."""

    K = NULL_X.shape[1]

    def __init__(self, d: Records) -> None:
        self.ten = TO_NULL[suit_bytes(d["ten"])]
        self.fore = (d["leader"] == 0).astype(float)

    def risks(self, p: Floats) -> Floats:
        return np.where(SAFE, 0, np.exp(NULL_X @ p[: self.K]))

    def total(self, p: Floats) -> Floats:
        s = self.risks(p)[self.ten].sum(1)
        return s * np.exp(p[self.K + 1] * self.fore) + np.exp(p[self.K]) + np.exp(p[self.K + 2]) * self.fore

    def logit(self, p: Floats) -> Floats:
        return -np.log(np.expm1(np.maximum(self.total(p), 1e-3)))

    def start(self) -> Floats:
        p = np.zeros(self.K + 3)
        p[41:50] = -1
        p[self.K] = p[self.K + 2] = -4
        return p

    def fit(self, y: Floats, ridge: float = 2.0, start: Floats | None = None) -> Floats:
        k = self.K

        def loss(p: Floats) -> tuple[float, Floats]:
            r = self.risks(p)
            s = r[self.ten].sum(1)
            a, b, c = np.exp(p[k]), p[k + 1], np.exp(p[k + 2])
            eb = np.exp(b * self.fore)
            tot = s * eb + a + c * self.fore
            pw = np.exp(-tot)
            q = np.clip(1 - pw, 1e-9, 1)
            dev = p[:k]
            val = np.where(y == 1, tot, -np.log(q)).sum() + 0.5 * ridge * dev @ dev
            dt = np.where(y == 1, 1.0, -pw / q)
            cnt = np.zeros(256)
            for j in range(4):
                cnt += np.bincount(self.ten[:, j], dt * eb, 256)
            g = np.empty_like(p)
            g[:k] = NULL_X.T @ (cnt * r) + ridge * dev
            g[k] = (dt * a).sum()
            g[k + 1] = (dt * s * eb * self.fore).sum()
            g[k + 2] = (dt * c * self.fore).sum()
            return float(val), g

        p0 = self.start() if start is None else start
        return minimize(loss, p0, jac=True, method="L-BFGS-B", options={"maxiter": 800, "maxcor": 20}).x

    def tables(self, p: Floats, prefix: str) -> Weights:
        k = self.K
        misc = np.array([np.exp(p[k]), np.exp(p[k + 1]), np.exp(p[k + 2]), 0])
        return {f"{prefix}_suit": np.minimum(self.risks(p), 30), f"{prefix}_misc": misc}


# ---- fitting and judging ------------------------------------------------------------------------------------------


def sigmoid(z: Floats) -> Floats:
    return 1 / (1 + np.exp(-z))


def fit(
    X: sp.csr_matrix,
    y: Floats,
    ridge: float = 1.0,
    weight: Floats | None = None,
    start: Floats | None = None,
) -> Floats:
    """Ridge logistic regression with L-BFGS."""
    n, k = X.shape
    sw = np.ones(n) if weight is None else weight
    Xt = X.T.tocsr()

    def loss(w: Floats) -> tuple[float, Floats]:
        z = X @ w
        ll = np.logaddexp(0, z) - y * z
        g = Xt @ (sw * (sigmoid(z) - y))
        return float((sw * ll).sum() + 0.5 * ridge * w @ w), g + ridge * w

    p0 = np.zeros(k) if start is None else start
    return minimize(loss, p0, jac=True, method="L-BFGS-B", options={"maxiter": 600, "maxcor": 20}).x


def logloss(z: Floats, y: Floats) -> float:
    return float(np.mean(np.logaddexp(0, z) - y * z))


def report(name: str, z: Floats, y: Floats) -> dict[str, Any]:
    """Prints and returns calibration (predicted / observed by tenth) and discrimination."""
    p = sigmoid(z)
    base = float(y.mean())
    constant = -(base * np.log(base) + (1 - base) * np.log(1 - base))
    order = np.argsort(p)
    tenths = [[round(float(p[k].mean()), 3), round(float(y[k].mean()), 3)] for k in np.array_split(order, 10)]
    rank = np.empty(len(p))
    rank[order] = np.arange(1, len(p) + 1)
    pos = y == 1
    auc = (rank[pos].sum() - pos.sum() * (pos.sum() + 1) / 2) / (pos.sum() * (~pos).sum())
    print(f"{name}: n={len(y)} base={base:.3f} logloss={logloss(z, y):.4f} (constant {constant:.4f}) auc={auc:.3f}")
    print("   predicted/observed by tenth: " + "  ".join(f"{a:.2f}/{b:.2f}" for a, b in tenths))
    return {
        "n": len(y),
        "wins": round(base, 3),
        "logloss": round(logloss(z, y), 4),
        "constant": round(float(constant), 4),
        "auc": round(float(auc), 3),
        "tenths": tenths,
    }


def predict(w: Weights, d: Records) -> Floats:
    """Log-odds from the finished tables, the same as in eval.h."""
    out = np.zeros(len(d))
    game = d["game"].astype(int)
    for games, model in ((game < 4, predict_suit), (game == 4, predict_grand)):
        if games.any():
            out[games] = model(w, features(d[games]))
    for code, prefix in ((5, "n"), (6, "o")):
        games = game == code
        if games.any():
            out[games] = predict_null(w[f"{prefix}_suit"], w[f"{prefix}_misc"], d[games])
    return out


def predict_suit(w: Weights, f: Features) -> Floats:
    h = suit_hands(f)
    b = bucket(h.trumps)
    return (
        w["s_cnt"][h.trumps]
        + w["s_jack"][b, f.jacks]
        + w["s_own"][h.own]
        + w["s_side"][b[:, None], h.others].sum(1)
        + w["s_lose"][b, h.lose]
        + w["s_fore"][b] * f.fore
        + w["s_pts"][b] * f.pts
    )


def predict_grand(w: Weights, f: Features) -> Floats:
    b = jack_bucket(POP8[f.jacks])
    return (
        w["g_jack"][f.fore, f.jacks]
        + w["g_side"][b[:, None], f.side].sum(1)
        + f.fore * w["g_sidef"][f.side].sum(1)
        + w["g_lose"][b, np.minimum(LOSE[f.side].sum(1), 11)]
        + w["g_pts"][b] * f.pts
        + w["g_noace"][0] * ((f.side >> 6 & 1).sum(1) == 0)
    )


def predict_null(suit: Floats, misc: Floats, d: Records) -> Floats:
    fore = d["leader"] == 0
    risk = suit[TO_NULL[suit_bytes(d["ten"])]].sum(1)
    risk = risk * np.where(fore, misc[1], 1) + misc[0] + fore * misc[2]
    return -np.log(np.expm1(np.maximum(risk, 1e-3)))


# ---- the command --------------------------------------------------------------------------------------------------

# How a kind of trump game becomes a matrix, and how the fitted columns become tables.
type TrumpModel = tuple[Callable[[Records], Design], Callable[[Weights], Weights]]


def fit_trumps(kind: str, d: Records, ridge: float, model: TrumpModel) -> Weights:
    """Fits nine tenths of the games and judges the rest, then fits all of them."""
    design, tables = model
    y = d["win"].astype(float)
    X = design(d)
    M = X.matrix()
    cut = int(len(d) * 0.9)
    w = fit(M[:cut], y[:cut], ridge)
    report(f"{kind} holdout", M[cut:] @ w, y[cut:])
    return tables(X.unpack(fit(M, y, ridge, start=w)))


def fit_null(kind: str, d: Records) -> Weights:
    y = d["win"].astype(float)
    cut = int(len(d) * 0.9)
    p = NullModel(d[:cut]).fit(y[:cut])
    report(f"{kind} holdout", NullModel(d[cut:]).logit(p), y[cut:])
    m = NullModel(d)
    return m.tables(m.fit(y, start=p), kind[0])


def job(text: str) -> tuple[str, list[str]]:
    """Reads "suit=a.bin,b.bin" as suit and a list of files."""
    kind, _, paths = text.partition("=")
    if kind not in {"suit", "grand", "null", "open"} or not paths:
        raise argparse.ArgumentTypeError(f"{text!r} is not suit=…, grand=…, null=… or open=… with files")
    return kind, paths.split(",")


def main() -> None:
    parser = argparse.ArgumentParser(description="Fits the hand evaluator.")
    parser.add_argument("jobs", nargs="+", type=job, metavar="kind=file,…")
    parser.add_argument("--out", default="lab/weights.txt")
    parser.add_argument("--start")
    parser.add_argument("--ridge", type=float, default=4.0)
    args = parser.parse_args()
    w = load(args.start) if args.start else zeros()
    for kind, paths in args.jobs:
        d = np.concatenate([np.fromfile(p, dtype=DEAL) for p in paths])
        if kind == "suit":
            w |= fit_trumps(kind, d, args.ridge, (design_suit, tables_suit))
        elif kind == "grand":
            w |= fit_trumps(kind, d, args.ridge, (design_grand, tables_grand))
        else:
            w |= fit_null(kind, d)
    save(w, args.out)


if __name__ == "__main__":
    main()
