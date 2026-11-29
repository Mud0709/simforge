"""Equations shown beside an Economy Lab model's results, and the label its outputs carry."""

from __future__ import annotations

from simforge.core.schemas import StrictModel

ILLUSTRATIVE_NOTE = (
    "Illustrative model output: the numbers follow from the stated equations (up to rounding) and "
    "assumptions in model units, not from data about any real economy. They show how the "
    "mechanism works, not a forecast."
)


class Equation(StrictModel):
    id: str
    text: str  # Unicode, as a person would write it
    meaning: str  # one line, in words
