"""data/lab/sayings.json: does the maxim show up in the simulation?"""
import math
import numpy as np
from tables import CAVEAT, OPENED, PLAYED, about, more, pct, pts, r3, rows, write

SELECT = (
    "Deals: random twelve cards for the declarer, best discard and best suit according to the fitted evaluator, estimated "
    "chance to win between 55% and 98% (by an earlier version of it that was some points too optimistic; the declarer won about two "
    "thirds of these games), so the kind of game people really play."
)


def load(name, mode, first):
    """Rows of an experiment as numbers; `first` is the number of leading text columns."""
    return np.array([[float(x) for x in r[2:]] for r in rows(name) if r[1] == mode])


def pair(a, b, side):
    """Win rates of two alternatives on the same deals and their difference, for the defenders or the declarer.
    a, b: 1 if the declarer won."""
    if side == "defenders":
        a, b = 1 - a, 1 - b
    d = a - b
    n = len(d)
    if n < 2:
        return None
    return {
        "first": r3(a.mean()),
        "second": r3(b.mean()),
        "diff": r3(d.mean()),
        "se": r3(d.std(ddof=1) / math.sqrt(n)),
        "n": n,
        "decided": r3((d != 0).mean()),
    }


def verdict(p):
    """How sure is the sign of the difference?"""
    if p is None or not p["se"]:
        return "no data"
    z = p["diff"] / p["se"]
    if abs(z) < 2:
        return "no measurable difference"
    return ("first better" if z > 0 else "second better") + ("" if abs(z) >= 3 else " (weak evidence)")


def block(name, side, col, groups=()):
    """Overall and by group, for both methods. col = (first, second) column of the two results."""
    out = {}
    for mode, label in (("play", "played"), ("open", "openCards")):
        a = load(name, mode, 2)
        if len(a) == 0:
            continue
        x, y = a[:, col[0]], a[:, col[1]]
        p = pair(x, y, side)
        e = {**p, "verdict": verdict(p)}
        parts = []
        for gname, f in groups:
            k = f(a)
            q = pair(x[k], y[k], side)
            if q and q["n"] >= 40:
                parts.append({"group": gname, **q, "verdict": verdict(q)})
        if parts:
            e["groups"] = parts
        out[label] = e
    return out


NEXT = ("declarer plays next (middlehand)", lambda a: a[:, 1] == 2)
LAST = ("partner plays next, declarer last (rearhand)", lambda a: a[:, 1] == 1)


def card_lead():
    """Pairwise comparisons of six kinds of leads -> one number per kind, relative to a dud from length."""
    names = ["ace", "ten without the ace", "king or queen", "dud from three or more cards", "dud from a doubleton",
             "singleton (not an ace)"]
    ref = 3
    out = {}
    for mode, label in (("play", "played"), ("open", "openCards")):
        a = load("x_cardlead.csv", mode, 2)
        if len(a) == 0:
            continue
        res = {}
        for gname, f in (("all", lambda a: a[:, 1] > 0), ("declarerNext", NEXT[1]), ("declarerLast", LAST[1])):
            b = a[f(a)]
            y = 1 - b[:, 2:8]
            have = b[:, 2:8] >= 0
            # within-deal least squares: y = deal + kind; solved with deal means removed
            cnt = have.sum(1, keepdims=True)
            ym = np.where(have, y, 0)
            yc = np.where(have, y - ym.sum(1, keepdims=True) / cnt, 0)
            X = np.where(have, 1.0, 0.0)[:, :, None] * np.eye(6)[None]
            Xm = X.sum(1, keepdims=True) / cnt[:, :, None]
            Xc = np.where(have[:, :, None], X - Xm, 0)
            keep = [k for k in range(6) if k != ref and have[:, k].sum() >= 25]
            A = Xc[:, :, keep]
            G = np.einsum("nij,nik->jk", A, A)
            g = np.einsum("nij,ni->j", A, yc)
            beta = np.linalg.solve(G, g)
            resid = yc - np.einsum("nij,j->ni", A, beta)
            s = np.einsum("nij,ni->nj", A, resid)
            V = np.linalg.solve(G, np.linalg.solve(G, s.T @ s).T)
            rowsout = [{"lead": names[ref], "diff": 0.0, "se": None, "n": int(have[:, ref].sum())}]
            for i, k in enumerate(keep):
                rowsout.append({"lead": names[k], "diff": r3(beta[i]), "se": r3(math.sqrt(V[i, i])), "n": int(have[:, k].sum())})
            res[gname] = {"n": len(b), "leads": sorted(rowsout, key=lambda r: -r["diff"])}
        out[label] = res
    return out


