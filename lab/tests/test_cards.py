"""Cards as bits, and the counts that go with them."""

import numpy as np
import pytest
from hypothesis import given
from hypothesis import strategies as st

from cards import ACES, JACKS, LOSE, jacks, losers, suit_bytes, sure_jack_tricks
from fit import TO_NULL, card_points, promote
from handcount import count_grand, count_suit, main, side_count
from invented import deal


def pattern(names: str) -> int:
    """Ranks of one suit, such as "A 10 7", as a pattern."""
    return sum(1 << ["7", "8", "9", "Q", "K", "10", "A", "J"].index(name) for name in names.split())


def test_a_full_deck() -> None:
    deck = np.array([0xFFFFFFFF], dtype=np.uint32)
    assert card_points(deck).tolist() == [120]
    assert suit_bytes(deck).tolist() == [[255] * 4]
    assert jacks(deck).tolist() == [15]


def test_every_jack_and_ace_is_where_the_lists_say() -> None:
    for suit, (jack, ace) in enumerate(zip(JACKS, ACES, strict=True)):
        assert jacks(np.array([1 << jack], dtype=np.uint32)).tolist() == [1 << suit]
        assert card_points(np.array([1 << ace], dtype=np.uint32)).tolist() == [11]


@pytest.mark.parametrize(("held", "tricks"), [(0b1000, 1), (0b0100, 0), (0b0110, 1), (0b0111, 2), (0b1111, 4), (0, 0)])
def test_a_missing_jack_costs_one_below(held: int, tricks: int) -> None:
    assert sure_jack_tricks(held) == tricks


@pytest.mark.parametrize(("held", "lost"), [("A", 0), ("A 10 K", 0), ("A K", 1), ("10", 1), ("A 10 Q 7", 2), ("", 0)])
def test_losers(held: str, lost: int) -> None:
    assert losers(pattern(held)) == LOSE[pattern(held)] == lost


@given(st.integers(0, 127), st.integers(0, 127))
def test_promoting_keeps_the_number_and_the_order(held: int, skat: int) -> None:
    held &= ~skat
    moved = promote(held, skat)
    assert moved.bit_count() == held.bit_count()
    assert moved >= held
    assert moved < 128


def test_null_ranks_are_a_new_order_of_the_same_cards() -> None:
    assert sorted(TO_NULL) == list(range(256))
    assert TO_NULL[pattern("10")] < TO_NULL[pattern("J")] < TO_NULL[pattern("Q")] < TO_NULL[pattern("A")]


@pytest.mark.parametrize(
    ("held", "points"),
    [
        ("A 10 K", 2.5),
        ("A 10", 2),
        ("A K", 1),
        ("10 K", 1),
        ("10 7", 0.5),
        ("K Q 7", 0.5),
        ("K Q", 0),
        ("K 7", 0),
        ("", 0),
    ],
)
def test_side_suits_count(held: str, points: float) -> None:
    assert side_count(pattern(held)) == points


def test_forehand_counts_a_half_or_one(rng: np.random.Generator) -> None:
    ten = deal(rng, 50, 10)
    yes, no = np.ones(50, bool), np.zeros(50, bool)
    assert (count_suit(ten, 2, yes) - count_suit(ten, 2, no) == 0.5).all()
    assert (count_grand(ten, yes) - count_grand(ten, no) == 1).all()


def test_the_page_counts_the_same() -> None:
    """Six hundred hands against src/ai/handcount.ts."""
    assert main() == 0
