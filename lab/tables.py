"""Turns the raw results in lab/out into the JSON files of data/lab.

    python3 lab/tables.py [hands handcount seats sayings breakeven tells worth evaluator]
"""
import csv
import datetime
import json
import math
import sys
from pathlib import Path
import numpy as np
from fit import DT, POP8, card_points, predict, suit_bytes
from refine import good_rows
from handcount import count_grand, count_suit, jacks as jack_bits
from weightsio import load

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "out"
DATA = ROOT.parent / "data" / "lab"
TODAY = datetime.date.today().isoformat()
MODEL = ROOT / "weights.txt"

PLAYED = (
    "Played out by three simulated players who do not see each other's cards: each decision deals the unseen cards "
    "8 to 12 times (respecting everything the play has shown; defenders favour layouts in which the declarer's bid and "
    "discard make sense), solves every layout with open cards and takes the card that wins most often."
)
OPENED = "Open cards: after the choice being compared everybody sees all cards and plays perfectly."
CAVEAT = (
    "Simulated players, not people. They judge layouts with open cards, so they neither plan a bluff nor read signals; "
    "expect real win rates to differ by a few points, and trust differences more than levels."
)


def r3(x):
    return None if x is None or (isinstance(x, float) and math.isnan(x)) else round(float(x), 3)


def about(method, n, caveat=CAVEAT):
    return {"method": method, "n": int(n), "date": TODAY, "caveat": caveat}


def write(name, obj):
    DATA.mkdir(parents=True, exist_ok=True)

    def compact(o, ind=0):
        pad = " " * ind
        if isinstance(o, dict) and any(isinstance(v, (dict, list)) for v in o.values()):
            return "{\n" + ",\n".join(f"{pad} {json.dumps(k)}: {compact(v, ind + 1)}" for k, v in o.items()) + f"\n{pad}}}"
        if isinstance(o, list) and any(isinstance(v, (dict, list)) for v in o):
            return "[\n" + ",\n".join(f"{pad} {compact(v, ind + 1)}" for v in o) + f"\n{pad}]"
        return json.dumps(o, ensure_ascii=False)

    (DATA / name).write_text(compact(obj) + "\n")
    print("wrote", name)


def rows(name):
    p = OUT / name
    if not p.exists():
        return []
    with open(p) as f:
        return [r for r in csv.reader(f) if r]


def pct(x):
    return f"{100 * x:.0f}%"


def pts(d):
    """+10.3 ± 2.5 points"""
    return f"{100 * d['diff']:+.1f} ± {100 * d['se']:.1f} points"


def more(d):
    """10.3 ± 2.5 points more / fewer"""
    return f"{abs(100 * d['diff']):.1f} ± {100 * d['se']:.1f} points {'more' if d['diff'] >= 0 else 'fewer'}"


def comb(n, k):
    return math.comb(n, k) if 0 <= k <= n else 0


# ---- hands ---------------------------------------------------------------------------------------


class Played:
    """The stratified samples of `exp hands` / `exp grands`: a small one that was played out and a large one that only
    has the evaluator's opinion. An average is the evaluator's mean over the large sample plus the mean error of the
    evaluator on the played one, so it is unbiased whatever the evaluator thinks, just less noisy."""

    def __init__(self, played_csv, large_bin, w, strata_prob, stratum):
        rr = np.array(good_rows(OUT / played_csv))
        self.dealt = rr[:, 1].astype(np.uint32)
        d = np.zeros(len(rr), DT)
        d["ten"], d["skat"], d["game"], d["leader"], d["win"] = rr[:, 3], rr[:, 4], rr[:, 5], rr[:, 6], rr[:, 7]
        self.d = d
        self.open = rr[:, 8]
        big = np.fromfile(OUT / large_bin, dtype=np.dtype([("dealt", "<u4"), ("s", DT)]))
        self.dealt_l, self.dl = big["dealt"], big["s"]
        sig = lambda z: 1 / (1 + np.exp(-z))
        self.m, self.ml = sig(predict(w, d)), sig(predict(w, self.dl))
        self.y = d["win"].astype(float)
        # weight of a hand = probability of its stratum / number of hands drawn from it
        self.w = self._weights(stratum(self.dealt, d["leader"]), strata_prob)
        self.wl = self._weights(stratum(self.dealt_l, self.dl["leader"]), strata_prob)

    @staticmethod
    def _weights(s, prob):
        n = np.bincount(s, minlength=len(prob))
        return np.where(n[s] > 0, prob[s] / np.maximum(n[s], 1), 0)

    def mean(self, sel, sel_l):
        """Weighted win rate over a subgroup with its standard error and the number of played deals."""
        w, wl = self.w[sel], self.wl[sel_l]
        n = int(sel.sum())
        if n < 2 or w.sum() == 0 or wl.sum() == 0:
            return None
        e = self.y[sel] - self.m[sel]
        big = (wl * self.ml[sel_l]).sum() / wl.sum()
        corr = (w * e).sum() / w.sum()
        se = math.sqrt((w**2 * (e - corr) ** 2).sum()) / w.sum()
        se_l = math.sqrt((wl**2 * (self.ml[sel_l] - big) ** 2).sum()) / wl.sum()
        p = min(max(big + corr, 0.0), 1.0)
        # a sample without a single loss still leaves room for about one in n
        return {"win": r3(p), "se": r3(max(math.hypot(se, se_l), 1 / (n + 2))), "n": n}

    def share(self, sel_l):
        return float(self.wl[sel_l].sum())


