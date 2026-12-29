"""The evaluator in its three languages, and the files its weights live in."""

import json
import re
from pathlib import Path

import numpy as np
import pytest
from numpy.testing import assert_allclose

from bootstrap import starting_weights
from export_ts import module, number
from fit import DEAL, predict
from output import DATA, ROOT
from weightsio import SHAPES, Weights, load, save

SUITS, RANKS = "DHSC", ("7", "8", "9", "Q", "K", "10", "A", "J")


def cards(text: str) -> int:
    return sum(1 << (8 * SUITS.index(c[0]) + RANKS.index(c[1:])) for c in text.split())


def test_python_and_c_agree(model: Weights) -> None:
    """The numbers in the file come from eval.h, by way of evaldump."""
    rows = json.loads((DATA / "eval-fixture.json").read_text())["rows"]
    # Where the skat is not known the points in it are given all the same; Python has no such case.
    known = [r for r in rows if r[5]]
    d = np.zeros(len(known), DEAL)
    d["ten"], d["skat"] = [cards(r[0]) for r in known], [cards(r[1]) for r in known]
    d["game"], d["leader"] = [r[2] for r in known], [1 - r[3] for r in known]
    want = np.array([r[6] for r in known])
    assert len(known) > 200
    # The risk of a Null has a floor, which the two languages put in different places; far from it they agree.
    assert_allclose(predict(model, d), want, atol=2e-3)


def test_what_is_saved_can_be_read(tmp_path: Path) -> None:
    w = starting_weights()
    save(w, tmp_path / "w.txt")
    back = load(tmp_path / "w.txt")
    assert back.keys() == SHAPES.keys()
    for name, table in w.items():
        assert_allclose(back[name], table, atol=5.1e-4)


def test_a_table_of_the_wrong_size_is_not_saved(tmp_path: Path) -> None:
    w = starting_weights() | {"s_cnt": np.zeros(11)}
    with pytest.raises(ValueError, match="s_cnt has 11 numbers instead of 12"):
        save(w, tmp_path / "w.txt")


@pytest.mark.parametrize(("x", "text"), [(0.0, "0"), (-0.0001, "0"), (1.5, "1.5"), (-2.25, "-2.25"), (10.0, "10")])
def test_short_numbers(x: float, text: str) -> None:
    assert number(x) == text


def test_the_page_has_the_weights_of_the_lab(model: Weights) -> None:
    """src/ai/weights.ts is what export_ts.py makes of lab/weights.txt, up to its format."""

    def numbers(text: str) -> list[float]:
        code = re.sub(r"/\*.*?\*/", "", text, flags=re.DOTALL)
        return [float(x) for x in re.findall(r"-?\d+(?:\.\d+)?", code)]

    page = (ROOT.parent / "src" / "ai" / "weights.ts").read_text()
    assert numbers(page) == numbers(module(model, ""))
