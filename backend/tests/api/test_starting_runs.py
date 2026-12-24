"""The stored run each page opens on is what the server gives today for the same request.

``frontend/public/starting/<model id>.json`` holds the request a page sends for its own default
settings and the answer. A visitor sees it before pressing Run, so a stale file would show
numbers the simulator no longer gives. As in ``test_golden_digests.py`` this guards against
change; it is not evidence that the numbers are right.

The digests are equal on the machine type that wrote the files. Another CPU may round the last
bits differently, so there the values are compared to 1 part in 10^6 (or 10^-6 near zero, where
many fields are rounding residuals): the page shows at most six figures. Two models are chaotic,
where a last-bit difference grows with every collision, so for them only the shape is compared.
Some numbers are rounding, or are worked out from it, and differ between processors by far more:
what a check measured (its verdict is compared), and in the two integrator studies the order or
growth of an error that is itself near 1e-12 of the quantity. Running with only
the vector instructions of older processors moved these and no other result. Both studies' orders
and errors have their own tests against closed forms.

To rewrite the files after an intended change, see ``frontend/scripts/starting-runs.mjs``.
"""

from __future__ import annotations

import json
import math
import re
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from tests.api.test_registry import CASES

STARTING = Path(__file__).parents[3] / "frontend" / "public" / "starting"
FILES = sorted(p for p in STARTING.glob("*.json") if p.name != "samples.json")
CHAOTIC = {"physics.collisions.discs", "physics.kinetic.gas"}
MADE_OF_ROUNDING = {
    "physics.orbits.integrators": (".growth[", "_error"),
    "physics.projectile.integrators": ("_local_orders[", "_fit."),
}


def differences(stored: Any, now: Any, values: bool, path: str = "") -> list[str]:
    if isinstance(stored, dict) and isinstance(now, dict):
        if stored.keys() != now.keys():
            return [f"{path}: fields {sorted(stored.keys() ^ now.keys())}"]
        return [d for k in stored for d in differences(stored[k], now[k], values, f"{path}.{k}")]
    if not values:
        return []
    if isinstance(stored, list) and isinstance(now, list):
        if len(stored) != len(now):
            return [f"{path}: {len(stored)} items, now {len(now)}"]
        return [
            d
            for i, (a, b) in enumerate(zip(stored, now, strict=True))
            for d in differences(a, b, values, f"{path}[{i}]")
        ]
    if isinstance(stored, float) or isinstance(now, float):
        if stored is None or now is None:
            return [f"{path}: {stored} is now {now}"]
        close = math.isclose(stored, now, rel_tol=1e-6, abs_tol=1e-6)
        return [] if close else [f"{path}: {stored} is now {now}"]
    # Notes and messages can quote a rounding residual, so text is not compared.
    if isinstance(stored, str) and isinstance(now, str):
        return []
    return [] if stored == now else [f"{path}: {stored} is now {now}"]


def test_every_model_has_a_starting_run() -> None:
    # The cleaning page has nothing to run until someone adds a step.
    assert {p.stem for p in FILES} == {case[0] for case in CASES} - {"quant.data.clean"}


@pytest.mark.parametrize("file", FILES, ids=lambda p: p.stem)
def test_the_stored_run_is_what_the_server_gives(client: TestClient, file: Path) -> None:
    stored = json.loads(file.read_text())
    assert stored["request"].get("save_experiment") is not True
    answer = client.post(stored["url"], json=stored["request"])
    assert answer.status_code == 200, answer.text
    before, now = stored["response"], answer.json()
    was, digest = before.pop("metadata"), now.pop("metadata")["output_digest"]
    # A page must not offer to reopen, share or replay a run no log holds.
    assert (was["run_id"], was["experiment_saved"]) == ("starting-run", False)
    assert before["model"]["version"] == now["model"]["version"]
    if was["output_digest"] != digest:
        found = differences(before, now, values=file.stem not in CHAOTIC)
        rounding = MADE_OF_ROUNDING.get(file.stem, ())
        assert [
            d
            for d in found
            if not re.match(r"\.checks\[\d+\]\.value:", d) and not any(r in d for r in rounding)
        ] == []


def test_the_samples_file_matches_the_built_in_samples(client: TestClient) -> None:
    for sample, known in json.loads((STARTING / "samples.json").read_text()).items():
        profile = client.post(
            "/api/v1/quant/datasets/profile",
            json={"source": {"kind": "sample", "sample_id": sample}, "save_experiment": False},
        ).json()
        assert known["sha256"] == profile["dataset"]["sha256"]
        assert known["columns"] == [c["name"] for c in profile["columns"]]