def clubs_features(dealt):
    b = suit_bytes(dealt)
    j = jack_bits(dealt)
    trumps = POP8[b[:, 3] & 127] + POP8[j]
    aces = ((b[:, :3] >> 6) & 1).sum(1)
    return trumps, aces, j


def suit_strata():
    prob = np.zeros(24 * 3)
    for t in range(4, 10):
        for a in range(4):
            p = comb(11, t) * comb(3, a) * comb(18, 10 - t - a) / comb(32, 10)
            for s in range(3):
                prob[((t - 4) * 4 + a) * 3 + s] = p / 3
    return prob


def suit_stratum(dealt, leader):
    t, a, _ = clubs_features(dealt)
    return ((t - 4) * 4 + a) * 3 + leader


def grand_strata():
    prob = np.zeros(20 * 2)
    for j in range(1, 5):
        for a in range(5):
            if j + a < 3:
                continue
            p = comb(4, j) * comb(4, a) * comb(24, 10 - j - a) / comb(32, 10)
            prob[((j - 1) * 5 + a) * 2 + 1] = p / 3
            prob[((j - 1) * 5 + a) * 2] = p * 2 / 3
    return prob


def grand_features(dealt):
    b = suit_bytes(dealt)
    return POP8[jack_bits(dealt)], ((b >> 6) & 1).sum(1)


def grand_stratum(dealt, leader):
    j, a = grand_features(dealt)
    return ((j - 1) * 5 + a) * 2 + (leader == 0)


JACK_GROUPS = [
    ("with2", "♣J and ♠J", lambda j: (j & 12) == 12),
    ("with1", "♣J without ♠J", lambda j: (j & 12) == 8),
    ("without1", "♠J without ♣J", lambda j: (j & 12) == 4),
    ("without2", "neither black jack", lambda j: (j & 12) == 0),
]


def suit_sample(w):
    return Played("a_hands.csv", "l_hands.bin", w, suit_strata(), suit_stratum)


def grand_sample(w):
    return Played("a_grands.csv", "l_grands.bin", w, grand_strata(), grand_stratum)


def weak_grands():
    """Grands with only three jacks and aces, which the sample above leaves out: `exp weakgrands` played 1,000 deals of each kind."""
    kinds = [(3, 0), (2, 1), (1, 2)]
    played = np.array(good_rows(OUT / "a_weakgrands.csv"))
    kind, lead, wins = played[:, 0] // 1000, played[:, 6] == 0, played[:, 7]
    out = []
    for k, (jacks, aces) in enumerate(kinds):
        for forehand in (True, False):
            won = wins[(kind == k) & (lead == forehand)]
            win = won.mean()
            se = math.sqrt(win * (1 - win) / len(won))
            out.append({"jacks": jacks, "aces": aces, "forehand": forehand, "win": r3(win), "se": r3(se), "n": len(won)})
    return out


