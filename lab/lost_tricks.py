"""Turns the games of bin/lost-tricks into data/lab/lost-tricks.json: how many tricks can a declarer afford to lose?

python3 lab/lost_tricks.py lab/out/lost_tricks.csv
"""

import json
import re
import sys
from collections import defaultdict
from collections.abc import Iterable
from pathlib import Path
from typing import NamedTuple

from output import DATA, TODAY, Row


class Game(NamedTuple):
    points: int  # of the declarer
    lost: int  # tricks of the defenders
    tricks: list[tuple[str, int]]  # who won it, W = declarer or L = defenders, and what it was worth


def read(path: Path) -> list[Game]:
    games = []
    for line in path.read_text().splitlines():
        parts = line.split("|")
        if len(parts) != 6:
            continue  # the last line of an interrupted run
        head = parts[0].split(",")
        tricks = [(who, int(worth)) for who, worth in re.findall(r"([WL])[TS]\d:(\d+)", ",".join(head[10:]))]
        games.append(Game(int(head[8]), int(head[9]), tricks))
    return games


def share(games: list[Game]) -> Row:
    n = len(games)
    won = sum(g.points >= 61 for g in games)
    p = won / n
    return {"n": n, "won": won, "win": round(p, 3), "se": round((p * (1 - p) / n) ** 0.5, 3)}


def mean(numbers: Iterable[int]) -> float:
    found = list(numbers)
    return round(sum(found) / len(found), 1)


def main(path: Path) -> None:
    games = read(path)
    by_lost = defaultdict(list)
    for g in games:
        by_lost[g.lost].append(g)
    rows = [{"lost": k, **share(by_lost[k])} for k in sorted(by_lost)]
    everything = share(games)
    lost, won = (mean(p for g in games for who, p in g.tricks if who == side) for side in "LW")
    about = {
        "method": "Suit games on hands with a club count of 8.5 or more on the ten dealt cards. The player with the "
        "highest count of the three takes the skat, declares the suit and puts away the two cards that the evaluator "
        "likes best. Played to the last card by three simulated players who do not see each other's cards; once a game "
        "is decided, everybody plays for points.",
        "n": len(games),
        "date": TODAY,
        "caveat": "Simulated players, not people. The number of lost tricks is a result, not a decision: weak hands "
        "lose more tricks and are thinner in points as well.",
    }
    table = ",\n".join(f"  {json.dumps(r)}" for r in rows)
    lines = [
        f' "about": {json.dumps(about, ensure_ascii=False)}',
        f' "all": {json.dumps(everything)}',
        f' "byLostTricks": [\n{table}\n ]',
        f' "pointsInALostTrick": {lost}',
        f' "pointsInAWonTrick": {won}',
    ]
    (DATA / "lost-tricks.json").write_text("{\n" + ",\n".join(lines) + "\n}\n")
    for r in rows:
        print(r)
    print(everything, lost, won)


if __name__ == "__main__":
    main(Path(sys.argv[1]))
