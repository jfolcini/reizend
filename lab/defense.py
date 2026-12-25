"""Turns the lines of bin/defense into data/lab/defense.json: what one card of a defender is worth, rule by rule.

python3 lab/defense.py lab/out/defense.csv
"""

import math
import sys
from collections import defaultdict
from collections.abc import Callable, Iterable
from pathlib import Path
from typing import NamedTuple

import numpy as np

from cards import Bools, Floats, Ints
from output import Row, about, r3, write

# ---- the lines ------------------------------------------------------------------------------------------------------

# Columns of a run: its first deal, the number of deals, how many of them were played to the end.
RUN_DEALS, RUN_PLAYED = 1, 2
# Columns of a comparison: the deal, the trick, 1 if the declarer plays next, four facts, the defenders' points with the
# first and with the second way to play, and who won if the deal was played to the end (-1: it was not).
TRICK, SEAT, FACT = 1, 2, 3
POINTS, WON = 7, 9
# Columns of an opening lead: the deal, 1 if the declarer plays next, trumps of the leader and of the declarer; then
# points and "won" in turn for every kind of card.
LEAD_SEAT, LEAD_TRUMPS, LEAD_HIS_TRUMPS, LEAD_KINDS = 1, 2, 3, 4


class Lines(NamedTuple):
    runs: Ints
    leads: Ints
    rules: dict[str, Ints]


def read(path: Path) -> Lines:
    found: dict[str, list[list[int]]] = defaultdict(list)
    for line in path.read_text().splitlines():
        name, *rest = line.split(",")
        found[name].append([int(x) for x in rest])
    runs, leads = np.array(found.pop("run")), np.array(found.pop("lead"))
    if len({first for first, *_ in runs}) < len(runs):
        raise ValueError("Some deals are in the file twice.")
    rules = {name: np.array([r if len(r) > WON else [*r, -1, -1] for r in rows]) for name, rows in found.items()}
    return Lines(runs, leads, rules)


# ---- which positions ------------------------------------------------------------------------------------------------


class Group(NamedTuple):
    name: str
    test: Callable[[Ints], Bools]


def fact(name: str, column: int, *values: int) -> Group:
    return Group(name, lambda r: np.isin(r[:, FACT + column], values))


def both(name: str, *groups: Group) -> Group:
    return Group(name, lambda r: np.logical_and.reduce([g.test(r) for g in groups]))


def tricks(name: str, first: int, last: int) -> Group:
    return Group(name, lambda r: (r[:, TRICK] >= first) & (r[:, TRICK] <= last))


NEXT = Group("he plays next", lambda r: r[:, SEAT] == 1)
LAST = Group("he plays last", lambda r: r[:, SEAT] == 0)
SEATS = (NEXT, LAST)
PARTNER_OUT, PARTNER_NOT = fact("", 0, 1), fact("", 0, 0)
KING, QUEEN = fact("", 0, 1), fact("queen", 0, 0)
WITH_TEN, WITHOUT_TEN = fact("", 1, 1), fact("", 1, 0)
SEAT_AND_PARTNER = (
    *SEATS,
    both("he plays last, partner out of the suit too", LAST, PARTNER_OUT),
    both("he plays last, partner not known to be out", LAST, PARTNER_NOT),
    both("he plays next, partner out of the suit too", NEXT, PARTNER_OUT),
    both("he plays next, partner not known to be out", NEXT, PARTNER_NOT),
)
BY_TRICK = (tricks("trick 1", 1, 1), tricks("trick 2", 2, 2), tricks("trick 3 or later", 3, 10))


# ---- the rules ------------------------------------------------------------------------------------------------------


class Rule(NamedTuple):
    id: str
    question: str
    first: str
    second: str
    groups: tuple[Group, ...] = ()


