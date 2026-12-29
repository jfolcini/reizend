"""Refreshes the result tables inside docs/lab.md from data/lab/*.json.

Text between <!-- lab:NAME --> and <!-- /lab --> is replaced; everything else in the file is written by hand."""

import json
import re
from collections.abc import Callable, Sequence

from output import DATA, ROOT, Row

DOC = ROOT.parent / "docs" / "lab.md"


def data(name: str) -> Row:
    found: Row = json.loads((DATA / name).read_text())
    return found


def pc(x: float | None, digits: int = 0) -> str:
    return "-" if x is None else f"{100 * x:.{digits}f}"


def pm(c: Row | None, digits: int = 0) -> str:
    """Win rate with its error; nothing for a cell without games."""
    return f"{pc(c['win'], digits)} ± {pc(c['se'], 1)}" if c else ""


def table(head: Sequence[object], body: Sequence[Sequence[object]]) -> str:
    def line(cells: Sequence[object]) -> str:
        return "| " + " | ".join(str(x) for x in cells) + " |"

    return "\n".join([line(head), "|" + "---|" * len(head), *(line(r) for r in body)])


def find(rows: list[Row], **wanted: object) -> Row | None:
    """The row with these values."""
    return next((r for r in rows if all(r[k] == v for k, v in wanted.items())), None)


def hands_suit() -> str:
    h = data("hands.json")["suit"]
    body = []
    for t in range(4, 10):
        every = find(h["byTrumps"], trumps=t) or {}
        cells = [pm(find(h["byTrumpsAndAces"], trumps=t, aces=a)) for a in range(4)]
        body.append([t, *cells, pm(every), every["n"]])
    return table(["dealt trumps", "no side ace", "1 ace", "2 aces", "3 aces", "all hands", "deals"], body)


def hands_after() -> str:
    h = data("hands.json")["suit"]["afterSkat"]
    trumps = sorted({c["trumps"] for c in h})
    body = [[t, *(pm(find(h, trumps=t, aces=a)) for a in range(4))] for t in trumps]
    return table(["trumps after discarding", "no side ace", "1 ace", "2 aces", "3 aces"], body)


def hands_jacks() -> str:
    h = data("hands.json")["suit"]["byJacks"]
    keys = ("with2", "with1", "without1", "without2")
    body = [[t, *(pm(find(h, trumps=t, jacks=k)) for k in keys)] for t in (5, 6, 7)]
    return table(["dealt trumps", "♣J and ♠J", "♣J, not ♠J", "♠J, not ♣J", "neither"], body)


def hands_grand() -> str:
    h = data("hands.json")["grand"]
    body = [
        [seat, j, *(pm(find(h, jacks=j, aces=a, forehand=fore)) for a in range(5))]
        for fore, seat in ((True, "forehand"), (False, "not on lead"))
        for j in range(1, 5)
    ]
    return table(["seat", "jacks", "no ace", "1 ace", "2 aces", "3 aces", "4 aces"], body)


def handcount() -> str:
    h = data("handcount.json")

    def exactly(rows: list[Row]) -> list[list[object]]:
        return [[f"{'≥ ' if c['orMore'] else ''}{c['count']:g}", pm(c), pc(c["share"], 1), c["n"]] for c in rows]

    return "\n\n".join(
        [
            table(["suit count", "win %", "share of hands %", "deals"], exactly(h["suit"])),
            table(
                ["from", "win %", "share of hands %"],
                [[f"{c['from']:g}", pm(c), pc(c["share"], 1)] for c in h["suitFrom"]],
            ),
            table(["Grand count", "win %", "share of hands %", "deals"], exactly(h["grand"])),
        ]
    )


def seats() -> str:
    s = data("seats.json")

    def share(c: Row, key: str) -> str:
        return f"{pc(c[key], 1)} ± {pc(c[f'{key}Se'], 1)}"

    places = ("forehand", "middlehand", "rearhand")
    equal = [pm(find(s["equalHands"]["seats"], seat=p), 1) for p in places]
    lead = ", ".join(
        f"{g['game']} {g['logOdds']:+.2f} ± {g['se']:.2f} log-odds ({g['n']:,} deals)"
        for g in s["leadWithOpenCards"]["games"]
    )
    return "\n\n".join(
        [
            table(
                ["seat", "win %", "share of games %", "share of lost games %"],
                [[c["seat"], pm(c, 1), share(c, "shareOfGames"), share(c, "shareOfLosses")] for c in s["seats"]],
            ),
            f"All games: {pm(s['overall'], 1)} % won; {pc(s['passedIn'], 1)} % of the deals were passed in.",
            table(
                ["game", "win %", "share of games %"],
                [[c["game"], pm(c, 1), pc(c["shareOfGames"], 1)] for c in s["games"]],
            ),
            table(["five or six dealt trumps, same mix of hands", *places], [["played, win %", *equal]]),
            f"Lead with open cards: {lead}.",
        ]
    )