def short_suit_groups(test):
    """Splits the open-card part of suit-length by what the short suit holds (exp suitlead --dry 1)."""
    hold = {int(r[2]): int(r[4]) for r in rows("h_suitlead.csv") if r[1] == "open"}
    a = load("x_suitlead.csv", "open", 2)
    if not hold or len(a) == 0:
        return
    p = np.array([hold.get(int(i), -1) for i in a[:, 0]])
    ten = (p >> 5 & 1 == 1) & (p >> 6 & 1 == 0)
    for name, k in (("short suit holds a ten without the ace", (p >= 0) & ten), ("short suit holds no such ten", (p >= 0) & ~ten)):
        q = pair(a[k, 4], a[k, 5], "defenders")
        if q:
            test["openCards"].setdefault("groups", []).append({"group": name, **q, "verdict": verdict(q)})


def group(t, mode, start):
    return next((g for g in t[mode].get("groups", []) if g["group"].startswith(start)), None)


def reading(t):
    """The conclusion in words, with the numbers of the current data."""
    p, o = t.get("played"), t.get("openCards")
    if not p or (t["id"] != "leave-suit" and not o):
        return ""
    i = t["id"]
    if i == "suit-length":
        a, b = group(t, "played", "declarer plays next"), group(t, "played", "partner plays next")
        return (f"Long against short: {pts(a)} when the declarer plays next, {pts(b)} when partner does, played out. The pattern would fit the saying, but it is "
                "well within chance: no measurable difference between the seats. With open cards the long suit is better in both seats by about three "
                "points, more so when the short suit holds a bare or badly guarded ten.")
    if i == "trump-lead":
        few = group(t, "openCards", "declarer has 4 or 5")
        return (f"A trump lead costs the defenders: {pts(p)} against the best side suit when played out, {pts(o)} with open cards. Even against a declarer with only four or five "
                f"trumps it is worse on average ({pts(few)} with open cards).")
    if i == "card-lead":
        def lead(m, g, name):
            return next((r for r in t[m][g]["leads"] if r["lead"].startswith(name)), None)

        ace, single, dbl, ten, pic = (lead("openCards", "all", n) for n in ("ace", "singleton", "dud from a doubleton", "ten", "king"))
        return (f"Compared with a dud from a long suit, with open cards: ace {pts(ace)}, singleton {pts(single)}, king or queen {pts(pic)}, dud from a doubleton {pts(dbl)}, ten "
                f"without its ace {pts(ten)}. So a singleton or an ace is the best opening and an unprotected ten the worst. The played deals point the same way for ace and singleton, but with "
                "standard errors of 5 to 7 points they prove nothing on their own. The test does not tell a nine from a seven or an eight: it backs the saying about the nine only in the "
                "sense that small cards are weak openings.")
    if i == "draw-trumps":
        five, two = group(t, "openCards", "5 trumps"), group(t, "openCards", "two or three side aces")
        return (f"The saying holds. Trump first wins {more(p)} when played out and {more(o)} with open cards, and it is no worse with only five trumps ({pts(five)}). "
                f"With two or three side aces the order makes no measurable difference ({pts(two)}).")
    if i == "grand-aces":
        return (f"Played out, the ace against the best other card: {pts(p)}, {p['verdict']}. If everybody could see the cards, another lead would be better by "
                f"{-100 * o['diff']:.0f} points, because the defenders would know where partner's strength lies. At the table they do not, and there the ace costs nothing measurable.")
    if i == "leave-suit":
        early = group(t, "played", "trick 2 to 4")
        return (f"Going on with the dead suit against switching: {pts(p)} for the defenders. That leans the way of the saying"
                + (" and is measurable." if "measurable" not in p["verdict"] else ", but it stays just within two standard errors: no measurable difference."
                   + (f" In tricks 2 to 4 the gap is {pts(early)}, later there is none; as one subgroup among four that is a hint, not a finding." if early else "")))
    if i == "void":
        return (f"With open cards emptying a suit is clearly better than putting away two single cards ({more(o)} wins). Played out the difference is "
                f"{pts(p)}" + (": no measurable difference at this number of deals." if "measurable" in p["verdict"] else "."))
    if i == "ten":
        bare, two = group(t, "openCards", "bare ten"), group(t, "openCards", "ten with one")
        return (f"The badly guarded ten belongs in the skat: {more(p)} wins than keeping it when played out, {more(o)} with open cards "
                f"(bare ten {pts(bare)}, ten with one other card {pts(two)}).")
    return ""


