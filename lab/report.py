"""Refreshes the result tables inside docs/lab.md from data/lab/*.json.

Text between <!-- lab:NAME --> and <!-- /lab --> is replaced; everything else in the file is written by hand."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data" / "lab"
DOC = ROOT / "docs" / "lab.md"


def data(name):
    p = DATA / name
    return json.loads(p.read_text()) if p.exists() else None


def pc(x, digits=0):
    return "-" if x is None else f"{100 * x:.{digits}f}"


def pm(c, digits=0):
    return f"{pc(c['win'], digits)} ± {pc(c['se'], 1)}"


def table(head, body):
    out = ["| " + " | ".join(head) + " |", "|" + "---|" * len(head)]
    return "\n".join(out + ["| " + " | ".join(str(x) for x in r) + " |" for r in body])


def hands_suit():
    h = data("hands.json")["suit"]
    body = []
    for t in range(4, 10):
        row = [t]
        for a in range(4):
            c = next((c for c in h["byTrumpsAndAces"] if c["trumps"] == t and c["aces"] == a), None)
            row.append(pm(c) if c else "")
        c = next(c for c in h["byTrumps"] if c["trumps"] == t)
        body.append(row + [pm(c), c["n"]])
    return table(["dealt trumps", "no side ace", "1 ace", "2 aces", "3 aces", "all hands", "deals"], body)


def hands_after():
    h = data("hands.json")["suit"]["afterSkat"]
    body = []
    for t in sorted({c["trumps"] for c in h}):
        row = [t]
        for a in range(4):
            c = next((c for c in h if c["trumps"] == t and c["aces"] == a), None)
            row.append(pm(c) if c else "")
        body.append(row)
    return table(["trumps after discarding", "no side ace", "1 ace", "2 aces", "3 aces"], body)


def hands_jacks():
    h = data("hands.json")["suit"]["byJacks"]
    keys = ["with2", "with1", "without1", "without2"]
    body = [[t] + [pm(next(c for c in h if c["trumps"] == t and c["jacks"] == k)) for k in keys] for t in (5, 6, 7)]
    return table(["dealt trumps", "♣J and ♠J", "♣J, not ♠J", "♠J, not ♣J", "neither"], body)


def hands_grand():
    h = data("hands.json")["grand"]
    body = []
    for fore in (True, False):
        for j in range(1, 5):
            row = ["forehand" if fore else "not on lead", j]
            for a in range(5):
                c = next((c for c in h if c["jacks"] == j and c["aces"] == a and c["forehand"] == fore), None)
                row.append(pm(c) if c else "")
            body.append(row)
    return table(["seat", "jacks", "no ace", "1 ace", "2 aces", "3 aces", "4 aces"], body)


def handcount():
    h = data("handcount.json")
    body = [[("≥ " if c["orMore"] else "") + f"{c['count']:g}", pm(c), pc(c["share"], 1), c["n"]] for c in h["suit"]]
    a = table(["suit count", "win %", "share of hands %", "deals"], body)
    b = table(["from", "win %", "share of hands %"],
              [[f"{c['from']:g}", pm(c), pc(c["share"], 1)] for c in h["suitFrom"]])
    g = table(["Grand count", "win %", "share of hands %", "deals"],
              [[("≥ " if c["orMore"] else "") + str(c["count"]), pm(c), pc(c["share"], 1), c["n"]] for c in h["grand"]])
    return a + "\n\n" + b + "\n\n" + g


def seats():
    s = data("seats.json")
    a = table(["seat", "win %", "share of games %", "share of lost games %"],
              [[c["seat"], pm(c, 1), f"{pc(c['shareOfGames'], 1)} ± {pc(c['shareOfGamesSe'], 1)}",
                f"{pc(c['shareOfLosses'], 1)} ± {pc(c['shareOfLossesSe'], 1)}"] for c in s["seats"]])
    b = table(["game", "win %", "share of games %"],
              [[c["game"], pm(c, 1), pc(c["shareOfGames"], 1)] for c in s["games"]])
    out = a + f"\n\nAll games: {pm(s['overall'], 1)} % won; {pc(s['passedIn'], 1)} % of the deals were passed in.\n\n" + b
    eq = {c["seat"]: c for c in s["equalHands"]["seats"]}
    out += "\n\n" + table(["five or six dealt trumps, same mix of hands", "forehand", "middlehand", "rearhand"],
                          [["played, win %"] + [pm(eq[k], 1) for k in ("forehand", "middlehand", "rearhand")]])
    out += "\n\nLead with open cards: " + ", ".join(
        f"{g['game']} {g['logOdds']:+.2f} ± {g['se']:.2f} log-odds ({g['n']:,} deals)" for g in s["leadWithOpenCards"]["games"]) + "."
    return out


def sayings():
    s = data("sayings.json")
    out = []
    for t in s["tests"]:
        out.append(f"**{t['id']}** ({t['winRateOf']} win %). {t['question']}\n")
        if t["id"] == "card-lead":
            leads = [r["lead"] for r in t["openCards"]["all"]["leads"]]
            body = []
            for name in leads:
                row = [name]
                for mode in ("played", "openCards"):
                    for g in ("all", "declarerNext", "declarerLast"):
                        c = next((r for r in t.get(mode, {}).get(g, {"leads": []})["leads"] if r["lead"] == name), None)
                        row.append("" if c is None else "0 (reference)" if c["se"] is None else f"{100 * c['diff']:+.1f} ± {pc(c['se'], 1)}")
                body.append(row)
            out.append(table(["lead", "played: all", "declarer next", "declarer last", "open cards: all", "declarer next",
                              "declarer last"], body))
        else:
            body = []
            for mode, name in (("played", "played"), ("openCards", "open cards")):
                m = t.get(mode)
                if not m:
                    continue
                for g in [dict(m, group="all")] + m.get("groups", []):
                    body.append([name, g["group"], pc(g["first"], 1), pc(g["second"], 1),
                                 f"{100 * g['diff']:+.1f} ± {pc(g['se'], 1)}", g["n"], g["verdict"]])
            out.append(table(["method", "deals", t["first"], t["second"], "difference", "n", "verdict"], body))
        out.append("\n" + t["reading"] + "\n")
    return "\n".join(out).rstrip()


def worth():
    w = data("worth.json")
    a = table(["item", "club count", "simulation"],
              [[i["item"], f"{i['rule']:g}", f"{i['fitted']:.2f}" + ("" if i["se"] is None else f" ± {i['se']:.2f}")]
               for i in w["items"]])
    c = w["shortCount"]
    return a + (f"\n\nA shorter count that follows from it ({c['rule']}): exactly 7 points win {pm(c['exactly7'])} %, 7½ {pm(c['exactly7half'])} %, "
                f"7 and more {pm(c['from7'])} %. It ranks hands about as well as the club count ({c['ranking']['shortCount']:.2f} against "
                f"{c['ranking']['clubCount']:.2f}, measured on the deals it was fitted on). Our own fit, not a club rule.") + (f"\n\nOn the scale of the simulation (every trump one point) a hand has even chances at {w['evenChancesAt']} points and wins two "
                f"times out of three at {w['twoThirdsAt']}; around there one more point is worth roughly {25 * w['logOddsPerPoint']:.0f} "
                f"percentage points. {w['about']['n']} deals.")


def evaluator():
    e = data("evaluator.json")
    one = table(["model", "played games", "won %", "log loss", "log loss of a constant", "area under the curve"],
                [[r["model"], r["n"], pc(r["wins"]), f"{r['logloss']:.3f}", f"{r['constant']:.3f}", f"{r['auc']:.3f}"] for r in e["rows"]])
    two = table(["predicted → observed %, by tenth"] + [str(i) for i in range(1, 11)],
                [[r["model"]] + [f"{pc(a)}→{pc(b)}" for a, b in r["tenths"]] for r in e["rows"]])
    three = table(["auction games (seen by no fit)", "games", "predicted %", "won %"],
                  [[r["model"], r["n"], pc(r["predicted"], 1), pm(r, 1)] for r in e["auction"]])
    return one + "\n\n" + two + "\n\n" + three


def tells():
    s = data("bidding-tells.json")
    body = []
    for r in s["stops"]:
        b, g = r["bestSuit"], r.get("game", {})
        body.append([r["stopsAt"] or "passes", r["n"], pc(r["share"], 1)] + [pc(b[k]) for k in "DHSC"] +
                    [pc(g.get("grand")), pc((g.get("null") or 0) + (g.get("nullOpen") or 0)) if g else "-"])
    return table(["stops at", "hands", "% of hands", "best suit ♦", "♥", "♠", "♣", "would play Grand", "would play Null"], body)


def breakeven():
    s = data("breakeven.json")
    keep = {18, 24, 36, 48, 60, 72}
    return table(["value", "pub", "tournament, 3 players", "tournament, 4 players", "own column only"],
                 [[r["value"]] + [pc(r[k], 1) for k in ("pub", "tournament3", "tournament4", "listOnly")]
                  for r in s["rows"] if r["value"] in keep])


def losttricks():
    d = data("lost-tricks.json")
    body = [[r["lost"], r["n"], pm(r)] for r in d["byLostTricks"] if r["n"] >= 30]
    return table(["tricks lost", "games", "won %"], body)


def main():
    text = DOC.read_text()

    def fill(m):
        name = m.group(1)
        try:
            body = globals()[name]()
        except (TypeError, KeyError, StopIteration) as e:
            print("skipped", name, type(e).__name__, e)
            return m.group(0)
        return f"<!-- lab:{name} -->\n{body}\n<!-- /lab -->"

    DOC.write_text(re.sub(r"<!-- lab:(\w+) -->\n.*?<!-- /lab -->", fill, text, flags=re.S))
    print("refreshed", DOC)


if __name__ == "__main__":
    main()
