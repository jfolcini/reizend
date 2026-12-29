"""Do the fits find what was put in? The games are random hands that win as often as the shipped weights say."""

import argparse
import sys
from pathlib import Path

import numpy as np
import pytest
from scipy.optimize import check_grad

import fit
import refine
from cards import Floats
from fit import NullModel, job, logloss, predict, sigmoid
from invented import games, played
from weightsio import Weights, load, save

KINDS = {"suit": (0, 1, 2, 3), "grand": (4,), "null": (5,), "open": (6,)}


def test_regression_finds_the_slope(rng: np.random.Generator) -> None:
    x = np.column_stack([np.ones(20000), rng.normal(size=20000)])
    y = (rng.random(20000) < sigmoid(x @ np.array([0.5, -1.5]))).astype(float)
    found = refine.solve(x, y)
    assert np.allclose(found, [0.5, -1.5], atol=0.1)


@pytest.mark.parametrize("kind", KINDS)
def test_fit_from_nothing(
    kind: str, rng: np.random.Generator, model: Weights, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """The command from files to weights: on new hands it predicts nearly as well as the truth."""
    d = games(rng, 12000, KINDS[kind])
    played(rng, d, model)
    d.tofile(tmp_path / "games.bin")
    out = tmp_path / "w.txt"
    monkeypatch.setattr(sys, "argv", ["fit.py", "--out", str(out), f"{kind}={tmp_path / 'games.bin'}"])
    fit.main()
    new = games(rng, 12000, KINDS[kind])
    p = played(rng, new, model)
    y = new["win"].astype(float)
    best, level = logloss(predict(model, new), y), y.mean()
    constant = -(level * np.log(level) + (1 - level) * np.log(1 - level))
    got = logloss(predict(load(out), new), y)
    assert best < got < best + 0.25 * (constant - best)
    assert abs(sigmoid(predict(load(out), new)).mean() - p.mean()) < 0.02


def test_the_slope_of_the_null_model(rng: np.random.Generator, model: Weights) -> None:
    """The gradient is written by hand; the minimum it leads to has to be one."""
    d = games(rng, 3000, (5,))
    played(rng, d, model)
    y = d["win"].astype(float)
    m = NullModel(d)
    found = m.fit(y)

    def loss(p: Floats) -> float:
        z = m.logit(p)
        return float((np.logaddexp(0, z) - y * z).sum() + p[: m.K] @ p[: m.K])

    at = loss(found)
    for _ in range(20):
        assert loss(found + rng.normal(scale=0.03, size=len(found))) > at


def test_the_slope_of_the_regression(rng: np.random.Generator) -> None:
    """Checked at the result: no small step makes it better."""
    x, y = rng.normal(size=(200, 3)), (rng.random(200) < 0.4).astype(float)
    b = refine.solve(x, y)
    prior, pull = np.array([0, 1, 0]), np.array([1e-3, 1e-3, 1])

    def loss(v: Floats) -> float:
        z = x @ v
        return float((np.logaddexp(0, z) - y * z).sum() + 0.5 * (pull * (v - prior) ** 2).sum())

    assert check_grad(loss, lambda _: np.zeros(3), b) < 1e-2


@pytest.mark.parametrize("kind", ["suit", "grand"])
def test_corrected_tables_are_the_regression(kind: str, rng: np.random.Generator, model: Weights) -> None:
    """Every term of the correction has its place in the tables, whatever the coefficients."""
    d = games(rng, 500, KINDS[kind])
    x = refine.terms(kind, d, model)
    b = rng.normal(scale=0.3, size=x.shape[1])
    b[1] = 0.9
    assert np.allclose(predict(model | refine.apply_terms(kind, b, model), d), x @ b)


def test_refine_corrects_a_level(
    rng: np.random.Generator, model: Weights, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """The command, started with weights that promise far too much."""
    start = dict(model)
    start["s_cnt"] = model["s_cnt"] + 1.5
    start["g_jack"] = model["g_jack"] + 1.5
    start["n_suit"] = model["n_suit"] / 3
    save(start, tmp_path / "start.txt")
    jobs = []
    for kind in ("suit", "grand", "null"):
        d = games(rng, 4000, KINDS[kind])
        played(rng, d, model)
        d.tofile(tmp_path / f"{kind}.bin")
        jobs.append(f"{kind}={tmp_path / kind}.bin")
    out = tmp_path / "w.txt"
    monkeypatch.setattr(refine, "QUALITY", tmp_path / "evaluator.json")
    monkeypatch.setattr(sys, "argv", ["refine.py", "--start", str(tmp_path / "start.txt"), "--out", str(out), *jobs])
    refine.main()
    fitted = load(out)
    for kind in ("suit", "grand", "null"):
        new = games(rng, 6000, KINDS[kind])
        p = played(rng, new, model)
        before = abs(sigmoid(predict(start, new)) - p).mean()
        after = abs(sigmoid(predict(fitted, new)) - p).mean()
        assert after < before / 3, kind


def test_jobs() -> None:
    assert job("suit=a.bin,b.bin") == ("suit", ["a.bin", "b.bin"])
    for text in ("suit", "suit=", "ramsch=a.bin"):
        with pytest.raises(argparse.ArgumentTypeError):
            job(text)


def test_damaged_and_repeated_rows_are_left_out(tmp_path: Path) -> None:
    ten, skat = 0b1111111111, 0b11 << 10
    good = f"hands,0,{ten},{skat},{ten},{skat},1,0,1,1,0.5"
    rows = [good, good, good.replace("hands,0", "hands,7"), "hands,1,12", good.replace(str(ten), "5"), "x,y"]
    other = good.replace(",1,0,1,1,", ",2,1,0,1,")
    path = tmp_path / "a_hands.csv"
    path.write_text("\n".join([*rows, other]) + "\n")
    d = refine.read_played([str(path)], "suit")
    assert d["game"].tolist() == [1, 2]
    assert d["win"].tolist() == [1, 0]