def make_hands():
    w = load(MODEL)
    s = suit_sample(w)
    t, a, j = clubs_features(s.dealt)
    tl, al, jl = clubs_features(s.dealt_l)
    out = {
        "about": about(
            "Random ten-card hands with the given number of trumps and side aces. The declarer picks up the skat, puts away "
            "the two cards that leave the best chance and plays the suit he started from. Win = 61 card points. "
            + PLAYED + " Each cell is sharpened with the fitted evaluator on thousands of further hands (difference estimator). share is "
            "the chance to be dealt exactly this many trumps in one given suit and this many aces outside.",
            len(s.y) + 0,
        ),
        "suit": {},
    }
    cells = []
    for tt in range(4, 10):
        for aa in range(4):
            c = s.mean((t == tt) & (a == aa), (tl == tt) & (al == aa))
            if c:
                cells.append({"trumps": tt, "aces": aa, **c, "share": round(s.share((tl == tt) & (al == aa)), 5)})
    out["suit"]["byTrumpsAndAces"] = cells
    out["suit"]["byTrumps"] = [{"trumps": tt, **s.mean(t == tt, tl == tt)} for tt in range(4, 10)]
    seats = []
    for tt in range(5, 9):
        for code, name in ((0, "forehand"), (2, "middlehand"), (1, "rearhand")):
            seats.append({"trumps": tt, "seat": name,
                          **s.mean((t == tt) & (s.d["leader"] == code), (tl == tt) & (s.dl["leader"] == code))})
    out["suit"]["byTrumpsAndSeat"] = seats
    jk = []
    for tt in (5, 6, 7):
        for key, label, f in JACK_GROUPS:
            c = s.mean((t == tt) & f(j), (tl == tt) & f(jl))
            if c:
                jk.append({"trumps": tt, "jacks": key, "label": label, **c})
    out["suit"]["byJacks"] = jk
    # the same deals sorted by the ten cards actually played with
    t2, a2, _ = clubs_features(s.d["ten"])
    t2l, a2l, _ = clubs_features(s.dl["ten"])
    after = []
    for tt in range(5, 10):
        for aa in range(4):
            c = s.mean((t2 == tt) & (a2 == aa), (t2l == tt) & (a2l == aa))
            if c and c["n"] >= 40:
                after.append({"trumps": tt, "aces": aa, **c})
    out["suit"]["afterSkat"] = after
    g = grand_sample(w)
    j, a = grand_features(g.dealt)
    jl, al = grand_features(g.dealt_l)
    gr = []
    for jj in range(1, 5):
        for aa in range(5):
            for fore in (True, False):
                c = g.mean((j == jj) & (a == aa) & ((g.d["leader"] == 0) == fore),
                           (jl == jj) & (al == aa) & ((g.dl["leader"] == 0) == fore))
                if c:
                    gr.append({"jacks": jj, "aces": aa, "forehand": fore, **c})
    out["grand"] = sorted(gr + weak_grands(), key=lambda r: (r["jacks"], r["aces"], not r["forehand"]))
    out["about"]["n"] = int(len(s.y) + len(g.y))
    cell = {(c["trumps"], c["aces"]): c["win"] for c in cells}
    by = {c["trumps"]: c["win"] for c in out["suit"]["byTrumps"]}
    jj = {(c["trumps"], c["jacks"]): c["win"] for c in jk}
    gg = {(c["jacks"], c["aces"], c["forehand"]): c["win"] for c in gr}
    out["reading"] = [
        f"Five dealt trumps need help from outside: {pct(cell[5, 0])} without a side ace, {pct(cell[5, 1])} with one, "
        f"{pct(cell[5, 2])} with two.",
        f"Six trumps are a game: {pct(by[6])} on average, {pct(cell[6, 0])} even without a side ace. Seven win {pct(by[7])}.",
        f"Four trumps win {pct(by[4])}; even two side aces bring them only to {pct(cell[4, 2])}.",
        f"With five trumps the two black jacks are worth a lot: {pct(jj[5, 'with2'])} with both, {pct(jj[5, 'without2'])} with neither.",
        f"Grand: two jacks and two aces win {pct(gg[2, 2, True])} in forehand and {pct(gg[2, 2, False])} elsewhere, two jacks and "
        f"three aces {pct(gg[2, 3, True])} and {pct(gg[2, 3, False])}, three jacks and one ace {pct(gg[3, 1, True])} and {pct(gg[3, 1, False])}. (The simulation probably undervalues the lead, see seats.json.)",
    ]
    write("hands.json", out)
    return out