def difference(c: Row) -> str:
    return f"{100 * c['diff']:+.1f} ± {pc(c['se'], 1)}"


def leads_table(t: Row) -> str:
    """Six kinds of leads by both methods, for all deals and by the seat of the declarer."""

    def cell(kind: str, mode: str, group: str) -> str:
        c = find(t[mode][group]["leads"], lead=kind) if mode in t else None
        if c is None:
            return ""
        return "0 (reference)" if c["se"] is None else difference(c)

    kinds = [c["lead"] for c in t["openCards"]["all"]["leads"]]
    cells = [(mode, group) for mode in ("played", "openCards") for group in ("all", "declarerNext", "declarerLast")]
    head = [
        "lead",
        "played: all",
        "declarer next",
        "declarer last",
        "open cards: all",
        "declarer next",
        "declarer last",
    ]
    return table(head, [[kind, *(cell(kind, *c) for c in cells)] for kind in kinds])


def groups_of(x: Row) -> list[Row]:
    return [{**x, "group": "all"}, *x.get("groups", [])]


def pairs_table(t: Row) -> str:
    """Two ways to play by both methods, for all deals and by group."""
    body = [
        [name, g["group"], pc(g["first"], 1), pc(g["second"], 1), difference(g), g["n"], g["verdict"]]
        for mode, name in (("played", "played"), ("openCards", "open cards"))
        if mode in t
        for g in groups_of(t[mode])
    ]
    return table(["method", "deals", t["first"], t["second"], "difference", "n", "verdict"], body)


def sayings() -> str:
    return "\n\n".join(
        f"**{t['id']}** ({t['winRateOf']} win %). {t['question']}\n\n"
        f"{leads_table(t) if t['id'] == 'card-lead' else pairs_table(t)}\n\n{t['reading']}"
        for t in data("sayings.json")["tests"]
    )


def worth() -> str:
    w = data("worth.json")
    c = w["shortCount"]
    body = [
        [i["item"], f"{i['rule']:g}", f"{i['fitted']:.2f}" + ("" if i["se"] is None else f" ± {i['se']:.2f}")]
        for i in w["items"]
    ]
    return "\n\n".join(
        [
            table(["item", "club count", "simulation"], body),
            (
                f"A shorter count that follows from it ({c['rule']}): exactly 7 points win {pm(c['exactly7'])} %, 7½ "
                f"{pm(c['exactly7half'])} %, 7 and more {pm(c['from7'])} %. It ranks hands about as well as the club "
                f"count ({c['ranking']['shortCount']:.2f} against {c['ranking']['clubCount']:.2f}, measured on the "
                "deals it was fitted on). Our own fit, not a club rule."
            ),
            (
                "On the scale of the simulation (every trump one point) a hand has even chances at "
                f"{w['evenChancesAt']} points and wins two times out of three at {w['twoThirdsAt']}; around there one "
                f"more point is worth roughly {25 * w['logOddsPerPoint']:.0f} percentage points. {w['about']['n']} "
                "deals."
            ),
        ]
    )


def evaluator() -> str:
    e = data("evaluator.json")
    fits = [
        [r["model"], r["n"], pc(r["wins"]), *(f"{r[key]:.3f}" for key in ("logloss", "constant", "auc"))]
        for r in e["rows"]
    ]
    tenths = [[r["model"], *(f"{pc(guess)}→{pc(seen)}" for guess, seen in r["tenths"])] for r in e["rows"]]
    auction = [[r["model"], r["n"], pc(r["predicted"], 1), pm(r, 1)] for r in e["auction"]]
    return "\n\n".join(
        [
            table(
                ["model", "played games", "won %", "log loss", "log loss of a constant", "area under the curve"], fits
            ),
            table(["predicted → observed %, by tenth", *range(1, 11)], tenths),
            table(["auction games (seen by no fit)", "games", "predicted %", "won %"], auction),
        ]
    )


