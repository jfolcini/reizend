"""data/lab/sayings.json: does the maxim show up in the simulation?"""

import math
from collections.abc import Callable, Sequence
from typing import Any, Literal, NamedTuple

import numpy as np

from cards import Bools, Floats, Ints
from output import CAVEAT, OPENED, PLAYED, Row, about, more, numbers, points, r3, rows, write

SELECT = (
    "Deals: random twelve cards for the declarer, best discard and best suit according to the fitted evaluator, "
    "estimated chance to win between 55% and 98% (by an earlier version of it that was some points too optimistic; the "
    "declarer won about two thirds of these games), so the kind of game people really play."
)

Side = Literal["defenders", "declarer"]
# How the programs call the two ways to finish a deal, and what they are called in the file.
METHODS = (("play", "played"), ("open", "openCards"))
# A name for some of the deals, and which ones they are.
type Group = tuple[str, Callable[[Floats], Bools]]


def results(name: str, mode: str) -> Floats:
    """Rows of an experiment as numbers. The first two columns are words, so column 0 is the number of the deal."""
    return numbers(name, keep=lambda r: r[1] == mode, skip=2)


def pair(first: Floats, second: Floats, side: Side) -> Row | None:
    """Win rates of two alternatives on the same deals and their difference, for the defenders or the declarer.
    The columns hold 1 where the declarer won."""
    a, b = (1 - first, 1 - second) if side == "defenders" else (first, second)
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


def verdict(p: Row) -> str:
    """How sure is the sign of the difference?"""
    if not p["se"]:
        return "no data"
    z = p["diff"] / p["se"]
    if abs(z) < 2:
        return "no measurable difference"
    return ("first better" if z > 0 else "second better") + ("" if abs(z) >= 3 else " (weak evidence)")


class Experiment(NamedTuple):
    """Two ways to play the same deals, from a file that exp has written."""

    id: str
    saying: str | None
    question: str
    first: str
    second: str
    side: Side
    file: str
    columns: tuple[int, int]
    groups: Sequence[Group] = ()
    counter: str | None = None


NEXT: Group = ("declarer plays next (middlehand)", lambda a: a[:, 1] == 2)
LAST: Group = ("partner plays next, declarer last (rearhand)", lambda a: a[:, 1] == 1)

