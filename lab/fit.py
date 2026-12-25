"""Fits the hand evaluator (tables in eval.h) by logistic regression.

    python3 lab/fit.py --out lab/weights.txt suit=a.bin,b.bin grand=c.bin null=d.bin open=e.bin

Every table entry is the sum of a shared part and small deviations; a ridge penalty keeps deviations at zero
unless the data insist. Games that are missing on the command line keep the weights of --start.
"""
import sys
import numpy as np
import scipy.sparse as sp
from scipy.optimize import minimize
from weightsio import load, losers, save

DT = np.dtype([("ten", "<u4"), ("skat", "<u4"), ("game", "u1"), ("leader", "u1"), ("win", "u1"), ("extra", "u1")])
RANK_PTS = np.array([0, 0, 0, 3, 4, 10, 11, 2])
POP8 = np.array([bin(i).count("1") for i in range(256)])
LOSE = losers()
# canonical side-suit pattern: which of A 10 K Q, and how many of 7 8 9
CANON = np.array([(m >> 3) * 4 + bin(m & 7).count("1") for m in range(128)])
NULL_RANK = [0, 1, 2, 5, 6, 3, 7, 4]
TO_NULL = np.array([sum(1 << NULL_RANK[r] for r in range(8) if m >> r & 1) for m in range(256)])
PROMOTE = np.zeros((128, 128), int)
for h in range(128):
    for k in range(128):
        if h & k or bin(k).count("1") > 2:
            continue
        out = 0
        for r in range(7):
            if h >> r & 1:
                out |= 1 << (r + bin(k >> (r + 1)).count("1"))
        PROMOTE[h, k] = out


def suit_bytes(x):
    return np.stack([(x >> (8 * s)) & 255 for s in range(4)], 1).astype(int)


def card_points(x):
    b = suit_bytes(x)
    t = np.array([sum(RANK_PTS[r] for r in range(8) if m >> r & 1) for m in range(256)])
    return t[b].sum(1)


def bucket(n):
    return np.clip(n, 4, 9) - 4


def jack_bucket(n):
    return np.maximum(n, 1) - 1


class Design:
    """Sparse design matrix made of blocks of indicator columns."""

    def __init__(self, n):
        self.n = n
        self.blocks = []
        self.cols = 0

    def add(self, name, idx, size, scale=1.0, value=None):
        """idx: (n,) or (n, k) column numbers below size; scale < 1 means a stronger ridge."""
        idx = np.asarray(idx)
        if idx.ndim == 1:
            idx = idx[:, None]
        v = np.ones(idx.shape) if value is None else np.broadcast_to(np.asarray(value)[:, None], idx.shape)
        self.blocks.append((name, self.cols, size, scale, idx, v))
        self.cols += size

    def matrix(self):
        rows = np.concatenate([np.repeat(np.arange(self.n), b[4].shape[1]) for b in self.blocks])
        cols = np.concatenate([(b[4] + b[1]).ravel() for b in self.blocks])
        vals = np.concatenate([(b[5] * b[3]).ravel() for b in self.blocks])
        return sp.csr_matrix((vals, (rows, cols)), shape=(self.n, self.cols))

    def unpack(self, w):
        return {b[0]: w[b[1] : b[1] + b[2]] * b[3] for b in self.blocks}


def features(d):
    """Common features of trump games."""
    ten, skat = suit_bytes(d["ten"]), suit_bytes(d["skat"])
    n = len(d)
    g = d["game"].astype(int)
    jacks = ((ten >> 7) << np.arange(4)).sum(1)
    pts = card_points(d["skat"]) / 10.0
    fore = (d["leader"] == 0).astype(int)
    side = PROMOTE[ten & 127, skat & 127]
    return ten, jacks, pts, fore, side, g, n