def three_and_the_lead(w, hands=1500, error=0.05):
    """Hands with only three jacks and aces reach five points in one way: jack of clubs, two more, and the lead. The played sample
    of `exp grands` starts at four, so this group is judged by the evaluator alone: random hands, random skat, best discard.
    `error` is a guess at how far the evaluator may be off for a whole group."""
    from itertools import combinations

    rng = np.random.default_rng(5)
    rows_, owner = [], []
    for i in range(hands):
        ten = [31, *rng.choice([7, 15, 23, 6, 14, 22, 30], 2, replace=False),
               *rng.choice([c for c in range(32) if c % 8 < 6], 7, replace=False)]
        twelve = ten + list(rng.choice([c for c in range(32) if c not in ten], 2, replace=False))
        mask = sum(1 << int(c) for c in twelve)
        for a, b in combinations([c for c in twelve if c % 8 != 7], 2):
            sk = (1 << int(a)) | (1 << int(b))
            rows_.append((mask & ~sk, sk, 4, 0, 0, 0))
            owner.append(i)
    z = predict(w, np.array(rows_, DT))
    best = np.full(hands, -99.0)
    np.maximum.at(best, np.array(owner), z)
    share = comb(7, 2) * comb(24, 7) / comb(32, 10) / 3
    return {"hands": "♣J, two more jacks or aces, and the lead", "share": round(share, 4),
            "win": r3((1 / (1 + np.exp(-best))).mean()), "se": error, "n": 0, "played": False}


def merge(row, extra):
    """Adds an estimated group to a played row, weighted by how often the hands occur."""
    total = row["share"] + extra["share"]
    a, b = row["share"] / total, extra["share"] / total
    played = {"hands": "four or more jacks and aces", "share": row["share"], "win": row["win"], "se": row["se"], "n": row["n"],
              "played": True}
    return {**row, "win": r3(a * row["win"] + b * extra["win"]), "se": r3(math.hypot(a * row["se"], b * extra["se"])),
            "share": round(total, 4), "partlyEstimated": True, "parts": [played, extra]}


def make_handcount():
    w = load(MODEL)
    s = suit_sample(w)

    def best_is_clubs(dealt, leader):
        c = np.stack([count_suit(dealt, g, leader == 0) for g in range(4)], 1)
        own = c[:, 3]
        return own, own >= c.max(1) - 1e-9, (c >= c.max(1)[:, None] - 1e-9).sum(1)

    c, ok, ties = best_is_clubs(s.dealt, s.d["leader"])
    cl, okl, tiesl = best_is_clubs(s.dealt_l, s.dl["leader"])
    s.w, s.wl = s.w / ties, s.wl / tiesl
    suit, above = [], []
    for v in np.arange(6, 12.5, 0.5):
        hi = v == 12
        sel, sell = ok & (c >= v if hi else c == v), okl & (cl >= v if hi else cl == v)
        m = s.mean(sel, sell)
        if m and m["n"] >= 30:
            suit.append({"count": float(v), "orMore": bool(hi), **m, "share": round(4 * s.share(sell), 4)})
    for v in np.arange(7, 10.5, 0.5):
        m = s.mean(ok & (c >= v), okl & (cl >= v))
        above.append({"from": float(v), **m, "share": round(4 * s.share(okl & (cl >= v)), 4)})
    g = grand_sample(w)
    k, kl = count_grand(g.dealt, g.d["leader"] == 0), count_grand(g.dealt_l, g.dl["leader"] == 0)
    grand = []
    for v in range(5, 10):
        hi = v == 9
        m = g.mean(k >= v if hi else k == v, kl >= v if hi else kl == v)
        if m:
            grand.append({"count": v, "orMore": hi, **m, "share": round(g.share(kl >= v if hi else kl == v), 4)})
    grand_above = [{"from": v, **g.mean(k >= v, kl >= v), "share": round(g.share(kl >= v), 4)} for v in range(5, 8)]
    j, a = grand_features(g.dealt)
    if not (j + a == 3).any():
        extra = three_and_the_lead(w)
        grand = [merge(c, extra) if c["count"] == 5 else c for c in grand]
        grand_above = [merge(c, extra) if c["from"] == 5 else c for c in grand_above]
    out = {
        "about": about(
            "Random ten-card hands, counted with countSuitGame / countGrand of src/ai/handcount.ts before the skat is seen "
            "(half a point, or one in a Grand, for forehand). Suit games: the suit with the highest count; hands with fewer than four "
            "trumps in it are left out. Then pick up, best discard for that "
            "game, play. " + PLAYED + " Rows marked partlyEstimated contain a group that was not played but only judged by the fitted "
            "evaluator (Grand hands with ♣J, two more jacks or aces and the lead); its standard error is a guess of 5 points.",
            len(s.y) + len(g.y),
        ),
        "suit": suit,
        "suitFrom": above,
        "grand": grand,
        "grandFrom": grand_above,
    }
    c_ = {c["count"]: c for c in suit}
    f_ = {c["from"]: c for c in above}
    g_ = {c["count"]: c for c in grand}
    out["reading"] = [
        f"Exactly 8½ points win {pct(c_[8.5]['win'])} (± {100 * c_[8.5]['se']:.0f}), 9 points {pct(c_[9.0]['win'])}, all hands from 8½ up "
        f"{pct(f_[8.5]['win'])} together. So the rule marks the right spot: 8½ is just below the break-even point of about 65%, and most hands above it are "
        "better than the 70% it promises.",
        f"Half points hardly matter: 7 and 7½ win {pct(c_[7.0]['win'])} and {pct(c_[7.5]['win'])}, 8 and 8½ {pct(c_[8.0]['win'])} and "
        f"{pct(c_[8.5]['win'])}, 9 and 9½ {pct(c_[9.0]['win'])} and {pct(c_[9.5]['win'])}. A whole point is worth about 20 percentage points there. "
        "For the half point of forehand this may be the simulation's fault, see seats.json.",
        f"Grand: 6 points win {pct(g_[6]['win'])}, 7 points {pct(g_[7]['win'])}. Five points win about {pct(g_[5]['win'])}"
        + (f", but it depends on what they are made of: {pct(g_[5]['parts'][0]['win'])} with four or more jacks and aces, about "
           f"{pct(g_[5]['parts'][1]['win'])} (evaluator estimate) when ♣J and the lead have to make up the number." if "parts" in g_[5] else "."),
    ]
    write("handcount.json", out)
    return out


