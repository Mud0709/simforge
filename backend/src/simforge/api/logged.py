"""A stored run as the experiment log shows it: the record plus what its model says of it."""

from __future__ import annotations

from typing import TYPE_CHECKING, Any

from pydantic import Field

from simforge.persistence.experiments import ExperimentRecord

if TYPE_CHECKING:  # runs.py imports this module
    from simforge.api.runs import ModelEntry


class LoggedRun(ExperimentRecord):
    """A stored run as the log shows it: the record plus its lab and a one-line headline."""

    lab: str = Field(description="The lab, from the model id: physics, economy or quant.")
    headline: str = Field(description="One line written by the model; '—' if unavailable.")
    replay_needs_file: bool = Field(
        description="True if replaying needs the user to supply a file again (an upload)."
    )
    replay_needs_recipe: bool = Field(
        default=False,
        description="True if replaying needs the user to supply a cleaning recipe again.",
    )


def _headline(entry: ModelEntry[Any, Any, Any], summary: dict[str, Any]) -> str:
    try:
        return entry.headline(summary)
    except (KeyError, TypeError, ValueError, ArithmeticError):  # an older or tampered summary
        return "—"


def _needs_file(entry: ModelEntry[Any, Any, Any], inputs: dict[str, Any]) -> bool:
    try:
        return entry.replay_needs_file(inputs)
    except (KeyError, TypeError):  # an older inputs shape
        return False


def _needs_recipe(entry: ModelEntry[Any, Any, Any], inputs: dict[str, Any]) -> bool:
    try:
        return entry.replay_needs_recipe(inputs)
    except (KeyError, TypeError):  # an older inputs shape
        return False


def logged_run(entry: ModelEntry[Any, Any, Any] | None, record: ExperimentRecord) -> LoggedRun:
    """``entry`` is None for a model this version of SimForge no longer has."""
    return LoggedRun(
        **record.model_dump(),
        lab=record.model_id.split(".", 1)[0],
        headline="—" if entry is None else _headline(entry, record.summary),
        replay_needs_file=entry is not None and _needs_file(entry, record.inputs),
        replay_needs_recipe=entry is not None and _needs_recipe(entry, record.inputs),
    )