def make():
    tests = []

    def add(id_, saying, question, first, second, side, **kw):
        tests.append({"id": id_, "saying": saying, "question": question, "first": first, "second": second,
                      "winRateOf": side, **kw})

    add("suit-length", "freunde-kurz",
        "Opening lead against a suit game: longest or shortest side suit? (Defender with a side suit of three or more and one of "
        "one or two cards; within the suit the simulated player picks the card.)",
        "longest side suit", "shortest side suit", "defenders",
        **block("x_suitlead.csv", "defenders", (4, 5), (NEXT, LAST)))
    add("trump-lead", None,
        "Opening lead against a suit game: trump or a side suit?", "trump", "side suit", "defenders",
        **block("x_trumplead.csv", "defenders", (4, 5), (
            NEXT, LAST,
            ("declarer has 4 or 5 trumps", lambda a: a[:, 3] <= 5),
            ("declarer has 6 trumps", lambda a: a[:, 3] == 6),
            ("declarer has 7 or more trumps", lambda a: a[:, 3] >= 7),
            ("leader holds 4 or more trumps", lambda a: a[:, 2] >= 4))))
    tests.append({"id": "card-lead", "saying": "neun-aufmachen",
                  "question": "Opening lead against a suit game by kind of card. Effect on the defenders' chance to win compared with a dud "
                  "from a suit of three or more cards, on the same deals.", "winRateOf": "defenders", **card_lead()})
    add("draw-trumps", "trumpf-seele",
        "Declarer in forehand with at least one side ace: trump first or a side ace first? (First card only, free play afterwards.)",
        "trump", "side ace", "declarer", counterSaying="doerfer",
        **block("x_drawing.csv", "declarer", (4, 5), (
            ("5 trumps", lambda a: a[:, 1] == 5), ("6 trumps", lambda a: a[:, 1] == 6),
            ("7 or more trumps", lambda a: a[:, 1] >= 7),
            ("holds the two black jacks", lambda a: (a[:, 2].astype(int) & 12) == 12),
            ("holds no black jack", lambda a: (a[:, 2].astype(int) & 12) == 0),
            ("one side ace", lambda a: a[:, 3] == 1), ("two or three side aces", lambda a: a[:, 3] >= 2))))
    add("grand-aces", "grand-aesse",
        "Opening lead against a Grand by a defender who holds an ace: the ace or something else?",
        "ace", "another side card", "defenders",
        **block("x_grandlead.csv", "defenders", (3, 4), (
            NEXT, LAST, ("holds one ace", lambda a: a[:, 2] == 1), ("holds two or more aces", lambda a: a[:, 2] >= 2))))
    add("leave-suit", "ass-und-zehn",
        "Defender on lead during the play, ace and ten of one of his suits are gone, he also has a suit where they are not: go on with "
        "the dead suit or switch?", "go on", "switch", "defenders",
        **block("x_leave.csv", "defenders", (4, 5), (
            ("declarer known to be out of the suit", lambda a: a[:, 2] == 1),
            ("declarer not known to be out of it", lambda a: a[:, 2] == 0),
            ("trick 2 to 4", lambda a: a[:, 1] <= 4), ("trick 5 or later", lambda a: a[:, 1] >= 5))))
    add("void", None,
        "Discard in a suit game: both cards of a two-card side suit without the ace, or one card each from two suits that then keep at "
        "least one card? (The best discard of either kind.)", "empty a suit", "two single cards", "declarer",
        **block("x_void.csv", "declarer", (5, 6)))
    add("ten", None,
        "Discard in a suit game with a ten that is bare or has one small companion and no ace: ten into the skat or keep it? (The best "
        "discard of either kind.)", "ten into the skat", "keep the ten", "declarer",
        **block("x_ten.csv", "declarer", (5, 6), (
            ("bare ten", lambda a: a[:, 2] == 1), ("ten with one other card", lambda a: a[:, 2] == 2))))
    if tests[0].get("openCards"):
        short_suit_groups(tests[0])
    tests = [t for t in tests if t.get("played") or t.get("openCards")]
    for t in tests:
        t["reading"] = reading(t)
    n = sum(t.get("played", {}).get("n", 0) or t.get("played", {}).get("all", {}).get("n", 0) for t in tests)
    out = {
        "about": about(
            "Two ways to play on the same deal, everything else equal. diff is the first way minus the second in win rate of "
            "the side named in winRateOf, se its standard error, decided the share of deals in which it made a difference. "
            + SELECT + " played: " + PLAYED + " openCards: " + OPENED, n,
            CAVEAT + " 'no measurable difference' means smaller than two standard errors, not proven zero."),
        "tests": tests,
    }
    write("sayings.json", out)
    return out
