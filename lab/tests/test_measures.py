"""The measurements behind data/lab: do they find an effect that was put in, and do their groups add up?"""

import math

import numpy as np
import pytest
import scipy.sparse as sp
from numpy.testing import assert_allclose

import defense
import fit_defense
import sayings
import worth
from cards import Floats
from fit import fit, sigmoid
from handcount import count_suit
from invented import deal
from samples import (
    clubs_features,
    grand_features,
    grand_strata,
    grand_stratum,
    suit_strata,
    suit_stratum,
)

# ---- the count, item by item ----------------------------------------------------------------------------------------


def test_the_items_add_up_to_the_count(rng: np.random.Generator) -> None:
    ten, fore = deal(rng, 2000, 10), rng.random(2000) < 0.5
    assert_allclose(worth.items(ten, fore) @ np.array(list(worth.RULE.values())), count_suit(ten, 3, fore))


def test_ranking() -> None:
    won, same = np.array([0.0, 0.0, 1.0, 1.0]), np.ones(4)
    assert worth.ranking(np.array([1.0, 2.0, 3.0, 4.0]), won, same) == 1
    assert worth.ranking(np.array([4.0, 3.0, 2.0, 1.0]), won, same) == 0
    assert worth.ranking(np.ones(4), won, same) == 0.5


def test_worth_of_the_items_is_found(rng: np.random.Generator) -> None:
    """Games that go by the count itself: every item is worth what the rule says."""
    ten, fore = deal(rng, 60000, 10), rng.random(60000) < 0.5
    x = worth.items(ten, fore)
    won = (rng.random(len(ten)) < sigmoid(x @ np.array(list(worth.RULE.values())) - 7)).astype(float)
    b, v = worth.regression(x, won, np.ones(len(ten)))
    assert_allclose(b, fit(sp.csr_matrix(np.column_stack([np.ones(len(ten)), x])), won, 1e-3), atol=1e-6)
    for row in worth.in_trumps(b, v):
        if row["se"] is None:
            assert row["fitted"] == 1
        else:
            assert abs(row["fitted"] - row["rule"]) < 4 * row["se"] + 0.01, row


# ---- the strata -----------------------------------------------------------------------------------------------------


def test_strata_are_as_likely_as_they_say(rng: np.random.Generator) -> None:
    n = 200000
    ten, leader = deal(rng, n, 10), rng.integers(0, 3, n)
    trumps, _, _ = clubs_features(ten)
    inside = (trumps >= 4) & (trumps <= 9)
    seen = np.bincount(suit_stratum(ten[inside], leader[inside]), minlength=72) / n
    assert_allclose(seen, suit_strata(), atol=5 * math.sqrt(0.05 / n) + 1e-4)
    jacks, aces = grand_features(ten)
    inside = (jacks >= 1) & (jacks + aces >= 3)
    seen = np.bincount(grand_stratum(ten[inside], leader[inside]), minlength=40) / n
    assert_allclose(seen, grand_strata(), atol=5 * math.sqrt(0.05 / n) + 1e-4)


# ---- two ways to play the same deals --------------------------------------------------------------------------------


def test_pairs_and_verdicts() -> None:
    first, second = np.array([1.0] * 60 + [0.0] * 40), np.array([1.0] * 40 + [0.0] * 60)
    for side, better in (("declarer", "first better"), ("defenders", "second better")):
        p = sayings.pair(first, second, side)
        assert p is not None
        assert p["decided"] == 0.2
        assert sayings.verdict(p) == better
    assert sayings.pair(first[:1], second[:1], "declarer") is None
    same = sayings.pair(first, first, "declarer")
    assert same is not None
    assert sayings.verdict(same) == "no data"


def leads(rng: np.random.Generator, effect: Floats, n: int) -> Floats:
    """Deals won by the defenders. Each has a chance of its own, and a lead adds its effect; -1: no such card."""
    level = rng.uniform(0.3, 0.6, n)[:, None]
    won = (rng.random((n, len(effect))) < level + effect).astype(float)
    found = np.where(rng.random(won.shape) < 0.7, won, -1)
    return found[(found >= 0).any(1)]


def test_lead_effects_are_found(rng: np.random.Generator) -> None:
    effect = np.array([0.2, 0.1, 0.0, 0.0, -0.1, -0.2])
    won = leads(rng, effect, 20000)
    b = np.zeros((len(won), 8))
    b[:, 2:] = np.where(won < 0, -1, 1 - won)  # the file says whether the declarer won
    found = {row["lead"]: row for row in sayings.lead_effects(b)["leads"]}
    for name, truth in zip(sayings.LEADS, effect, strict=True):
        assert abs(found[name]["diff"] - truth) < 4 * (found[name]["se"] or 0.001), name


def test_first_cards_are_compared_on_the_same_deals(rng: np.random.Generator) -> None:
    effect = np.zeros(19)
    effect[0], effect[18] = 0.2, -0.2  # a single card, a trump
    won = leads(rng, effect, 5000)
    result = defense.first_cards(won >= 0, won)
    assert result is not None
    found = {row["lead"]: row["diff"] for row in result["leads"]}
    assert found[defense.LONG] == 0
    assert found["trump"] == pytest.approx(-0.2, abs=0.04)
    # Four kinds in this row, and only one of them is better.
    assert found["single card"] == pytest.approx(0.05, abs=0.03)
    assert found["ace from two"] == pytest.approx(0, abs=0.04)


# ---- what the auction tells a defender ------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("limits", "said"),
    [
        ([0, 0, 0], [0, 0, 0]),
        ([24, 20, 0], [20, 20, 0]),  # forehand holds what middlehand says
        ([18, 23, 0], [18, 20, 0]),  # middlehand goes one step further
        ([0, 18, 0], [0, 18, 0]),
        ([30, 20, 24], [24, 20, 24]),  # rearhand goes on where middlehand stopped
        ([20, 20, 30], [20, 20, 22]),
        ([0, 0, 18], [0, 0, 18]),
    ],
)
def test_the_auction(limits: list[int], said: list[int]) -> None:
    assert fit_defense.spoken(limits) == said


def test_every_number_has_a_next_one() -> None:
    assert [fit_defense.after(n) for n in (0, 18, 24, 160, 162)] == [18, 20, 27, 162, 999]


def test_trumps_of_a_defender_are_found(rng: np.random.Generator) -> None:
    n = 40000
    hand = deal(rng, n, 10).astype(np.int64)
    game, bid = rng.integers(0, 4, n), np.full(n, 18)
    d = fit_defense.Defenders(game, np.zeros(n), hand, bid, np.zeros(n, np.int64))
    level = np.array([2.0, 1.5, 1.0, 0.5, 0.0, -0.5])
    trumps = fit_defense.jacks(d) + sum(fit_defense.own(d, r) for r in range(7))
    z = level[np.minimum(trumps, 5).astype(int)] - 0.4 * (fit_defense.side(d, fit_defense.TEN))
    d = d._replace(won=(rng.random(n) < sigmoid(z)).astype(float))
    found = fit_defense.suit_games(d)
    assert_allclose([found[f"trumps{k}"] for k in range(6)], level, atol=0.35)
    assert found["tens"] == pytest.approx(-0.4, abs=0.06)
    assert found["partner18"] == found["bid20"] == 0