def tells() -> str:
    body = []
    for r in data("bidding-tells.json")["stops"]:
        g = r.get("game")
        grand, null = (pc(g["grand"]), pc(g["null"] + g["nullOpen"])) if g else ("-", "-")
        suits = [pc(r["bestSuit"][s]) for s in "DHSC"]
        body.append([r["stopsAt"] or "passes", r["n"], pc(r["share"], 1), *suits, grand, null])
    head = ["stops at", "hands", "% of hands", "best suit ♦", "♥", "♠", "♣", "would play Grand", "would play Null"]
    return table(head, body)


def breakeven() -> str:
    keys = ("pub", "tournament3", "tournament4", "listOnly")
    body = [
        [r["value"], *(pc(r[k], 1) for k in keys)]
        for r in data("breakeven.json")["rows"]
        if r["value"] in {18, 24, 36, 48, 60, 72}
    ]
    return table(["value", "pub", "tournament, 3 players", "tournament, 4 players", "own column only"], body)


def first_cards() -> str:
    """Opening leads of a defender by kind of card, by both methods and the seat of the declarer."""
    first = data("defense.json")["firstCards"]
    cells = [(mode, seat) for mode in ("openCards", "played") for seat in ("he plays next", "he plays last")]

    def cell(kind: str, mode: str, seat: str) -> str:
        c = find(first[mode][seat]["leads"], lead=kind)
        if c is None:
            return ""
        return "0 (reference)" if c["se"] is None else difference(c)

    head = ["first card", "open cards: he plays next", "he plays last", "played: he plays next", "he plays last", "n"]
    kinds = first["openCards"]["all"]["leads"]
    return table(head, [[c["lead"], *(cell(c["lead"], *x) for x in cells), c["n"]] for c in kinds])


def defense() -> str:
    """Every rule about one card of a defender, for all positions and by group."""
    body = []
    for t in data("defense.json")["tests"]:
        played = {g["group"]: g for g in t.get("played", {}).get("groups", [])}
        for name, o, p in [
            (f"**{t['id']}**: {t['question']}", t["openCards"], t.get("played")),
            *((g["group"], g, played.get(g["group"])) for g in t["openCards"].get("groups", [])),
        ]:
            body.append(
                [name, pc(o["first"]), pc(o["second"]), difference(o), o["n"], difference(p) if p else ""],
            )
    return table(["", "first way", "second way", "open cards: difference", "n", "played: difference"], body)


def losttricks() -> str:
    body = [[r["lost"], r["n"], pm(r)] for r in data("lost-tricks.json")["byLostTricks"] if r["n"] >= 30]
    return table(["tricks lost", "games", "won %"], body)


def kontra() -> str:
    d = data("kontra.json")
    rows = [
        *(("suit game", r) for r in d["suit"]["byTrumps"]),
        *(("Grand", r) for r in [*d["grand"]["byJacks"], *d["grand"]["twoJacksByAces"]]),
        *(("Null, closed", r) for r in d["null"]["byLowCards"]),
    ]
    body = [
        [game, r["hand"], r["n"], f"{pc(r['declarerWins'])} ± {pc(r['se'], 1)}", f"{r['earns']:+.0f}"]
        for game, r in rows
    ]
    return table(["game", "a defender holds", "cases", "declarer wins %", "a Kontra earns"], body)


TABLES: dict[str, Callable[[], str]] = {
    f.__name__: f
    for f in (
        hands_suit,
        hands_after,
        hands_jacks,
        hands_grand,
        handcount,
        seats,
        sayings,
        worth,
        evaluator,
        tells,
        breakeven,
        losttricks,
        kontra,
        first_cards,
        defense,
    )
}


def fill(m: re.Match[str]) -> str:
    return f"<!-- lab:{m[1]} -->\n{TABLES[m[1]]()}\n<!-- /lab -->"


def refreshed(text: str) -> str:
    """The text with every table as the data have it."""
    return re.sub(r"<!-- lab:(\w+) -->\n.*?<!-- /lab -->", fill, text, flags=re.DOTALL)


if __name__ == "__main__":
    DOC.write_text(refreshed(DOC.read_text()))
    print("refreshed", DOC)
