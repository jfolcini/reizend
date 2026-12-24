"""The club hand counts of src/ai/handcount.ts for numpy arrays of card masks. `python3 lab/handcount.py` compares the
two implementations on random hands (needs node)."""
import json
import subprocess
import sys
from pathlib import Path
import numpy as np


def _bytes(x):
    x = np.asarray(x, dtype=np.uint32)
    return np.stack([(x >> (8 * s)) & 255 for s in range(4)], -1).astype(int)


POP = np.array([bin(i).count("1") for i in range(256)])
SURE = np.zeros(16)
for j in range(16):
    debt = tricks = 0
    for s in (3, 2, 1, 0):
        if not j >> s & 1:
            debt += 1
        elif debt:
            debt -= 1
        else:
            tricks += 1
    SURE[j] = tricks


def _side(m):
    a, t, k, q, low = m >> 6 & 1, m >> 5 & 1, m >> 4 & 1, m >> 3 & 1, m & 7
    if a and t and k:
        return 2.5
    if a and t:
        return 2
    if a or (t and k):
        return 1
    if t or (k and q and low):
        return 0.5
    return 0


SIDE = np.array([_side(m & 127) for m in range(256)])


def jacks(ten):
    return ((_bytes(ten) >> 7) << np.arange(4)).sum(-1)


def count_suit(ten, game, forehand):
    """Total of countSuitGame. `game` 0..3 (scalar or array)."""
    b = _bytes(ten)
    n = len(b)
    g = np.broadcast_to(game, n)
    own = b[np.arange(n), g] & 127
    j = jacks(ten)
    side = SIDE[b & 127]
    side_sum = side.sum(1) - side[np.arange(n), g]
    return POP[own] + POP[j] + (own >> 6 & 1) + (own >> 5 & 1) + SURE[j] + side_sum + 0.5 * np.asarray(forehand)


def count_grand(ten, forehand):
    b = _bytes(ten)
    j = jacks(ten)
    return POP[j] + (j >> 3 & 1) + (b >> 6 & 1).sum(1) + np.asarray(forehand) * 1


def main():
    rng = np.random.default_rng(1)
    hands = [sorted(int(c) for c in rng.choice(32, 10, replace=False)) for _ in range(600)]
    root = Path(__file__).resolve().parent.parent
    code = f"""
      import {{ countGrand, countSuitGame }} from '{root}/src/ai/handcount.ts';
      const hands = {json.dumps(hands)};
      console.log(JSON.stringify(hands.map((h, i) =>
        [countSuitGame(h, i % 4, i % 2 === 0).total, countGrand(h, i % 2 === 0).total])));
    """
    out = subprocess.run(["node", "--input-type=module", "-e", code], capture_output=True, text=True, check=True)
    want = np.array(json.loads(out.stdout))
    masks = np.array([sum(1 << c for c in h) for h in hands], dtype=np.uint32)
    idx = np.arange(len(hands))
    ok = np.allclose(count_suit(masks, idx % 4, idx % 2 == 0), want[:, 0]) and np.allclose(
        count_grand(masks, idx % 2 == 0), want[:, 1])
    print("hand counts agree with src/ai/handcount.ts" if ok else "MISMATCH")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