# ---- seats ---------------------------------------------------------------------------------------

SEATS = ["forehand", "middlehand", "rearhand"]
GAMES = ["diamonds", "hearts", "spades", "clubs", "grand", "null", "null open"]


def rate(y):
    y = np.asarray(y, float)
    n = len(y)
    p = y.mean() if n else float("nan")
    return {"win": r3(p), "se": r3(max(math.sqrt(p * (1 - p) / n), 1 / (n + 2))) if n else None, "n": n}


def lead_with_open_cards(name):
    """Logistic regression of the open-card result on the evaluator (lead removed) and the seat."""
    from scipy.optimize import minimize

    d = np.fromfile(OUT / name, dtype=DT)
    y = d["win"].astype(float)
    e = d.copy()
    e["leader"] = 1
    A = np.column_stack([np.ones(len(y)), predict(load(ROOT / "weights-open.txt"), e), d["leader"] == 0]).astype(float)

    def f(b):
        z = A @ b
        return (np.logaddexp(0, z) - y * z).sum(), A.T @ (1 / (1 + np.exp(-z)) - y)

    b = minimize(f, np.array([0, 1.0, 0]), jac=True, method="L-BFGS-B").x
    p = 1 / (1 + np.exp(-A @ b))
    se = np.sqrt(np.linalg.inv((A * (p * (1 - p))[:, None]).T @ A)[2, 2])
    return {"logOdds": round(float(b[2]), 2), "se": round(float(se), 2), "n": len(y)}


