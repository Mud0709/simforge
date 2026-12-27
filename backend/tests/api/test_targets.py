"""Every target a page sets (``frontend/src/lib/targets/targets.json``) against its model.

Each target stores one solution, worked out by hand or by a sum in the comments below. The model is
run on it here: it must meet every goal and keep every rule, so no page sets a target that can't be
reached. The page's starting run must miss, so no target is met before anyone has done anything.

By hand: turning at 3 s needs u = -3a; back at Start after T needs u = -aT/2; the most power leaves
a cell when the resistors together equal its internal resistance, P = V²/4r = 36 W; revenue from
Q = 1300 - 50P is greatest at P = 13, where it is 8450; the counts are the digits of π.
"""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

FRONTEND = Path(__file__).parents[3] / "frontend"
TARGETS = json.loads((FRONTEND / "src/lib/targets/targets.json").read_text())


def at(answer: Any, path: str) -> Any:
    for key in path.split("."):
        answer = answer[int(key)] if isinstance(answer, list) else answer[key]
    return answer


def met(answer: Any, goal: dict[str, Any]) -> bool:
    values = [at(answer, path) for path in goal["read"]]
    if any(v is None for v in values):
        return False
    value = math.prod(values)
    if "value" in goal:
        return abs(value - goal["value"]) <= goal["within"]
    return value >= goal["least"] if "least" in goal else value <= goal["most"]


def starting(model: str) -> dict[str, Any]:
    return json.loads((FRONTEND / f"public/starting/{model}.json").read_text())  # type: ignore[no-any-return]


def test_target_ids_are_unique() -> None:
    assert len({t["id"] for t in TARGETS}) == len(TARGETS)


@pytest.mark.parametrize("target", TARGETS, ids=lambda t: t["id"])
def test_the_solution_reaches_the_target(client: TestClient, target: dict[str, Any]) -> None:
    response = client.post(starting(target["model"])["url"], json=target["solution"])
    assert response.status_code == 200, response.text
    assert all(met(response.json(), goal) for goal in target["goals"])
    for path, wanted in target.get("keep", {}).items():
        assert at(target["solution"], path) == wanted


@pytest.mark.parametrize("target", TARGETS, ids=lambda t: t["id"])
def test_the_starting_run_misses(target: dict[str, Any]) -> None:
    answer = starting(target["model"])["response"]
    assert not all(met(answer, goal) for goal in target["goals"])
