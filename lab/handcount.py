"""The club hand counts of src/ai/handcount.ts for numpy arrays of card masks. `python3 lab/handcount.py` compares the
two implementations on random hands (needs node)."""

import json
import subprocess
import sys
from pathlib import Path

import numpy as np

from cards import POP8, SURE, Bools, Floats, Ints, Masks, jacks, suit_bytes


def side_count(m: int) -> float:
    """What a side suit counts: a point for every trick it makes, a half for one that it may make."""
    ace, ten, king, queen, low = m >> 6 & 1, m >> 5 & 1, m >> 4 & 1, m >> 3 & 1, m & 7
    if ace and ten:
        return 2.5 if king else 2
    if ace or (ten and king):
        return 1
    return 0.5 if ten or (king and queen and low) else 0


SIDE: Floats = np.array([side_count(m & 127) for m in range(256)])


def count_suit(ten: Masks, game: int | Ints, forehand: Bools) -> Floats:
    """Total of countSuitGame. `game` is 0 to 3, for all hands or one for each."""
    b = suit_bytes(ten)
    rows = np.arange(len(b))
    g = np.broadcast_to(game, len(b))
    own = b[rows, g] & 127
    j = jacks(ten)
    side = SIDE[b & 127]
    side_sum = side.sum(1) - side[rows, g]
    return POP8[own] + POP8[j] + (own >> 6 & 1) + (own >> 5 & 1) + SURE[j] + side_sum + 0.5 * forehand


def count_grand(ten: Masks, forehand: Bools) -> Ints:
    """Total of countGrand."""
    j = jacks(ten)
    return POP8[j] + (j >> 3 & 1) + (suit_bytes(ten) >> 6 & 1).sum(1) + forehand.astype(int)


def main() -> int:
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
    i = np.arange(len(hands))
    fore = i % 2 == 0
    if np.allclose(count_suit(masks, i % 4, fore), want[:, 0]) and np.allclose(count_grand(masks, fore), want[:, 1]):
        print("hand counts agree with src/ai/handcount.ts")
        return 0
    print("MISMATCH")
    return 1


if __name__ == "__main__":
    sys.exit(main())