RULES = (
    Rule(
        "dead",
        "Side suit the declarer is out of, ace and ten gone: that suit again, or one he may still have?",
        "that suit again",
        "another suit",
        SEAT_AND_PARTNER,
    ),
    Rule(
        "void",
        "Any side suit the declarer is out of: that suit, or one he may still have?",
        "that suit",
        "another suit",
        (
            *SEAT_AND_PARTNER,
            *(both(f"he plays next, {n} trumps in the leader's hand", NEXT, fact("", 1, n)) for n in range(5)),
        ),
    ),
    Rule(
        "ruff",
        "Side suit the partner is out of and the declarer is not known to be out of: that suit, or another?",
        "the suit the partner can trump",
        "another suit",
        SEATS,
    ),
    Rule(
        "return",
        "Side suit the partner has led, or one that nobody has touched?",
        "the partner's suit",
        "a new suit",
        SEATS,
    ),
    Rule("third", "The declarer threw suit B on suit A: suit C, or something else?", "suit C", "another suit", SEATS),
    Rule(
        "ace",
        "Ace in a suit nobody has touched, or a card of another suit the declarer may still have?",
        "the ace",
        "another suit",
        (
            *SEATS,
            *BY_TRICK,
            fact("ace alone", 0, 1),
            *(fact(f"{n} cards in the suit", 0, n) for n in range(2, 6)),
            fact("the declarer really is out of the suit", 1, 1),
            fact("the declarer still has some", 1, 0),
        ),
    ),
    Rule(
        "ace-low",
        "Suit with the ace: a small card, or the ace?",
        "small",
        "the ace",
        (*SEATS, *(fact(f"{n} cards in the suit", 0, n) for n in range(2, 6))),
    ),
    Rule(
        "picture",
        "Suit without the ace, with a king or queen and small cards: the picture, or a small one?",
        "the picture",
        "small",
        (
            both("king with the ten", KING, WITH_TEN),
            both("king with the ten, he plays next", KING, WITH_TEN, NEXT),
            both("king with the ten, he plays last", KING, WITH_TEN, LAST),
            both("king without the ten", KING, WITHOUT_TEN),
            QUEEN,
            both("queen, he plays next", QUEEN, NEXT),
            both("queen, he plays last", QUEEN, LAST),
        ),
    ),
    Rule(
        "quiet",
        "Small card from a suit of nothing but small cards, or from a suit with something to lose?",
        "nothing but small cards",
        "something to lose",
        (*SEATS, fact("single card", 0, 1), fact("two or three cards", 0, 2, 3)),
    ),
    Rule(
        "ten-small",
        "The small card beside a ten whose ace is out, or another suit?",
        "the small card",
        "another suit",
        SEATS,
    ),
    Rule(
        "boss-ten",
        "Trick that is safe: a ten whose ace is gone, or a smaller card?",
        "the ten",
        "a smaller card",
        (
            fact("the declarer led that suit", 0, 1),
            fact("the partner led that suit", 0, 2),
            fact("the declarer is out of the suit", 0, 3),
            fact("he may still have some", 0, 0),
        ),
    ),
    Rule(
        "bare-ten", "Trick that is safe: a bare ten whose ace is out, or a smaller card?", "the ten", "a smaller card"
    ),
    Rule("ten-or-ace", "Trick that is safe: a bare ten whose ace is out, or an ace?", "the ten", "the ace"),
    Rule(
        "lone-ace",
        "Trick that is safe: an ace without its ten, or a smaller card?",
        "the ace",
        "a smaller card",
        (fact("the declarer is out of the suit", 0, 1), fact("he may still have some", 0, 0)),
    ),
    Rule(
        "guard",
        "His trick, you cannot follow: the small card beside an ace or ten that can still be caught, or another one?",
        "the guard",
        "another card",
        (fact("beside the ace, the ten is out", 0, 1), fact("beside the ten, the ace is out", 0, 0)),
    ),
    Rule(
        "clear",
        "His trick, you cannot follow: the last small card of a suit, or one from a longer suit?",
        "the last one",
        "from a longer suit",
    ),
    Rule("over", "He led a side suit, you play second and can beat him: do it, or not?", "beat him", "stay under"),
    Rule(
        "enough",
        "Second seat, more than one card beats him: a lower one, or the highest of the suit?",
        "a lower one",
        "the highest",
        (fact("the highest is the ace", 0, 1),),
    ),
    Rule(
        "with-points",
        "Second seat, a picture and a small card both beat him: the picture, or the small one?",
        "the picture",
        "the small one",
    ),
    Rule(
        "jack",
        "He led a small card, you have none of the suit: a jack on it, or leave it to the partner?",
        "the jack",
        "leave it",
    ),
    Rule(
        "advance",
        "He leads, you have none of the suit, the partner still plays: a full in advance, or a small card?",
        "a full",
        "a small card",
        (
            fact("he led a small card", 0, 0),
            fact("he led a picture", 0, 3, 4),
            fact("he led an ace or a ten", 0, 10, 11),
        ),
    ),
    Rule(
        "not-yet",
        "The partner leads, the declarer plays last: a full already now, or something smaller?",
        "a full",
        "something smaller",
        (fact("the partner's card is the highest of its suit", 0, 1), fact("it is not", 0, 0)),
    ),
)

