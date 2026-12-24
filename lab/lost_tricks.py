"""Turns the games of bin/lost-tricks into data/lab/lost-tricks.json: how many tricks can a declarer afford to lose?"""
import json
import re
import sys
from collections import defaultdict
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
games = []
for line in open(sys.argv[1]):
    parts = line.rstrip("\n").split("|")
    if len(parts) != 6:
        continue  # the last line of an interrupted run
    head = parts[0].split(",")
    tricks = [re.fullmatch(r"([WL])([TS])(\d):(\d+)", t).groups() for t in head[10:] if t]
    games.append({"points": int(head[8]), "lost": int(head[9]), "tricks": [(t[0], int(t[3])) for t in tricks]})


def share(xs):
    p = sum(g["points"] >= 61 for g in xs) / len(xs)
    return {"n": len(xs), "won": sum(g["points"] >= 61 for g in xs), "win": round(p, 3), "se": round((p * (1 - p) / len(xs)) ** 0.5, 3)}


def mean(xs):
    return round(sum(xs) / len(xs), 1)


by = defaultdict(list)
for g in games:
    by[g["lost"]].append(g)
lost = [p for g in games for w, p in g["tricks"] if w == "L"]
won = [p for g in games for w, p in g["tricks"] if w == "W"]
out = {
    "about": {
        "method": "Suit games on hands with a club count of 8.5 or more on the ten dealt cards. The player with the highest count of the three takes the skat, "
        "declares the suit and puts away the two cards that the evaluator likes best. Played to the last card by three simulated players who do not see each "
        "other's cards; once a game is decided, everybody plays for points.",
        "n": len(games),
        "date": str(date.today()),
        "caveat": "Simulated players, not people. The number of lost tricks is a result, not a decision: weak hands lose more tricks and are thinner in points as well.",
    },
    "all": share(games),
    "byLostTricks": [{"lost": k, **share(by[k])} for k in sorted(by)],
    "pointsInALostTrick": mean(lost),
    "pointsInAWonTrick": mean(won),
}
lines = [f' "{k}": {json.dumps(v, ensure_ascii=False)}' for k, v in out.items() if k != "byLostTricks"]
rows = ",\n".join("  " + json.dumps(r) for r in out["byLostTricks"])
lines.insert(2, f' "byLostTricks": [\n{rows}\n ]')
(ROOT / "data" / "lab" / "lost-tricks.json").write_text("{\n" + ",\n".join(lines) + "\n}\n")
for r in out["byLostTricks"]:
    print(r)
print(out["all"], out["pointsInALostTrick"], out["pointsInAWonTrick"])
