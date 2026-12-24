"""Validated request and response for the IB inequality lab (Track A, module E8).

Incomes are in currency units per period for each of n equal-sized groups (any scale: only
the shares of the total matter). The bounds keep every sum far from float overflow (the total
is at most 2e13); they are not claims about which values are realistic.
"""

# ruff: noqa: RUF001 (maths symbols are the model's notation)

from __future__ import annotations

from typing import Annotated, Any, Self

from pydantic import Field, model_validator

from simforge.core.schemas import Assumption, ModelInfo, RunMetadata, StrictModel, ValidationCheck
from simforge.economy.equations import Equation

MIN_GROUPS = 2
MAX_GROUPS = 20
MAX_INCOME = 1e12
MIN_NONZERO = 1e-100  # far above subnormal numbers, which lose precision
MIN_RELATIVE = 1e-9  # a nonzero group income at least this fraction of the total keeps the
# net rate (t y - T)/y below about 1e9 in size, so it is always a finite JSON number
MAX_TAX_RATE = 0.95

StrictFloat = Annotated[float, Field(strict=True)]


class TaxBands(StrictModel):
    """Income tax in bands: each rate is paid only on the part of an income inside its band."""

    allowance: StrictFloat = Field(
        default=10.0,
        ge=0.0,
        le=MAX_INCOME,
        description="Income up to this is not taxed, on the same scale as the group incomes.",
    )
    higher_from: StrictFloat = Field(
        default=25.0,
        gt=0.0,
        le=MAX_INCOME,
        description="The higher rate is paid on income above this, on the same scale.",
    )
    higher_rate: StrictFloat = Field(
        default=0.4,
        ge=0.0,
        le=MAX_TAX_RATE,
        description="The rate on income above that; not below the main rate t.",
    )


class InequalityInputs(StrictModel):
    """Every input that determines the numbers (what is stored and replayed)."""

    income_shares: list[StrictFloat] = Field(
        default_factory=lambda: [6.0, 11.0, 16.0, 22.0, 45.0],
        min_length=MIN_GROUPS,
        max_length=MAX_GROUPS,
        description="The income of each equal-sized group (quintiles: 5 groups), poorest first, "
        "as percentages or any other scale. Sorted into ascending order if not.",
    )
    tax_rate: StrictFloat = Field(
        default=0.2,
        ge=0.0,
        le=MAX_TAX_RATE,
        description="t: the flat (proportional) income tax rate, paid by every group.",
    )
    transfer_share: StrictFloat = Field(
        default=1.0,
        ge=0.0,
        le=1.0,
        description="s: the fraction of the tax revenue returned as an equal lump-sum transfer "
        "to every group (the rest is spent outside the model).",
    )
    bands: TaxBands | None = Field(
        default=None,
        description="Tax bands. Without them every unit of income is taxed at t.",
    )

    @model_validator(mode="after")
    def _check_incomes(self) -> Self:
        total = 0.0
        for k, y in enumerate(self.income_shares, start=1):
            if y < 0:
                raise ValueError(f"income_shares[{k}] = {y:.6g} is negative: incomes must be ≥ 0")
            if y > MAX_INCOME:
                raise ValueError(f"income_shares[{k}] = {y:.6g} is above {MAX_INCOME:.0e}")
            if 0 < y < MIN_NONZERO:
                raise ValueError(
                    f"income_shares[{k}] = {y:.3g} is too close to 0 to compute with; use 0, or "
                    f"a value at least {MIN_NONZERO:.0e}"
                )
            total += y
        if total <= 0:
            raise ValueError("income_shares must not all be 0: the total income must be positive")
        for k, y in enumerate(self.income_shares, start=1):
            if 0 < y < MIN_RELATIVE * total:
                raise ValueError(
                    f"income_shares[{k}] = {y:.3g} is less than {MIN_RELATIVE:.0e} of the total "
                    f"{total:.6g}; use 0 for a group with no income"
                )
        if self.bands is not None:
            if not self.bands.higher_from > self.bands.allowance:
                raise ValueError(
                    f"the higher rate starts at {self.bands.higher_from:.6g}, which must be above "
                    f"the tax-free income {self.bands.allowance:.6g}"
                )
            if self.bands.higher_rate < self.tax_rate:
                raise ValueError(
                    f"the higher rate {self.bands.higher_rate:.6g} is below the main rate "
                    f"{self.tax_rate:.6g}: raise it, or lower the main rate"
                )
        return self


class InequalityRequest(InequalityInputs):
    save_experiment: bool = True


PRESETS: dict[str, dict[str, Any]] = {
    "made_up_quintiles": {},
    "norway": {"income_shares": [9.1, 14.4, 18.0, 22.7, 35.8]},
    "united_kingdom": {"income_shares": [7.6, 12.5, 17.0, 22.9, 40.0]},
    "brazil": {"income_shares": [3.9, 8.1, 12.8, 19.8, 55.4]},
    "south_africa": {"income_shares": [3.7, 6.9, 10.8, 19.1, 59.5]},
    "equal_shares": {"income_shares": [20.0, 20.0, 20.0, 20.0, 20.0]},
    "all_to_top_group": {"income_shares": [0.0, 0.0, 0.0, 0.0, 100.0]},
    "made_up_deciles": {
        "income_shares": [2.0, 3.0, 4.0, 5.0, 6.0, 7.0, 9.0, 11.0, 16.0, 37.0],
    },
    "tax_without_transfer": {"tax_rate": 0.3, "transfer_share": 0.0},
    "tax_bands": {"bands": {"allowance": 10.0, "higher_from": 25.0, "higher_rate": 0.4}},
}

