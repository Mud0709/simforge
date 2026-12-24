"""Every practice question's worked answer against the model it belongs to.

The working in ``frontend/src/lib/practice/questions.json`` is done by hand from the IB formulas,
with the rounded numbers a student would write down. Each question also gives the settings that
describe it (``check.run``) and the number of the model's answer it asks for (``check.read``).
Here the model is run on those settings, so a wrong step, unit or sign in the working fails.
The frontend tests check the arithmetic of every printed step.
"""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

FRONTEND = Path(__file__).parents[3] / "frontend"
QUESTIONS = json.loads((FRONTEND / "src/lib/practice/questions.json").read_text())


def read(answer: Any, path: str) -> float:
    for key in path.split("."):
        answer = answer[int(key)] if isinstance(answer, list) else answer[key]
    return float(answer)


def test_every_foundations_page_has_a_question() -> None:
    pages = {p.stem for p in (FRONTEND / "public/starting").glob("*.foundations.*.json")}
    assert {q["model"] for q in QUESTIONS} == pages
    assert len({q["id"] for q in QUESTIONS}) == len(QUESTIONS)


@pytest.mark.parametrize("question", QUESTIONS, ids=lambda q: q["id"])
def test_the_worked_answer_is_the_models(client: TestClient, question: dict[str, Any]) -> None:
    model, check = question["model"], question["check"]
    url = json.loads((FRONTEND / f"public/starting/{model}.json").read_text())["url"]
    response = client.post(url, json=check["run"])
    assert response.status_code == 200, response.text
    value = read(response.json(), check["read"]) * check.get("scale", 1)
    if question.get("size"):
        value = abs(value)  # the question asks for a size, or accepts either sign (PED)
    expected = abs(question["answer"]) if question.get("size") else question["answer"]
    # Answers are given to 3 figures, which moves them by up to 1 part in 200, and the working
    # carries 4 figures and rounded constants (G = 6.67e-11, c = 3.00e5 km/s).
    assert math.isclose(expected, value, rel_tol=5e-3), f"{expected} against {value}"
    # The settings must be the question's: `when` names the case the page shows it for.
    for path, wanted in question.get("when", {}).items():
        found: Any = response.json()
        for key in path.split("."):
            found = found[key]
        assert found == wanted


@pytest.mark.parametrize("question", QUESTIONS, ids=lambda q: q["id"])
def test_the_common_slip_is_a_different_answer(question: dict[str, Any]) -> None:
    """The page accepts answers within 1%, so a slip must be further away than that."""
    if slip := question.get("slip"):
        assert not math.isclose(slip["value"], question["answer"], rel_tol=0.02)
