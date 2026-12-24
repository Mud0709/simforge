"""Request and response of IB module Q4, conditional probability (Maths AA 4.6, 4.11, 4.13)."""

from __future__ import annotations

from fractions import Fraction
from typing import Any, Literal, Self

from pydantic import Field, model_validator

from simforge.core.schemas import StrictModel
from simforge.foundations.kit import KitInputs, KitResponse, Num

MAX_COUNT = 10**9


def _chance(default: float, description: str) -> Any:
    return Field(default=default, ge=0, le=1, description=description)


def _count(default: int, description: str) -> Any:
    return Field(default=default, ge=0, le=MAX_COUNT, strict=True, description=description)


def typed(x: float) -> Fraction:
    """The decimal as it was typed: 0.1 is one tenth, not the nearest binary number."""
    return Fraction(repr(x))


class ProbabilityInputs(KitInputs):
    kind: Literal["test", "table", "three"] = Field(
        default="test",
        description="A test for an illness, a group counted twice, or three possible sources (HL).",
    )
    base: Num = _chance(0.01, "P(A): the share of people who are ill.")
    hit: Num = _chance(0.9, "P(B|A): the chance that an ill person tests positive.")
    false_alarm: Num = _chance(0.09, "P(B|A'): the chance that a healthy person tests positive.")
    both: int = _count(18, "People in A and in B.")
    only_a: int = _count(12, "People in A but not in B.")
    only_b: int = _count(22, "People in B but not in A.")
    neither: int = _count(28, "People in neither.")
    share_1: Num = _chance(0.5, "Share of all items that come from source 1.")
    share_2: Num = _chance(0.3, "Share from source 2. Source 3 makes the rest.")
    chance_1: Num = _chance(0.01, "Chance that an item from source 1 is faulty.")
    chance_2: Num = _chance(0.02, "Chance that an item from source 2 is faulty.")
    chance_3: Num = _chance(0.05, "Chance that an item from source 3 is faulty.")

    def cells(self) -> list[tuple[Fraction, Fraction]]:
        """For A and not A, or for each source: the exact chances of it with B, and without B."""
        if self.kind == "table":
            total = self.both + self.only_a + self.only_b + self.neither
            return [
                (Fraction(self.both, total), Fraction(self.only_a, total)),
                (Fraction(self.only_b, total), Fraction(self.neither, total)),
            ]
        if self.kind == "test":
            a = typed(self.base)
            branches = [(a, typed(self.hit)), (1 - a, typed(self.false_alarm))]
        else:
            first, second = typed(self.share_1), typed(self.share_2)
            branches = [
                (first, typed(self.chance_1)),
                (second, typed(self.chance_2)),
                (1 - first - second, typed(self.chance_3)),
            ]
        return [(p * b, p * (1 - b)) for p, b in branches]

    @model_validator(mode="after")
    def _the_clue_can_happen(self) -> Self:
        if self.kind == "table" and self.both + self.only_a + self.only_b + self.neither == 0:
            raise ValueError("count at least one person")
        if self.kind == "three" and typed(self.share_1) + typed(self.share_2) > 1:
            raise ValueError(
                "sources 1 and 2 can't make more than everything: their shares must add up to 1 "
                "or less"
            )
        if sum(with_b for with_b, _ in self.cells()) == 0:
            clue = {
                "test": "nobody ever tests positive",
                "table": "nobody is in B",
                "three": "no item is ever faulty",
            }[self.kind]
            raise ValueError(f"{clue}, so there is no chance to work out given that it happened")
        return self


class ProbabilityRequest(ProbabilityInputs):
    save_experiment: bool = True


class Branch(StrictModel):
    """A, not A, or one of the sources."""

    chance: float = Field(description="Before the clue.")
    clue_chance: float | None = Field(
        description="Chance of B given this branch; null when the branch never happens."
    )
    with_clue: float = Field(description="Chance of this branch and B together.")
    after: float = Field(description="Given B: with_clue / P(B).")


class ProbabilityResult(StrictModel):
    branches: list[Branch] = Field(description="A and not A; or sources 1 to 3.")
    p_a: float = Field(description="P(A), or the chance of source 1.")
    p_b: float
    p_both: float = Field(description="P(A and B).")
    p_either: float = Field(description="P(A or B).")
    a_given_b: float
    product: float = Field(description="P(A) x P(B): equal to P(A and B) when independent.")
    independent: bool = Field(description="Decided with exact fractions, not rounded numbers.")
    people: list[list[int]] = Field(
        description="A crowd split like the chances: with B and without B, for each branch."
    )
    crowd: int = Field(description="How many people the crowd has.")
    rounded: bool = Field(description="The split had to be rounded to whole people.")


class ProbabilitySummary(StrictModel):
    kind: str
    p_a: float
    p_b: float
    p_both: float
    a_given_b: float
    independent: bool


class ProbabilityResponse(KitResponse):
    parameters: ProbabilityInputs
    result: ProbabilityResult
    summary: ProbabilitySummary