# ---- both ways on the same deals ------------------------------------------------------------------------------------

# A group with fewer positions says nothing.
ENOUGH = 100
# Who won, for both ways to play, as 0 and 1.
type Result = Callable[[Ints], tuple[Floats, Floats]]


def open_cards(r: Ints) -> tuple[Floats, Floats]:
    return (r[:, POINTS] >= 60).astype(float), (r[:, POINTS + 1] >= 60).astype(float)


def to_the_end(r: Ints) -> tuple[Floats, Floats]:
    return r[:, WON].astype(float), r[:, WON + 1].astype(float)


def compare(a: Floats, b: Floats) -> Row:
    """Win rates of the defenders with the one card and with the other, and the difference."""
    d = a - b
    return {
        "first": r3(a.mean()),
        "second": r3(b.mean()),
        "diff": r3(d.mean()),
        "se": r3(d.std(ddof=1) / math.sqrt(len(d))),
        "n": len(d),
        "decided": r3((d != 0).mean()),
    }


def compared(r: Ints, groups: Iterable[Group], result: Result) -> Row:
    """All positions, and the groups that are large enough."""
    parts = [
        {"group": g.name, **compare(*result(r[g.test(r)]))} for g in groups if np.count_nonzero(g.test(r)) >= ENOUGH
    ]
    return {**compare(*result(r)), **({"groups": parts} if parts else {})}


def test_of(rule: Rule, r: Ints) -> Row:
    done = r[r[:, WON] >= 0]
    return {
        "id": rule.id,
        "question": rule.question,
        "first": rule.first,
        "second": rule.second,
        "winRateOf": "defenders",
        "openCards": compared(r, rule.groups, open_cards),
        **({"played": compared(done, rule.groups, to_the_end)} if len(done) else {}),
    }


# ---- first cards ----------------------------------------------------------------------------------------------------

LONG = "small from a long suit"
# What the lesson calls a first card, and the kinds of bin/defense that belong to it, by number.
ROWS: dict[str, tuple[int, ...]] = {
    "single card": (0, 1, 2, 3),
    "ace from two": (4,),
    "ace from three or four": (5,),
    "ace from five or more": (6,),
    "king with the ten": (7,),
    "king or queen": (8, 9),
    LONG: (10, 11, 13),
    "small from two": (12,),
    "small beside an ace or a ten": (14, 15),
    "small with five or more and the ace": (16,),
    "ten without the ace": (17,),
    "trump": (18,),
}


def by_row(have: Bools, won: Floats) -> tuple[list[str], Bools, Floats]:
    """The rows with enough deals; which deal has a card for which row; what that card won, or several on average."""
    member = {name: have[:, list(kinds)] for name, kinds in ROWS.items()}
    names = [name for name, m in member.items() if np.count_nonzero(m.any(1)) >= ENOUGH]
    held = np.array([member[name].any(1) for name in names]).T
    rate = np.array(
        [
            np.where(member[name], won[:, list(ROWS[name])], 0).sum(1) / np.maximum(member[name].sum(1), 1)
            for name in names
        ]
    ).T
    # one card alone cannot be compared with anything
    useful = held.sum(1) > 1
    return names, held[useful], rate[useful]


