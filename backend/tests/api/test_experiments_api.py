import pytest
from fastapi.testclient import TestClient

SIM = "/api/v1/physics/projectile/simulate"


def test_saved_run_is_listed_and_retrievable(client: TestClient) -> None:
    run = client.post(SIM, json={"parameters": {"mass": 2.5}}).json()
    run_id = run["metadata"]["run_id"]

    listed = client.get("/api/v1/experiments").json()
    assert [e["run_id"] for e in listed] == [run_id]

    record = client.get(f"/api/v1/experiments/{run_id}").json()
    assert record["inputs"]["parameters"]["mass"] == 2.5
    assert record["input_hash"] == run["metadata"]["input_hash"]
    assert record["summary"]["analytical"]["range"] == run["analytical"]["range"]
    assert record["environment"]["numpy_version"] == run["metadata"]["numpy_version"]


def test_unsaved_run_is_not_recorded(client: TestClient) -> None:
    client.post(SIM, json={"save_experiment": False})
    assert client.get("/api/v1/experiments").json() == []


def test_list_is_newest_first_and_filterable(client: TestClient) -> None:
    ids = [client.post(SIM, json={}).json()["metadata"]["run_id"] for _ in range(3)]
    listed = client.get("/api/v1/experiments", params={"limit": 2}).json()
    assert [e["run_id"] for e in listed] == ids[::-1][:2]
    assert client.get("/api/v1/experiments", params={"model_id": "nope"}).json() == []


def test_unknown_experiment_is_404(client: TestClient) -> None:
    assert client.get("/api/v1/experiments/does-not-exist").status_code == 404


@pytest.mark.parametrize(
    ("method", "path", "body"),
    [
        ("PATCH", "/api/v1/experiments/{run_id}", b'{"name": "\\ud800"}'),
        ("PATCH", "/api/v1/experiments/{run_id}", b'{"name": "\\uDFFF\\uD83D"}'),
        ("PATCH", "/api/v1/experiments/{run_id}", b'{"name": "\xed\xa0\x80"}'),  # raw bytes
        ("PATCH", "/api/v1/experiments/{run_id}", '{"name": "\\ud800"}'.encode("utf-16")),
        ("POST", SIM, b'{"\\ud800": 1}'),
        (
            "POST",
            "/api/v1/quant/stats/correlation",
            b'{"source": {"kind": "sample", "sample_id": "ar1_series"},'
            b' "columns": ["\\ud800", "b"]}',
        ),
        (
            "POST",
            "/api/v1/quant/datasets/profile",
            b'{"source": {"kind": "sample", "sample_id": "messy_survey"},'
            b' "options": {"missing_markers": ["\\ud800"]}, "save_experiment": true}',
        ),
    ],
)
def test_half_a_character_is_refused_not_a_500(
    client: TestClient, method: str, path: str, body: bytes
) -> None:
    run_id = client.post(SIM, json={}).json()["metadata"]["run_id"]
    r = client.request(
        method,
        path.format(run_id=run_id),
        content=body,
        headers={"Content-Type": "application/json"},
    )
    assert r.status_code == 422, r.text
    assert "half a character" in r.json()["detail"]
    assert len(client.get("/api/v1/experiments").json()) == 1  # nothing was saved


def test_a_whole_character_written_as_two_escapes_is_kept(client: TestClient) -> None:
    run_id = client.post(SIM, json={}).json()["metadata"]["run_id"]
    r = client.request(
        "PATCH",
        f"/api/v1/experiments/{run_id}",
        content=b'{"name": "\\ud83d\\ude80"}',
        headers={"Content-Type": "application/json"},
    )
    assert r.status_code == 200, r.text
    assert "\U0001f680" in client.get(f"/api/v1/experiments/{run_id}").text


def test_an_offset_beyond_the_database_range_is_refused(client: TestClient) -> None:
    assert client.get("/api/v1/experiments", params={"offset": 10**20}).status_code == 422
    assert client.get("/api/v1/experiments", params={"offset": 10**9}).json() == []