EXPERIMENTS = (
    Experiment(
        "suit-length",
        "freunde-kurz",
        "Opening lead against a suit game: longest or shortest side suit? (Defender with a side suit of three or more "
        "and one of one or two cards; within the suit the simulated player picks the card.)",
        "longest side suit",
        "shortest side suit",
        "defenders",
        "x_suitlead.csv",
        (4, 5),
        (NEXT, LAST),
    ),
    Experiment(
        "trump-lead",
        None,
        "Opening lead against a suit game: trump or a side suit?",
        "trump",
        "side suit",
        "defenders",
        "x_trumplead.csv",
        (4, 5),
        (
            NEXT,
            LAST,
            ("declarer has 4 or 5 trumps", lambda a: a[:, 3] <= 5),
            ("declarer has 6 trumps", lambda a: a[:, 3] == 6),
            ("declarer has 7 or more trumps", lambda a: a[:, 3] >= 7),
            ("leader holds 4 or more trumps", lambda a: a[:, 2] >= 4),
        ),
    ),
    Experiment(
        "draw-trumps",
        "trumpf-seele",
        "Declarer in forehand with at least one side ace: trump first or a side ace first? (First card only, free play "
        "afterwards.)",
        "trump",
        "side ace",
        "declarer",
        "x_drawing.csv",
        (4, 5),
        (
            ("5 trumps", lambda a: a[:, 1] == 5),
            ("6 trumps", lambda a: a[:, 1] == 6),
            ("7 or more trumps", lambda a: a[:, 1] >= 7),
            ("holds the two black jacks", lambda a: (a[:, 2].astype(int) & 12) == 12),
            ("holds no black jack", lambda a: (a[:, 2].astype(int) & 12) == 0),
            ("one side ace", lambda a: a[:, 3] == 1),
            ("two or three side aces", lambda a: a[:, 3] >= 2),
        ),
        counter="doerfer",
    ),
    Experiment(
        "grand-aces",
        "grand-aesse",
        "Opening lead against a Grand by a defender who holds an ace: the ace or something else?",
        "ace",
        "another side card",
        "defenders",
        "x_grandlead.csv",
        (3, 4),
        (
            NEXT,
            LAST,
            ("holds one ace", lambda a: a[:, 2] == 1),
            ("holds two or more aces", lambda a: a[:, 2] >= 2),
        ),
    ),
    Experiment(
        "leave-suit",
        "ass-und-zehn",
        "Defender on lead during the play, ace and ten of one of his suits are gone, he also has a suit where they are "
        "not: go on with the dead suit or switch?",
        "go on",
        "switch",
        "defenders",
        "x_leave.csv",
        (4, 5),
        (
            ("declarer known to be out of the suit", lambda a: a[:, 2] == 1),
            ("declarer not known to be out of it", lambda a: a[:, 2] == 0),
            ("trick 2 to 4", lambda a: a[:, 1] <= 4),
            ("trick 5 or later", lambda a: a[:, 1] >= 5),
        ),
    ),
    Experiment(
        "void",
        None,
        "Discard in a suit game: both cards of a two-card side suit without the ace, or one card each from two suits "
        "that then keep at least one card? (The best discard of either kind.)",
        "empty a suit",
        "two single cards",
        "declarer",
        "x_void.csv",
        (5, 6),
    ),
    Experiment(
        "ten",
        None,
        "Discard in a suit game with a ten that is bare or has one small companion and no ace: ten into the skat or "
        "keep it? (The best discard of either kind.)",
        "ten into the skat",
        "keep the ten",
        "declarer",
        "x_ten.csv",
        (5, 6),
        (
            ("bare ten", lambda a: a[:, 2] == 1),
            ("ten with one other card", lambda a: a[:, 2] == 2),
        ),
    ),
)


def compare(x: Experiment) -> Row:
    """The test with its result by both methods, overall and by group."""
    out: Row = {
        "id": x.id,
        "saying": x.saying,
        "question": x.question,
        "first": x.first,
        "second": x.second,
        "winRateOf": x.side,
    }
    if x.counter:
        out["counterSaying"] = x.counter
    for mode, label in METHODS:
        a = results(x.file, mode)
        if len(a) == 0:
            continue
        first, second = (a[:, c] for c in x.columns)
        p = pair(first, second, x.side)
        if p is None:
            continue
        out[label] = {**p, "verdict": verdict(p)}
        parts = []
        for name, among in x.groups:
            k = among(a)
            q = pair(first[k], second[k], x.side)
            if q and q["n"] >= 40:
                parts.append({"group": name, **q, "verdict": verdict(q)})
        if parts:
            out[label]["groups"] = parts
    return out


def split_by_short_suit(test: Row) -> None:
    """Splits the open-card part of suit-length by what the short suit holds (exp suitlead --dry 1)."""
    held = {int(r[2]): int(r[4]) for r in rows("h_suitlead.csv") if r[1] == "open"}
    a = results("x_suitlead.csv", "open")
    if not held or len(a) == 0:
        return
    short: Ints = np.array([held.get(int(deal), -1) for deal in a[:, 0]])
    ten = (short >> 5 & 1 == 1) & (short >> 6 & 1 == 0)
    for name, k in (
        ("short suit holds a ten without the ace", (short >= 0) & ten),
        ("short suit holds no such ten", (short >= 0) & ~ten),
    ):
        q = pair(a[k, 4], a[k, 5], "defenders")
        if q:
            test["openCards"].setdefault("groups", []).append({"group": name, **q, "verdict": verdict(q)})


# ---- six kinds of opening leads -----------------------------------------------------------------------------------