# Income or consumption shares of each fifth of the population, mostly after taxes and benefits:
# World Bank, World Development Indicators, table 1.3 (http://wdi.worldbank.org/table/1.3), from its
# Poverty and Inequality Platform, CC BY 4.0, retrieved 2026-09-26. The World Bank's own Gini comes
# from the full survey, so it is a little above the one five groups give.
_REAL = (
    "Each fifth's real share of all income or spending, as the World Bank reports it, with most "
    "taxes and benefits already counted. The 20 % tax here comes on top. "
    "Source: World Bank."
)

PRESET_NOTES: dict[str, str] = {
    "made_up_quintiles": "Made-up quintile shares 6, 11, 16, 22, 45 %: G ≈ 0.356 before, "
    "≈ 0.285 after a 20 % tax returned in full.",
    "norway": f"Norway, 2023. {_REAL}",
    "united_kingdom": f"United Kingdom, 2021. {_REAL}",
    "brazil": f"Brazil, 2024. {_REAL}",
    "south_africa": f"South Africa, 2022. {_REAL}",
    "equal_shares": "Every group has 20 %: the Lorenz curve is the line of perfect equality, "
    "G = 0.",
    "all_to_top_group": "All income in the top fifth: G = 0.8, the largest value five equal "
    "groups can show (1 − 1/5).",
    "made_up_deciles": "Ten made-up decile shares: finer groups show more of the inequality.",
    "tax_without_transfer": "A 30 % proportional tax with nothing returned: every income "
    "shrinks by the same fraction, so the Gini does not change.",
    "tax_bands": "No tax on the first 10, 20 % on the part up to 25 and 40 % above it: a richer "
    "group pays a larger share of its income.",
}


class GroupRow(StrictModel):
    """One group, in ascending order of income."""

    rank: int = Field(description="1 = the poorest group.")
    income_before: float
    income_after: float = Field(description="Disposable income: income − tax + T.")
    share_before: float = Field(description="Fraction of total income before taxes and transfers.")
    share_after: float = Field(description="Fraction of total income after taxes and transfers.")
    tax_paid: float
    transfer_received: float
    average_tax_rate: float | None = Field(
        description="Tax paid ÷ income: t for every group without bands; null when income is 0."
    )
    net_rate: float | None = Field(
        description="(Tax paid − transfer received) ÷ pre-tax income; null when income is 0."
    )
    marginal_tax_rate: float = Field(
        description="The rate on one more unit of income: t without bands."
    )


class LorenzCurve(StrictModel):
    """Cumulative points, starting at (0, 0) and ending at (1, 1)."""

    population: list[float] = Field(description="X_k = k/n, cumulative fraction of households.")
    income_before: list[float] = Field(description="Y_k, cumulative fraction of income, before.")
    income_after: list[float] = Field(description="Y'_k, cumulative fraction of income, after.")


class InequalitySummary(StrictModel):
    n_groups: int
    gini_before: float
    gini_after: float
    gini_change: float
    bottom_share_before: float
    top_share_before: float
    bottom_net_rate: float | None = Field(description="Null when the poorest group has no income.")
    transfer_per_group: float
    tax_revenue: float


class InequalityResponse(StrictModel):
    model: ModelInfo
    parameters: InequalityInputs = Field(description="The inputs, echoed (unsorted as given).")
    units: dict[str, str]
    assumptions: list[Assumption]
    equations: list[Equation]
    groups: list[GroupRow]
    lorenz: LorenzCurve
    gini_before: float
    gini_after: float
    gini_after_closed_form: float | None = Field(
        description="G(1 − t)/(1 − t + s t), check C2. Null with bands, which have no such formula."
    )
    area_a_before: float = Field(
        description="Area between the line of perfect equality and the Lorenz curve, before (G/2)."
    )
    area_b_before: float = Field(description="Area under the Lorenz curve, before.")
    max_gini: float = Field(description="1 − 1/n: the largest Gini n equal groups can show.")
    tax_revenue: float
    transfer_per_group: float
    sorted_note: str | None = Field(description="Set when the groups were reordered.")
    rate_note: str | None = Field(description="Set when a rate is undefined (a zero income).")
    shares_change: bool = Field(
        description="True when the policy changes the income shares: t > 0, s > 0 and the "
        "incomes are not all equal (with bands, also when average rates "
        "differ). Otherwise the Lorenz curve is the same after."
    )
    policy_note: str
    summary: InequalitySummary
    checks: list[ValidationCheck]
    method_note: str
    illustrative_note: str
    metadata: RunMetadata
