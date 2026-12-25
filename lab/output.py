"""What the files in data/lab have in common: where they are, how they are laid out, and how numbers become words."""

import csv
import datetime as dt
import json
import math
from collections.abc import Callable
from pathlib import Path
from typing import Any

import numpy as np

from cards import Floats

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "out"
DATA = ROOT.parent / "data" / "lab"
MODEL = ROOT / "weights.txt"
TODAY = dt.datetime.now(tz=dt.UTC).astimezone().date().isoformat()

# One object of a JSON file.
type Row = dict[str, Any]

PLAYED = (
    "Played out by three simulated players who do not see each other's cards: each decision deals the unseen cards "
    "8 to 12 times (respecting everything the play has shown; defenders favor layouts in which the declarer's bid and "
    "discard make sense), solves every layout with open cards and takes the card that wins most often."
)
OPENED = "Open cards: after the choice being compared everybody sees all cards and plays perfectly."
CAVEAT = (
    "Simulated players, not people. They judge layouts with open cards, so they neither plan a bluff nor read signals; "
    "expect real win rates to differ by a few points, and trust differences more than levels."
)


def about(method: str, n: int, caveat: str = CAVEAT) -> Row:
    return {"method": method, "n": int(n), "date": TODAY, "caveat": caveat}


def compact(o: object, indent: int = 0) -> str:
    """JSON in which everything that has no inner structure stands on one line."""
    pad = " " * indent

    def nested(values: object) -> bool:
        return isinstance(values, list) and any(isinstance(v, dict | list) for v in values)

    if isinstance(o, dict) and nested(list(o.values())):
        lines = [f"{pad} {json.dumps(k)}: {compact(v, indent + 1)}" for k, v in o.items()]
        return "{\n" + ",\n".join(lines) + f"\n{pad}}}"
    if isinstance(o, list) and nested(o):
        return "[\n" + ",\n".join(f"{pad} {compact(v, indent + 1)}" for v in o) + f"\n{pad}]"
    return json.dumps(o, ensure_ascii=False)


def write(name: str, o: Row) -> None:
    DATA.mkdir(parents=True, exist_ok=True)
    (DATA / name).write_text(compact(o) + "\n")
    print("wrote", name)


def rows(name: str) -> list[list[str]]:
    """The lines of a result in lab/out; none if the experiment has not been run."""
    path = OUT / name
    if not path.exists():
        return []
    with path.open() as f:
        return [r for r in csv.reader(f) if r]


def numbers(name: str, *, keep: Callable[[list[str]], bool] = lambda _: True, skip: int = 1) -> Floats:
    """The same as a matrix, without the first `skip` columns, which are words."""
    return np.array([[float(x) for x in r[skip:]] for r in rows(name) if keep(r)])


def r3(x: float | None) -> float | None:
    return None if x is None or math.isnan(x) else round(float(x), 3)


def pct(x: float) -> str:
    return f"{100 * x:.0f}%"


def points(d: Row) -> str:
    """The difference as "+10.3 ± 2.5 points"."""
    return f"{100 * d['diff']:+.1f} ± {100 * d['se']:.1f} points"


def more(d: Row) -> str:
    """The difference as "10.3 ± 2.5 points more", or fewer."""
    return f"{abs(100 * d['diff']):.1f} ± {100 * d['se']:.1f} points {'more' if d['diff'] >= 0 else 'fewer'}"
