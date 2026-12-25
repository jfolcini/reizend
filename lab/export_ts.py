"""Writes src/ai/weights.ts from lab/weights.txt.

    python3 lab/export_ts.py lab/weights.txt src/ai/weights.ts "note about the data"
"""
import sys
import numpy as np
from fit import CANON, NULL_RANK
from weightsio import load

w = load(sys.argv[1])
note = sys.argv[3] if len(sys.argv) > 3 else ""


def num(x):
    s = f"{x:.3f}".rstrip("0").rstrip(".")
    return "0" if s in ("-0", "") else s


def arr(a, indent="  "):
    a = np.asarray(a)
    if a.ndim == 2:
        return "[\n" + "".join(f"{indent}  {arr(r, indent)},\n" for r in a) + indent + "]"
    return "[" + ", ".join(num(x) for x in a) + "]"


# one representative 7-bit pattern per canonical side-suit pattern (cards A 10 K Q x number of 7 8 9)
rep = np.zeros(64, int)
for m in range(127, -1, -1):
    rep[CANON[m]] = m
# Null tables in engine byte order (7 8 9 Q K 10 A J)
to_null = np.array([sum(1 << NULL_RANK[r] for r in range(8) if m >> r & 1) for m in range(256)])

fields = [
    ("trumps", "Suit games. Number of trumps held, 0..11.", w["s_cnt"]),
    ("jacks", "[trump bucket][jacks held as bits: 1 = D, 2 = H, 4 = S, 8 = C]. Buckets: up to 4, 5, 6, 7, 8, 9 or more trumps.", w["s_jack"]),
    ("own", "Cards of the trump suit held, as a pattern (see `PATTERN` in handEval.ts).", w["s_own"][rep]),
    ("side", "[trump bucket][pattern of a side suit].", w["s_side"][:, rep]),
    ("losers", "[trump bucket][side cards that a higher card of the others can take], 0..9.", w["s_lose"]),
    ("lead", "[trump bucket] bonus for forehand.", w["s_fore"]),
    ("skat", "[trump bucket] per ten card points in the skat.", w["s_pts"]),
    ("grandJacks", "Grand. [0 = not on lead, 1 = forehand][jacks held].", w["g_jack"]),
    ("grandSide", "[jack bucket][pattern of a suit]. Buckets: up to 1, 2, 3, 4 jacks.", w["g_side"][:, rep]),
    ("grandSideLead", "Extra per suit for forehand.", w["g_sidef"][rep]),
    ("grandLosers", "[jack bucket][losers], 0..11.", w["g_lose"]),
    ("grandSkat", "[jack bucket] per ten card points in the skat.", w["g_pts"]),
    ("grandNoAce", "No ace in any suit.", w["g_noace"]),
    ("nullSuit", "Null. Risk of a suit; cards held as bits in the order 7 8 9 Q K 10 A J. P(win) = exp(-sum of risks).", w["n_suit"][to_null]),
    ("nullBase", "[base risk, factor for forehand, extra risk for forehand]", w["n_misc"][:3]),
    ("openSuit", "Null with open cards, same layout.", w["o_suit"][to_null]),
    ("openBase", "The same for open Null.", w["o_misc"][:3]),
]
out = [
    "// biome-ignore-all format: generated tables",
    "// biome-ignore-all lint/suspicious/noApproximativeNumericConstant: fitted numbers",
    "/**",
    " * Fitted by lab/fit.py, do not edit. Each number is a contribution to the log-odds that the declarer wins",
    " * (in Null: to his risk); handEval.ts adds them up. " + note,
    " */",
    "export const WEIGHTS = {",
]
for name, doc, a in fields:
    out.append(f"  /** {doc} */")
    out.append(f"  {name}: {arr(a)},")
out.append("};")
open(sys.argv[2], "w").write("\n".join(out) + "\n")