def design_suit(d):
    ten, jacks, pts, fore, side, g, n = features(d)
    own = ten[np.arange(n), g] & 127
    cnt = POP8[own] + POP8[jacks]
    b = bucket(cnt)
    others = np.array([[1, 2, 3], [0, 2, 3], [0, 1, 3], [0, 1, 2]])[g]
    s3 = np.take_along_axis(side, others, 1)
    X = Design(n)
    X.add("cnt", cnt, 12)
    X.add("jack", jacks, 16)
    X.add("jack_b", b * 16 + jacks, 96, 0.25)
    X.add("own", CANON[own], 64, 0.5)
    X.add("side", CANON[s3], 64)
    X.add("side_b", b[:, None] * 64 + CANON[s3], 384, 0.25)
    X.add("lose", np.minimum(LOSE[s3].sum(1), 9), 10, 0.5)
    X.add("lose_b", b * 10 + np.minimum(LOSE[s3].sum(1), 9), 60, 0.25)
    X.add("fore", b, 6, value=fore)
    X.add("pts", np.zeros(n, int), 1, value=pts)
    X.add("pts_b", b, 6, 0.25, value=pts)
    return X


def tables_suit(p):
    w = {}
    w["s_cnt"] = p["cnt"]
    w["s_jack"] = p["jack"][None, :] + p["jack_b"].reshape(6, 16)
    w["s_own"] = p["own"][CANON]
    w["s_side"] = (p["side"][None, :] + p["side_b"].reshape(6, 64))[:, CANON]
    w["s_lose"] = p["lose"][None, :] + p["lose_b"].reshape(6, 10)
    w["s_fore"] = p["fore"]
    w["s_pts"] = p["pts"][0] + p["pts_b"]
    return w


def design_grand(d):
    _, jacks, pts, fore, side, _, n = features(d)
    b = jack_bucket(POP8[jacks])
    X = Design(n)
    X.add("jack", jacks, 16)
    X.add("jackf", fore * 16 + jacks, 32, 0.5)
    X.add("side", CANON[side], 64)
    X.add("side_b", b[:, None] * 64 + CANON[side], 256, 0.25)
    X.add("sidef", np.where(fore[:, None] == 1, CANON[side], 64), 65, 0.4)
    lose = np.minimum(LOSE[side].sum(1), 11)
    X.add("lose", lose, 12, 0.5)
    X.add("lose_b", b * 12 + lose, 48, 0.25)
    X.add("pts", np.zeros(n, int), 1, value=pts)
    X.add("pts_b", b, 4, 0.25, value=pts)
    return X


def tables_grand(p):
    w = {}
    w["g_jack"] = p["jack"][None, :] + p["jackf"].reshape(2, 16)
    w["g_side"] = (p["side"][None, :] + p["side_b"].reshape(4, 64))[:, CANON]
    # suits without the lead go to a dummy column; shift so that the table is relative to it
    sf = p["sidef"]
    w["g_sidef"] = sf[:64][CANON] - sf[64]
    w["g_jack"] = w["g_jack"] + 4 * sf[64]
    w["g_lose"] = p["lose"][None, :] + p["lose_b"].reshape(4, 12)
    w["g_pts"] = p["pts"][0] + p["pts_b"]
    return w


def null_gap_ids():
    """For the i-th lowest card held: how far it lies above the i-th lowest card missing."""
    out = np.full((256, 4), 8 * 5)
    for m in range(256):
        mine = [r for r in range(8) if m >> r & 1]
        miss = [r for r in range(8) if not m >> r & 1]
        for i in range(4):
            gap = max(0, mine[i] - miss[i]) if i < len(mine) and i < len(miss) else 0
            out[m, i] = i * 8 + gap
    return out


GAPS = null_gap_ids()


SAFE = np.array([
    all(a < b for a, b in zip([r for r in range(8) if m >> r & 1], [r for r in range(8) if not m >> r & 1]))
    for m in range(256)
])  # suits in which the declarer can always play under
NULL_X = np.zeros((256, 41 + 9 + 256))
for _m in range(256):
    for _g in GAPS[_m]:
        NULL_X[_m, _g] += 1
    NULL_X[_m, 41 + POP8[_m]] = 1
    NULL_X[_m, 50 + _m] = 0.5