def make_seats():
    rr = [r for r in rows("sim_deals.csv")]
    a = np.array([[float(x) for x in r[1:]] for r in rr])
    who, game, value, bid, p, win, over = (a[:, i] for i in range(1, 8))
    played = who >= 0
    lost = played & (win == 0)
    seats = []
    for s, name in enumerate(SEATS):
        k = who == s
        share = k.sum() / played.sum()
        sl = (lost & k).sum() / lost.sum()
        seats.append({"seat": name, **rate(win[k]), "shareOfGames": r3(share),
                      "shareOfGamesSe": r3(math.sqrt(share * (1 - share) / played.sum())), "shareOfLosses": r3(sl),
                      "shareOfLossesSe": r3(math.sqrt(sl * (1 - sl) / lost.sum())),
                      "expected": r3(p[k].mean())})
    by_game = []
    for g, name in enumerate(GAMES):
        k = played & (game == g)
        if k.sum() >= 20:
            by_game.append({"game": name, **rate(win[k]), "shareOfGames": r3(k.sum() / played.sum())})
    # equal hands: the played hands with five or six dealt trumps, by seat (the declarer's seat was drawn at random)
    w = load(MODEL)
    h = suit_sample(w)
    t, _, _ = clubs_features(h.dealt)
    tl, _, _ = clubs_features(h.dealt_l)
    equal = [{"seat": name, **h.mean((t >= 5) & (t <= 6) & (h.d["leader"] == code),
                                     (tl >= 5) & (tl <= 6) & (h.dl["leader"] == code))}
             for code, name in ((0, "forehand"), (2, "middlehand"), (1, "rearhand"))]
    lead = [{"game": name, **lead_with_open_cards(f"r0_{kind}.bin")} for kind, name in (("suit", "suit game"), ("grand", "grand"))]
    out = {
        "about": about(
            "Whole deals with an auction. Every player bids as long as his expected tournament score over all possible skats, "
            "according to the fitted evaluator, beats passing; the winner picks up, declares the best game that covers the bid and the "
            "deal is played out. No hand games, no bluffs. " + PLAYED, len(a),
            CAVEAT + " The bidders used an earlier version of the evaluator that was about six points too optimistic, so they bid boldly: compare "
            "the seats, not the level. expected is what they believed."),
        "seats": seats,
        "overall": rate(win[played]),
        "passedIn": r3(1 - played.mean()),
        "overbid": r3(over[played].mean()),
        "games": by_game,
        "equalHands": {
            "note": "Suit games with five or six dealt trumps; the same mix of hands in every seat, no auction.", "seats": equal},
        "leadWithOpenCards": {
            "note": "What the lead is worth to a declarer in forehand if everybody sees all cards, for equal hands. logOdds divided by four is "
            "roughly the gain in win rate when chances are even.", "games": lead},
    }
    by = {x["seat"]: x for x in seats}
    eq = {x["seat"]: x for x in equal}
    out["reading"] = [
        f"The folklore that about 70% of lost games are played from middlehand does not show: {pct(by['middlehand']['shareOfLosses'])} (± "
        f"{100 * by['middlehand']['shareOfLossesSe']:.0f}) of the lost games came from middlehand, {pct(by['forehand']['shareOfLosses'])} from forehand, "
        f"{pct(by['rearhand']['shareOfLosses'])} from rearhand. Every seat loses about as often as it plays.",
        f"Forehand plays most often ({pct(by['forehand']['shareOfGames'])} of the games against {pct(by['middlehand']['shareOfGames'])} and "
        f"{pct(by['rearhand']['shareOfGames'])}): with equal limits the listener gets the game.",
        f"What the lead is worth stays open, because the two methods disagree. Played out with equal hands, forehand did worst: {pct(eq['forehand']['win'])}, "
        f"middlehand {pct(eq['middlehand']['win'])}, rearhand {pct(eq['rearhand']['win'])} (each ± {100 * eq['rearhand']['se']:.0f}). With open cards the lead is worth about "
        f"{25 * lead[0]['logOdds']:.0f} points in a suit game and {25 * lead[1]['logOdds']:.0f} in a Grand when chances are even. The simulated declarer chooses his first card from only "
        "8 imagined layouts, which probably costs him part of that. Do not teach that the lead is worthless.",
    ]
    write("seats.json", out)
    return out


# ---- break-even ------------------------------------------------------------------------------------


def make_breakeven():
    values = [18, 20, 22, 23, 24, 27, 30, 33, 35, 36, 40, 44, 45, 46, 48, 50, 54, 55, 59, 60, 63, 66, 70, 72]
    out = {
        "about": {
            "method": "Exact. pub: win v, lose 2v, passing is worth nothing. tournament3 / tournament4: v + 50 or -2v - 50 for the "
            "declarer and, if he loses, +40 for each of the two others (three at the table) or +30 for each of the three "
            "others (four), measured against the average of the opponents. listOnly: only your own column counts and "
            "passing brings nothing.",
            "n": 0,
            "date": TODAY,
            "caveat": "The value is what the game counts without Schneider. Passing is taken as worth zero; if somebody else then plays and "
            "loses, passing was worth more, and if nobody plays, it was worth exactly zero.",
        },
        "rows": [
            {
                "value": v,
                "pub": r3(2 / 3),
                "tournament3": r3((2 * v + 90) / (3 * v + 140)),
                "tournament4": r3((2 * v + 80) / (3 * v + 130)),
                "listOnly": r3((2 * v + 50) / (3 * v + 100)),
            }
            for v in values
        ],
    }
    write("breakeven.json", out)


