"""Cards as bits, the same as in cards.h: card = 8 * suit + rank, suits D H S C, ranks 7 8 9 Q K 10 A J."""

import numpy as np
from numpy.typing import NDArray

type Floats = NDArray[np.float64]
type Ints = NDArray[np.int_]
type Bools = NDArray[np.bool_]
# One set of cards per entry.
type Masks = NDArray[np.uint32]
# One game per entry, see DEAL in fit.py.
type Records = NDArray[np.void]

JACKS = (7, 15, 23, 31)
ACES = (6, 14, 22, 30)

# How many cards a pattern of eight ranks holds.
POP8: Ints = np.array([m.bit_count() for m in range(256)])


def suit_bytes(cards: Masks) -> Ints:
    """One column per suit: the ranks held, as a pattern of eight bits."""
    return np.stack([(cards >> (8 * s)) & 255 for s in range(4)], 1).astype(int)


def jacks(cards: Masks) -> Ints:
    """The jacks held, as a pattern of four bits: 1 = D, 2 = H, 4 = S, 8 = C."""
    return ((suit_bytes(cards) >> 7) << np.arange(4)).sum(1)


def sure_jack_tricks(held: int) -> int:
    """Tricks the jacks make by themselves. A jack that is missing takes one of the lower ones with it."""
    debt = tricks = 0
    for s in (3, 2, 1, 0):
        if not held >> s & 1:
            debt += 1
        elif debt:
            debt -= 1
        else:
            tricks += 1
    return tricks


SURE: Ints = np.array([sure_jack_tricks(j) for j in range(16)])


def losers(pattern: int) -> int:
    """Cards of a side suit that a higher card of the others can take: all but the unbroken row from the ace down."""
    top = 0
    while top < 7 and pattern >> (6 - top) & 1:
        top += 1
    return pattern.bit_count() - top


LOSE: Ints = np.array([losers(m) for m in range(128)])