class NullModel:
    """Null: every suit with a hole carries a risk of its own and the declarer has to survive all of them, so
    P(win) = exp(-(sum of risks)). Safe suits have risk zero."""

    K = NULL_X.shape[1]

    def __init__(self, d):
        self.ten = TO_NULL[suit_bytes(d["ten"])]
        self.fore = (d["leader"] == 0).astype(float)

    def risks(self, p):
        return np.where(SAFE, 0, np.exp(NULL_X @ p[: self.K]))

    def total(self, p):
        s = self.risks(p)[self.ten].sum(1)
        return s * np.exp(p[self.K + 1] * self.fore) + np.exp(p[self.K]) + np.exp(p[self.K + 2]) * self.fore

    def logit(self, p):
        return -np.log(np.expm1(np.maximum(self.total(p), 1e-3)))

    def fit(self, y, ridge=2.0, center=None, start=None):
        """center: prior mean of the log-risks per pattern (used when refining on played games)."""
        k = self.K
        prior = np.zeros(k) if center is None else center[:k]
        p0 = np.zeros(k + 3)
        p0[41:50] = -1
        p0[k] = p0[k + 2] = -4
        if start is not None:
            p0 = start.copy()

        def f(p):
            r = self.risks(p)
            s = r[self.ten].sum(1)
            a, b, c = np.exp(p[k]), p[k + 1], np.exp(p[k + 2])
            eb = np.exp(b * self.fore)
            tot = s * eb + a + c * self.fore
            pw = np.exp(-tot)
            q = np.clip(1 - pw, 1e-9, 1)
            dev = p[:k] - prior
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
            return val, g

        return minimize(f, p0, jac=True, method="L-BFGS-B", options={"maxiter": 800, "maxcor": 20}).x

    def tables(self, p, prefix):
        k = self.K
        misc = np.array([np.exp(p[k]), np.exp(p[k + 1]), np.exp(p[k + 2]), 0])
        return {prefix + "_suit": np.minimum(self.risks(p), 30), prefix + "_misc": misc}


def fit(X, y, ridge=1.0, offset=None, weight=None, start=None):
    """Ridge logistic regression with L-BFGS."""
    n, k = X.shape
    off = np.zeros(n) if offset is None else offset
    sw = np.ones(n) if weight is None else weight
    Xt = X.T.tocsr()

    def f(w):
        z = X @ w + off
        ll = np.logaddexp(0, z) - y * z
        g = Xt @ (sw * (1 / (1 + np.exp(-z)) - y))
        return (sw * ll).sum() + 0.5 * ridge * w @ w, g + ridge * w

    r = minimize(f, np.zeros(k) if start is None else start, jac=True, method="L-BFGS-B",
                 options={"maxiter": 600, "maxcor": 20})
    return r.x


def logloss(z, y):
    return float(np.mean(np.logaddexp(0, z) - y * z))


def report(name, z, y):
    """Prints and returns calibration (predicted / observed by tenth) and discrimination."""
    p = 1 / (1 + np.exp(-z))
    base = y.mean()
    h = -(base * np.log(base) + (1 - base) * np.log(1 - base))
    order = np.argsort(p)
    tenths = [[round(float(p[k].mean()), 3), round(float(y[k].mean()), 3)] for k in np.array_split(order, 10)]
    rank = np.empty(len(p))
    rank[order] = np.arange(1, len(p) + 1)
    pos = y == 1
    auc = (rank[pos].sum() - pos.sum() * (pos.sum() + 1) / 2) / (pos.sum() * (~pos).sum())
    print(f"{name}: n={len(y)} base={base:.3f} logloss={logloss(z, y):.4f} (constant {h:.4f}) auc={auc:.3f}")
    print("   predicted/observed by tenth: " + "  ".join(f"{a:.2f}/{b:.2f}" for a, b in tenths))
    return {"n": len(y), "wins": round(float(base), 3), "logloss": round(logloss(z, y), 4), "constant": round(float(h), 4),
            "auc": round(float(auc), 3), "tenths": tenths}