# ---- bidding tells ----------------------------------------------------------------------------------


def make_tells():
    a = np.array([[float(x) for x in r[1:]] for r in rows("sim_tells.csv")])
    limit, suit, game = a[:, 2].astype(int), a[:, 3].astype(int), a[:, 4].astype(int)
    names = ["D", "H", "S", "C"]
    stops = []
    for b in [0, 18, 20, 22, 23, 24, 27, 30, 33, 35, 36, 40, 44, 45, 46, 48, 50, 54, 55, 59, 60, 72, 96, 120]:
        k = limit == b
        n = int(k.sum())
        if n < 40:
            continue
        s = {x: r3((suit[k] == i).mean()) for i, x in enumerate(names)}
        top = max(s.values())
        row = {"stopsAt": b, "n": n, "share": r3(n / len(limit)), "bestSuit": s,
               "se": r3(math.sqrt(max(top * (1 - top), 1e-9) / n))}
        if b:
            row["game"] = {x: r3((game[k] == i).mean()) for i, x in enumerate(names + ["grand", "null", "nullOpen"])}
        stops.append(row)
    out = {
        "about": about(
            "Random hands bid by the fitted evaluator: a player goes up to the highest number at which the average tournament score "
            "over the possible skats beats passing. stopsAt is that number (0 = passes at once), bestSuit how often each suit "
            "gives him the best chance as a suit game, game what he would most often declare at his limit.",
            len(limit),
            "A model of a sober bidder. People jump, bluff, stop early and love their Grands; and in an auction you often learn only "
            "that somebody can bid at least so much.",
        ),
        "stops": stops,
    }
    r_ = {r["stopsAt"]: r for r in stops}
    out["reading"] = [
        f"One-step bids mostly mean what they say: whoever stops at 18 has diamonds as his best suit in {pct(r_[18]['bestSuit']['D'])} of the cases, at 20 hearts in "
        f"{pct(r_[20]['bestSuit']['H'])}, at 22 spades in {pct(r_[22]['bestSuit']['S'])}, at 24 clubs in {pct(r_[24]['bestSuit']['C'])}.",
        f"23 is a Null in {pct(r_[23]['game']['null'])} of the cases and says nothing about a suit.",
        f"36 is ambiguous: clubs {pct(r_[36]['bestSuit']['C'])}, diamonds {pct(r_[36]['bestSuit']['D'])}. 48 is a Grand in "
        f"{pct(r_[48]['game']['grand'])} of the cases, with no hint about suits.",
        f"The simulated bidder passes at once with {pct(r_[0]['share'])} of his hands and is bolder than most people, especially with Grands.",
    ]
    write("bidding-tells.json", out)
    return out


# ---- how good are the tools? --------------------------------------------------------------------------


def make_evaluator():
    rr = json.loads((OUT / "evaluator.json").read_text())
    names = {"suit": "suit games", "grand": "Grand", "null": "Null", "open": "open Null"}
    from refine import from_auction

    d = from_auction(OUT / "sim_deals.csv")
    y = d["win"].astype(float)
    p = 1 / (1 + np.exp(-predict(load(MODEL), d)))
    auction = []
    for name, k in (("all", d["game"] >= 0), ("suit games", d["game"] < 4), ("Grand", d["game"] == 4), ("Null", d["game"] == 5),
                    ("open Null", d["game"] == 6)):
        auction.append({"model": name, "predicted": r3(p[k].mean()), **rate(y[k])})
    write("evaluator.json", {
        "about": about(
            "How well src/ai/handEval.ts predicts played games it was not fitted on (five-fold cross-validation). tenths: hands sorted "
            "by predicted chance, average prediction and observed win rate in each tenth. auction: the games of the auction simulation, "
            "which no fit has seen. Open Null is fitted on open-card results only.", sum(r["n"] for r in rr)),
        "rows": [{**r, "model": names[r["model"]]} for r in rr],
        "auction": auction})


if __name__ == "__main__":
    import sayings
    import worth

    ALL = {"hands": make_hands, "handcount": make_handcount, "seats": make_seats, "breakeven": make_breakeven,
           "tells": make_tells, "sayings": sayings.make, "worth": worth.make, "evaluator": make_evaluator}
    for name in sys.argv[1:] or ALL:
        ALL[name]()
