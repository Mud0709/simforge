"""Registry entries for the IB Foundations modules that share the kit's response shape."""

from __future__ import annotations

from collections.abc import Callable
from types import ModuleType
from typing import Any

from simforge.api.runs import ModelEntry, Tolerance
from simforge.core.schemas import RunMetadata, StrictModel
from simforge.foundations.kit import KitResponse, KitRun

LABEL = Tolerance.exact("A label, a count or a yes/no: compared exactly.")
ARITHMETIC = Tolerance.exact(
    "Only + - * /, min and max on floats in a fixed order: IEEE 754 rounds each operation "
    "correctly, so a replay on any CPU gives the same bits."
)


def exact(inputs: dict[str, Any], summary: dict[str, Any]) -> dict[str, Tolerance]:
    """For modules of + - * / only."""
    return {"*": ARITHMETIC}


def rounding(
    scale: Callable[[dict[str, Any]], float] = lambda inputs: 0.0,
) -> Callable[[dict[str, Any], dict[str, Any]], dict[str, Tolerance]]:
    """For modules that use sin, exp or a library routine: 1e-12, with a floor for values that
    can come out near 0 (``scale``, from the inputs)."""

    def rules(inputs: dict[str, Any], summary: dict[str, Any]) -> dict[str, Tolerance]:
        number = Tolerance(
            relative=1e-12,
            absolute=1e-12 * scale(inputs),
            reason="Rounding only: library functions can differ in the last bits between machines.",
        )
        return {k: number if isinstance(v, float) else LABEL for k, v in summary.items()}

    return rules


def kit_entry[Req: StrictModel, Res: KitResponse](
    module: ModuleType,
    request_type: type[Req],
    inputs_type: type[StrictModel],
    response_type: type[Res],
    headline: Callable[[dict[str, Any]], str],
    tolerances: Callable[[dict[str, Any], dict[str, Any]], dict[str, Tolerance]] = exact,
) -> ModelEntry[Req, Res, KitRun[Any, Any]]:
    fields = set(inputs_type.model_fields)

    def respond(request: Req, r: KitRun[Any, Any], metadata: RunMetadata) -> Res:
        return response_type.model_validate(
            {
                "model": module.MODEL_INFO,
                "parameters": inputs_type.model_validate(request.model_dump(include=fields)),
                "units": module.UNITS,
                "assumptions": module.ASSUMPTIONS,
                "equations": module.EQUATIONS,
                "result": r.result,
                "summary": r.summary,
                "lines": r.lines,
                "checks": r.checks,
                "notes": r.notes,
                "method_note": module.METHOD_NOTE,
                "metadata": metadata,
            }
        )

    return ModelEntry(
        info=module.MODEL_INFO,
        request_type=request_type,
        compute=module.run,
        inputs=lambda req, _: req.model_dump(include=fields),
        summary=lambda r: r.summary.model_dump(),
        respond=respond,
        elapsed_ms=lambda r: r.elapsed_ms,
        rebuild=lambda inputs, _: request_type.model_validate({**inputs, "save_experiment": False}),
        tolerances=tolerances,
        headline=headline,
    )
