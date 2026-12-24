"""Base schema types shared by every model.

Every request and result schema in SimForge derives from :class:`StrictModel`, so
these guarantees hold everywhere without each model re-implementing them:

* unknown fields are rejected (a typo such as ``"masss"`` is an error, not a silent default);
* ``NaN`` and ``±inf`` are rejected for every float field — Python's ``json`` module
  happily parses the non-standard literals ``NaN`` and ``Infinity``, so this has to be
  enforced explicitly;
* ``true`` is never read as the number 1, which Pydantic would do by default;
* instances are immutable once validated.
"""

from __future__ import annotations

from typing import Any, Literal, get_args

from pydantic import BaseModel, ConfigDict, Field, model_validator


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False, frozen=True)

    # On the whole model, because a field that tells variants apart may not have a validator of
    # its own. The boolean becomes the word it was, so the field itself refuses it, by name.
    @model_validator(mode="before")
    @classmethod
    def _no_boolean_as_number(cls, data: Any) -> Any:
        if not isinstance(data, dict):
            return data
        words: dict[str, str] = {}
        for name, value in data.items():
            if isinstance(value, bool) and name in cls.model_fields:
                kind = cls.model_fields[name].annotation
                kinds = {kind, *get_args(kind)}
                if kinds & {int, float} and bool not in kinds:
                    words[name] = str(value).lower()
        return {**data, **words} if words else data


class ModelInfo(StrictModel):
    """Identifies exactly which model (and which version of its equations) produced a result."""

    id: str = Field(description="Stable dotted identifier, e.g. 'physics.projectile'.")
    version: str = Field(description="Semantic version of the model's equations and outputs.")
    name: str
    description: str


class Assumption(StrictModel):
    """A modelling assumption, stated so a reader can judge when the model stops applying."""

    id: str
    statement: str


class RunMetadata(StrictModel):
    """Everything needed to reproduce (or audit) a single run."""

    run_id: str = Field(description="Unique identifier for this run (UUID4).")
    created_at: str = Field(description="UTC timestamp, ISO 8601.")
    input_hash: str = Field(
        description="SHA-256 of the canonical JSON of the validated inputs. Identical inputs "
        "produce identical hashes, so repeated runs can be grouped and compared."
    )
    output_digest: str = Field(
        description="SHA-256 of the canonical JSON of this response without its metadata "
        "(keys sorted, no whitespace). Equal digests mean bit-identical outputs; anyone can "
        "recompute it from the response."
    )
    simforge_version: str
    git_commit: str = Field(
        description="Commit of the code that ran ('-dirty' if the checkout had changes; "
        "'unknown' if it could not be determined)."
    )
    python_implementation: str
    python_version: str
    numpy_version: str
    scipy_version: str
    platform: str
    cpu: str = Field(description="Processor model; another CPU can change the last bits.")
    elapsed_ms: float = Field(description="Wall-clock compute time. Not reproducible by nature.")
    experiment_saved: bool
    saved_run: str | None = Field(
        default=None,
        description="Only from a server that stores no runs, for a saved run: the run as "
        "GET /experiments/{run_id} would show it, for the browser to keep. It is JSON text, to "
        "be kept and sent back unchanged: JavaScript would rewrite 1.0 as 1, and the inputs "
        "would no longer match their hash.",
    )


class ValidationCheck(StrictModel):
    """A diagnostic of this run. Proofs and grid evidence live in the tests and docs."""

    id: str
    label: str
    value: float
    threshold: float | None = Field(description="Pass if value <= threshold; None = info only.")
    passed: bool | None
    kind: Literal["exact_identity", "numerical_diagnostic", "statistical_test", "informational"]
    note: str
