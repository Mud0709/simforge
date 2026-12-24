"""Request and response of IB module Q5, expected value and fair games (Maths AA 4.7)."""

from __future__ import annotations

from typing import Any, Self

from pydantic import Field, model_validator

from simforge.core.schemas import StrictModel
from simforge.foundations.kit import KitInputs, KitResponse, Num
from simforge.foundations.quant.distributions.schemas import MAX_SEED
from simforge.foundations.quant.probability.schemas import typed


def _prize(default: float, n: int) -> Any:
    return Field(default=default, ge=0, le=1e6, description=f"Prize {n}, in $.")


def _chance(default: float, n: int) -> Any:
    return Field(default=default, ge=0, le=1, description=f"Chance of prize {n}.")


class ExpectedValueInputs(KitInputs):
    price: Num = Field(default=3.0, ge=0, le=1e6, description="Price of one game, in $.")
    prize_1: Num = _prize(0.0, 1)
    chance_1: Num = _chance(0.5, 1)
    prize_2: Num = _prize(2.0, 2)
    chance_2: Num = _chance(0.3, 2)
    prize_3: Num = _prize(5.0, 3)
    chance_3: Num = _chance(0.15, 3)
    prize_4: Num = Field(
        default=20.0, ge=0, le=1e6, description="Prize 4, in $. It has the rest of the chance."
    )
    games: int = Field(
        default=1000, ge=10, le=100_000, description="How many games the computer plays."
    )
    seed: int = Field(
        default=1, ge=0, le=MAX_SEED, description="Picks the luck: the same seed repeats it."
    )

    @model_validator(mode="after")
    def _chances_fit(self) -> Self:
        if typed(self.chance_1) + typed(self.chance_2) + typed(self.chance_3) > 1:
            raise ValueError(
                "the chances of prizes 1 to 3 add up to more than 1; prize 4 gets what is left, so "
                "lower one of them"
            )
        return self


class ExpectedValueRequest(ExpectedValueInputs):
    save_experiment: bool = True


class ExpectedValueResult(StrictModel):
    chances: list[float] = Field(description="Of prizes 1 to 4.")
    expected: float = Field(description="E(X), the average prize over very many games, in $.")
    gain: float = Field(description="E(X) less the price: what a game gives you on average, in $.")
    fair: bool = Field(description="The gain is exactly 0, decided with exact fractions.")
    variance: float
    spread: float = Field(description="Standard deviation of one prize, in $.")
    won: list[int] = Field(description="How often each prize came up in the played games.")
    average: float = Field(description="Average prize of the played games, in $.")
    balance: float = Field(description="Prizes less prices over all the played games, in $.")
    typical_gap: float = Field(
        description="How far such an average usually is from E(X): spread / √games."
    )
    first: list[int] = Field(description="Which prize the first games gave, 0 to 3.")


class ExpectedValueSummary(StrictModel):
    expected: float
    gain: float
    fair: bool
    average: float


class ExpectedValueResponse(KitResponse):
    parameters: ExpectedValueInputs
    result: ExpectedValueResult
    summary: ExpectedValueSummary