LEADS = (
    "ace",
    "ten without the ace",
    "king or queen",
    "dud from three or more cards",
    "dud from a doubleton",
    "singleton (not an ace)",
)
# The lead all others are compared with.
DUD = 3


def lead_effects(b: Floats) -> Row:
    """Pairwise comparisons of the six kinds of leads -> one number per kind, relative to a dud from length."""
    won = 1 - b[:, 2:8]
    have = b[:, 2:8] >= 0
    # within-deal least squares: result = deal + kind; solved with deal means removed
    n = have.sum(1, keepdims=True)
    y = np.where(have, won - np.where(have, won, 0).sum(1, keepdims=True) / n, 0)
    X = np.where(have, 1.0, 0.0)[:, :, None] * np.eye(6)[None]
    X = np.where(have[:, :, None], X - X.sum(1, keepdims=True) / n[:, :, None], 0)
    kinds = [k for k in range(6) if k != DUD and have[:, k].sum() >= 25]
    A = X[:, :, kinds]
    G = np.einsum("nij,nik->jk", A, A)
    beta = np.linalg.solve(G, np.einsum("nij,ni->j", A, y))
    rest = y - np.einsum("nij,j->ni", A, beta)
    s = np.einsum("nij,ni->nj", A, rest)
    V = np.linalg.solve(G, np.linalg.solve(G, s.T @ s).T)
    leads: list[Row] = [{"lead": LEADS[DUD], "diff": 0.0, "se": None, "n": int(have[:, DUD].sum())}]
    for i, k in enumerate(kinds):
        leads.append({"lead": LEADS[k], "diff": r3(beta[i]), "se": r3(math.sqrt(V[i, i])), "n": int(have[:, k].sum())})
    return {"n": len(b), "leads": sorted(leads, key=lambda r: -r["diff"])}


def card_lead() -> Row:
    out: Row = {
        "id": "card-lead",
        "saying": "neun-aufmachen",
        "question": "Opening lead against a suit game by kind of card. Effect on the defenders' chance to win compared "
        "with a dud from a suit of three or more cards, on the same deals.",
        "winRateOf": "defenders",
    }
    groups: tuple[Group, ...] = (
        ("all", lambda a: a[:, 1] > 0),
        ("declarerNext", NEXT[1]),
        ("declarerLast", LAST[1]),
    )
    for mode, label in METHODS:
        a = results("x_cardlead.csv", mode)
        if len(a) > 0:
            out[label] = {name: lead_effects(a[among(a)]) for name, among in groups}
    return out


# ---- the conclusions in words, with the numbers of the current data -----------------------------------------------


def group(t: Row, mode: str, start: str) -> Row:
    return next(g for g in t[mode]["groups"] if g["group"].startswith(start))


def read_suit_length(t: Row) -> str:
    declarer, partner = group(t, "played", "declarer plays next"), group(t, "played", "partner plays next")
    return (
        f"Long against short: {points(declarer)} when the declarer plays next, {points(partner)} when partner does, "
        "played out. The pattern would fit the saying, but it is well within chance: no measurable difference between "
        "the seats. With open cards the long suit is better in both seats by about three points, more so when the "
        "short suit holds a bare or badly guarded ten."
    )


def read_trump_lead(t: Row) -> str:
    few = group(t, "openCards", "declarer has 4 or 5")
    return (
        f"A trump lead costs the defenders: {points(t['played'])} against the best side suit when played out, "
        f"{points(t['openCards'])} with open cards. Even against a declarer with only four or five trumps it is worse "
        f"on average ({points(few)} with open cards)."
    )


def read_card_lead(t: Row) -> str:
    leads = {r["lead"]: points(r) for r in t["openCards"]["all"]["leads"] if r["se"] is not None}
    ace, ten, picture, _, doubleton, single = (leads.get(name, "") for name in LEADS)
    return (
        f"Compared with a dud from a long suit, with open cards: ace {ace}, singleton {single}, king or queen "
        f"{picture}, dud from a doubleton {doubleton}, ten without its ace {ten}. So a singleton or an ace is the best "
        "opening and an unprotected ten the worst. The played deals point the same way for ace and singleton, but with "
        "standard errors of 5 to 7 points they prove nothing on their own. The test does not tell a nine from a seven "
        "or an eight: it backs the saying about the nine only in the sense that small cards are weak openings."
    )