def first_cards(have: Bools, won: Floats) -> Row | None:
    """Every kind of first card against a small one from a long suit, on the same deals: least squares with one level
    per deal. The standard errors allow for deals that differ in how much hangs on the first card."""
    names, held, rate = by_row(have, won)
    if LONG not in names:
        return None
    n = held.sum(1, keepdims=True)
    y = np.where(held, rate - (rate * held).sum(1, keepdims=True) / n, 0)
    x = held[:, :, None] * np.eye(len(names))[None]
    x = np.where(held[:, :, None], x - x.sum(1, keepdims=True) / n[:, :, None], 0)
    others = [k for k, name in enumerate(names) if name != LONG]
    a = x[:, :, others]
    normal = np.einsum("nij,nik->jk", a, a)
    effect = np.linalg.solve(normal, np.einsum("nij,ni->j", a, y))
    score = np.einsum("nij,ni->nj", a, y - np.einsum("nij,j->ni", a, effect))
    spread = np.linalg.solve(normal, np.linalg.solve(normal, score.T @ score).T)
    found: dict[int, tuple[float | None, float | None]] = {
        k: (r3(effect[i]), r3(math.sqrt(spread[i, i]))) for i, k in enumerate(others)
    }
    leads: list[Row] = []
    for k, name in enumerate(names):
        diff, se = found.get(k, (0.0, None))
        leads.append({"lead": name, "diff": diff, "se": se, "n": int(held[:, k].sum())})
    return {"n": len(held), "leads": sorted(leads, key=lambda row: -row["diff"])}


def leads_by_seat(leads: Ints) -> Row:
    points, won = leads[:, LEAD_KINDS::2], leads[:, LEAD_KINDS + 1 :: 2]
    groups: dict[str, Bools] = {
        "all": leads[:, LEAD_SEAT] >= 0,
        NEXT.name: leads[:, LEAD_SEAT] == 1,
        LAST.name: leads[:, LEAD_SEAT] == 0,
        "four or more trumps in the leader's hand": leads[:, LEAD_TRUMPS] >= 4,
        "the declarer has four or five trumps": leads[:, LEAD_HIS_TRUMPS] <= 5,
    }

    def by_group(have: Bools, win: Floats) -> Row:
        """The groups with enough deals to say something."""
        found = {name: first_cards(have[g], win[g]) for name, g in groups.items()}
        return {name: row for name, row in found.items() if row}

    return {
        "openCards": by_group(points >= 0, (points >= 60).astype(float)),
        "played": by_group(won >= 0, won.astype(float)),
    }


def out_of_the_ace_suit(ace: Ints) -> Row:
    """How often the declarer has none of the suit in which the defender on lead holds the ace."""

    def share(name: str, r: Ints) -> Row:
        p = float(r[:, FACT + 1].mean())
        return {"group": name, "out": r3(p), "se": r3(math.sqrt(p * (1 - p) / len(r))), "n": len(r)}

    first, few = ace[:, TRICK] == 1, ace[:, FACT] <= 3
    return {
        "firstTrick": [
            share(f"{n} cards with the ace" if n > 1 else "ace alone", ace[first & (ace[:, FACT] == n)])
            for n in range(1, 6)
        ],
        "upToThreeCards": [share(g.name, ace[few & g.test(ace)]) for g in BY_TRICK],
    }


# ---- the file -------------------------------------------------------------------------------------------------------

METHOD = (
    "Suit games people would play, dealt at random and played by three sampling players who do not see each other's "
    "cards. Whenever a defender is to move and a rule has something to say, his cards fall into two groups, and the "
    "same player, who sees his own hand only, names the card he would play from either. openCards: both cards judged "
    "on the real deal, everybody sees everything afterwards. played: the players play the deal to the end after each "
    "of the two. Every deal counts once per rule, at the first position that fits; for 'dead' and 'void' every "
    "position is judged with the declarer in both seats. firstCards: the opening lead by kind of card, against a small "
    "card from a suit of three or more without the ace, on the same deals."
)


def main(path: Path) -> None:
    runs, leads, rules = read(path)
    write(
        "defense.json",
        {
            "about": {**about(METHOD, int(runs[:, RUN_DEALS].sum())), "played": int(runs[:, RUN_PLAYED].sum())},
            "firstCards": leads_by_seat(leads),
            "declarerOutOfTheAceSuit": out_of_the_ace_suit(rules["ace"]),
            "tests": [test_of(rule, rules[rule.id]) for rule in RULES],
        },
    )


if __name__ == "__main__":
    main(Path(sys.argv[1]))
