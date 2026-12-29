"""What several tests need."""

import numpy as np
import pytest

from output import MODEL
from weightsio import Weights, load


@pytest.fixture
def rng() -> np.random.Generator:
    return np.random.default_rng(1)


@pytest.fixture(scope="session")
def model() -> Weights:
    """The weights that the program ships."""
    return load(MODEL)