def read_draw_trumps(t: Row) -> str:
    five, two = group(t, "openCards", "5 trumps"), group(t, "openCards", "two or three side aces")
    return (
        f"The saying holds. Trump first wins {more(t['played'])} when played out and {more(t['openCards'])} with open "
        f"cards, and it is no worse with only five trumps ({points(five)}). With two or three side aces the order "
        f"makes no measurable difference ({points(two)})."
    )


def read_grand_aces(t: Row) -> str:
    p = t["played"]
    return (
        f"Played out, the ace against the best other card: {points(p)}, {p['verdict']}. If everybody could see the "
        f"cards, another lead would be better by {-100 * t['openCards']['diff']:.0f} points, because the defenders "
        "would know where partner's strength lies. At the table they do not, and there the ace costs nothing "
        "measurable."
    )


def read_leave_suit(t: Row) -> str:
    p = t["played"]
    said = (
        f"Going on with the dead suit against switching: {points(p)} for the defenders. That leans the way of the "
        "saying"
    )
    if "measurable" not in p["verdict"]:
        return f"{said} and is measurable."
    early = points(group(t, "played", "trick 2 to 4"))
    return (
        f"{said}, but it stays just within two standard errors: no measurable difference. In tricks 2 to 4 the gap is "
        f"{early}, later there is none; as one subgroup among four that is a hint, not a finding."
    )


def read_void(t: Row) -> str:
    p = t["played"]
    unsure = ": no measurable difference at this number of deals." if "measurable" in p["verdict"] else "."
    return (
        "With open cards emptying a suit is clearly better than putting away two single cards "
        f"({more(t['openCards'])} wins). Played out the difference is {points(p)}{unsure}"
    )


def read_ten(t: Row) -> str:
    bare, two = group(t, "openCards", "bare ten"), group(t, "openCards", "ten with one")
    return (
        f"The badly guarded ten belongs in the skat: {more(t['played'])} wins than keeping it when played out, "
        f"{more(t['openCards'])} with open cards (bare ten {points(bare)}, ten with one other card {points(two)})."
    )


READINGS: dict[str, Callable[[Row], str]] = {
    "suit-length": read_suit_length,
    "trump-lead": read_trump_lead,
    "card-lead": read_card_lead,
    "draw-trumps": read_draw_trumps,
    "grand-aces": read_grand_aces,
    "leave-suit": read_leave_suit,
    "void": read_void,
    "ten": read_ten,
}


def reading(t: Row) -> str:
    """Nothing, as long as one of the two methods is missing. Leaving a suit was only played out."""
    complete = "played" in t and ("openCards" in t or t["id"] == "leave-suit")
    return READINGS[t["id"]](t) if complete else ""


def games(t: Row) -> int:
    """Number of deals that were played out for this test."""
    played: dict[str, Any] = t.get("played", {})
    return int(played.get("n") or played.get("all", {}).get("n", 0))


def make() -> None:
    lengths, trump, *others = (compare(x) for x in EXPERIMENTS)
    if "openCards" in lengths:
        split_by_short_suit(lengths)
    tests = [t for t in (lengths, trump, card_lead(), *others) if "played" in t or "openCards" in t]
    for t in tests:
        t["reading"] = reading(t)
    write(
        "sayings.json",
        {
            "about": about(
                "Two ways to play on the same deal, everything else equal. diff is the first way minus the second in "
                "win rate of the side named in winRateOf, se its standard error, decided the share of deals in which "
                f"it made a difference. {SELECT} played: {PLAYED} openCards: {OPENED}",
                sum(map(games, tests)),
                f"{CAVEAT} 'no measurable difference' means smaller than two standard errors, not proven zero.",
            ),
            "tests": tests,
        },
    )
