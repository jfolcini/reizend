"""The files in data/lab and the tables in docs/lab.md."""

import json
import math
from pathlib import Path

import numpy as np
import pytest
from hypothesis import given
from hypothesis import strategies as st

import lost_tricks
import output
from output import compact, more, pct, points, r3
from report import DOC, TABLES, refreshed, table

VALUES = st.recursive(
    st.none() | st.booleans() | st.integers() | st.floats(allow_nan=False, allow_infinity=False) | st.text(),
    lambda inner: st.lists(inner) | st.dictionaries(st.text(), inner),
)


@given(VALUES)
def test_compact_json_means_the_same(value: object) -> None:
    assert json.loads(compact(value)) == value


def test_compact_json_puts_flat_things_on_one_line() -> None:
    assert compact({"a": [{"b": 1}, {"b": 2}], "c": 3}) == '{\n "a": [\n  {"b": 1},\n  {"b": 2}\n ],\n "c": 3\n}'


def test_numbers_as_words() -> None:
    assert r3(0.12345) == 0.123
    assert r3(None) is None
    assert r3(math.nan) is None
    assert pct(0.614) == "61%"
    assert points({"diff": -0.1034, "se": 0.025}) == "-10.3 ± 2.5 points"
    assert more({"diff": -0.1034, "se": 0.025}) == "10.3 ± 2.5 points fewer"


def test_results_that_are_not_there_are_empty(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(output, "OUT", tmp_path)
    assert output.rows("nothing.csv") == []
    (tmp_path / "x.csv").write_text("a,play,1\n\na,open,2\n")
    assert np.array_equal(output.numbers("x.csv", keep=lambda r: r[1] == "open", skip=2), [[2.0]])


def test_the_report_shows_the_data() -> None:
    """Every table in docs/lab.md is what data/lab says today."""
    text = DOC.read_text()
    assert refreshed(text) == text
    for name in TABLES:
        assert f"<!-- lab:{name} -->" in text


def test_a_table() -> None:
    assert table(["a", "b"], [[1, 2]]) == "| a | b |\n|---|---|\n| 1 | 2 |"


def test_lost_tricks(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    game = "0,3,8.5,0.60,6,2,1,4,{points},{lost},WT0:14,LS1:21|a|b|c|d|e"
    path = tmp_path / "games.csv"
    path.write_text("\n".join([game.format(points=61, lost=1), game.format(points=60, lost=4), "1,2,3"]))
    monkeypatch.setattr(lost_tricks, "DATA", tmp_path)
    lost_tricks.main(path)
    found = json.loads((tmp_path / "lost-tricks.json").read_text())
    assert found["all"]["n"] == 2
    assert found["all"]["won"] == 1
    assert [r["lost"] for r in found["byLostTricks"]] == [1, 4]
    assert (found["pointsInAWonTrick"], found["pointsInALostTrick"]) == (14, 21)