def predict(w, d):
    """Log-odds from the finished tables; must equal eval.h (checked by --check)."""
    g = d["game"].astype(int)
    out = np.zeros(len(d))
    n_ = np.arange(len(d))
    ten, jacks, pts, fore, side, _, _ = features(d)
    lose = LOSE[side]
    k = g < 4
    if k.any():
        own = ten[n_[k], g[k]] & 127
        cnt = POP8[own] + POP8[jacks[k]]
        b = bucket(cnt)
        others = np.array([[1, 2, 3], [0, 2, 3], [0, 1, 3], [0, 1, 2]])[g[k]]
        s3 = np.take_along_axis(side[k], others, 1)
        ls = np.minimum(LOSE[s3].sum(1), 9)
        out[k] = (w["s_cnt"][cnt] + w["s_jack"][b, jacks[k]] + w["s_own"][own] + w["s_side"][b[:, None], s3].sum(1)
                  + w["s_lose"][b, ls] + w["s_fore"][b] * fore[k] + w["s_pts"][b] * pts[k])
    k = g == 4
    if k.any():
        b = jack_bucket(POP8[jacks[k]])
        f = fore[k]
        out[k] = (w["g_jack"][f, jacks[k]] + w["g_side"][b[:, None], side[k]].sum(1)
                  + f * w["g_sidef"][side[k]].sum(1) + w["g_lose"][b, np.minimum(lose[k].sum(1), 11)]
                  + w["g_pts"][b] * pts[k] + w["g_noace"][0] * ((side[k] >> 6 & 1).sum(1) == 0))
    for code, pre in ((5, "n"), (6, "o")):
        k = g == code
        if k.any():
            r = w[pre + "_suit"][TO_NULL[suit_bytes(d["ten"][k])]].sum(1)
            m = w[pre + "_misc"]
            f = fore[k]
            r = r * np.where(f == 1, m[1], 1) + m[0] + f * m[2]
            out[k] = -np.log(np.expm1(np.maximum(r, 1e-3)))
    return out


DESIGN = {
    "suit": (design_suit, tables_suit),
    "grand": (design_grand, tables_grand),
}


def read(paths):
    return np.concatenate([np.fromfile(p, dtype=DT) for p in paths.split(",")])


def main():
    args = sys.argv[1:]
    out = "lab/weights.txt"
    start = None
    jobs = {}
    ridge = 4.0
    i = 0
    while i < len(args):
        if args[i] == "--out":
            out = args[i + 1]
            i += 2
        elif args[i] == "--start":
            start = args[i + 1]
            i += 2
        elif args[i] == "--ridge":
            ridge = float(args[i + 1])
            i += 2
        else:
            k, v = args[i].split("=")
            jobs[k] = v
            i += 1
    w = load(start) if start else None
    if w is None:
        from weightsio import zeros

        w = zeros()
    for kind, paths in jobs.items():
        d = read(paths)
        y = d["win"].astype(float)
        cut = int(len(d) * 0.9)
        if kind in ("null", "open"):
            m = NullModel(d[:cut])
            p = m.fit(y[:cut])
            report(kind + " holdout", NullModel(d[cut:]).logit(p), y[cut:])
            m = NullModel(d)
            w.update(m.tables(m.fit(y, start=p), kind[0]))
            continue
        design, tables = DESIGN[kind]
        X = design(d)
        M = X.matrix()
        ww = fit(M[:cut], y[:cut], ridge)
        report(kind + " holdout", M[cut:] @ ww, y[cut:])
        ww = fit(M, y, ridge, start=ww)
        w.update(tables(X.unpack(ww)))
    save(w, out)


if __name__ == "__main__":
    main()
