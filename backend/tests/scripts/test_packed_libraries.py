"""The public host's build zips two libraries, and a run that needs one still gets it."""

from __future__ import annotations

import importlib.util
import os
import shutil
import subprocess
import sys
import threading
from pathlib import Path

import pytest

from simforge.packed_libraries import PackedLibraries, install

SCRIPT = Path(__file__).resolve().parents[2] / "scripts" / "slim_libraries.py"
_spec = importlib.util.spec_from_file_location("slim_libraries", SCRIPT)
assert _spec
assert _spec.loader
slim = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(slim)


@pytest.fixture
def packed(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    """A made-up library ``sf_heavy``, slimmed and packed as the host's build does it."""
    site = tmp_path / "site"
    for name, text in {
        "sf_heavy/__init__.py": "from sf_heavy.part import VALUE",
        "sf_heavy/part.py": "VALUE = 42",
        "sf_heavy/tests/test_part.py": "",
        "sf_heavy/part/tests/data.csv": "1",
        "sf_heavy-1.5.dist-info/METADATA": "Metadata-Version: 2.1\nName: sf_heavy\nVersion: 1.5\n",
        "scipy/tests/test_it.py": "",
        "scipy/__init__.py": "",
    }.items():
        (site / name).parent.mkdir(parents=True, exist_ok=True)
        (site / name).write_text(text)
    monkeypatch.setattr(slim, "PACKED", ("sf_heavy",))
    slim.drop_tests(site)
    slim.pack(site, tmp_path / "libraries.zip")
    # Nothing of it stays, not even its record: the host keeps this environment for its next build
    # and would otherwise not install it again.
    assert [p.name for p in site.iterdir()] == ["scipy"]
    assert [p.name for p in (site / "scipy").iterdir()] == ["__init__.py"]
    return tmp_path / "libraries.zip"


def test_unpacked_once_when_first_imported(packed: Path, tmp_path: Path) -> None:
    finder = PackedLibraries(packed, tmp_path)
    assert finder.names == {"sf_heavy"}
    assert finder.find_spec("something_else", None) is None
    assert finder.find_spec("part", ["sf_heavy"]) is None
    assert not finder.target.exists()

    found = []
    threads = [
        threading.Thread(target=lambda: found.append(finder.find_spec("sf_heavy", None)))
        for _ in range(8)
    ]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert {spec.origin for spec in found if spec} == {str(finder.target / "sf_heavy/__init__.py")}
    assert len(found) == 8
    assert not list(finder.target.rglob("tests"))
    # The compiled code travels too: the host's disk keeps none that is made later.
    assert len(list(finder.target.rglob("*.pyc"))) == 2


def test_another_process_may_unpack_first(
    packed: Path, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    finder = PackedLibraries(packed, tmp_path)
    before = set(tmp_path.iterdir())

    def full_disk(*_: object) -> None:
        raise OSError("No space left on device")

    with monkeypatch.context() as m:
        m.setattr("os.replace", full_disk)
        with pytest.raises(OSError, match="No space"):
            finder.find_spec("sf_heavy", None)
        assert set(tmp_path.iterdir()) == before  # nothing half-made stays on the small disk

    move = os.replace

    def beaten(partial: Path, target: Path) -> None:
        shutil.copytree(partial, target)  # the other process
        move(partial, target)

    monkeypatch.setattr("os.replace", beaten)
    spec = finder.find_spec("sf_heavy", None)
    assert spec
    assert spec.origin == str(finder.target / "sf_heavy/__init__.py")
    assert set(tmp_path.iterdir()) == before | {finder.target}


def test_an_ordinary_import_finds_it_and_its_version(packed: Path, tmp_path: Path) -> None:
    code = (
        "import sys; from pathlib import Path; from simforge.packed_libraries import install; "
        "install(Path(sys.argv[1])); from importlib.metadata import version; "
        "print(version('sf_heavy')); import sf_heavy; print(sf_heavy.VALUE)"
    )
    out = subprocess.run(
        [sys.executable, "-c", code, str(packed)],
        env=os.environ | {"TMPDIR": str(tmp_path)},
        capture_output=True,
        text=True,
        check=True,
        timeout=60,
    )
    assert out.stdout.split() == ["1.5", "42"]


def test_a_copy_of_your_own_has_nothing_packed(tmp_path: Path) -> None:
    before = list(sys.meta_path)
    install(tmp_path / "none.zip")
    assert sys.meta_path == before


def test_the_script_refuses_to_touch_an_ordinary_environment() -> None:
    env = {k: v for k, v in os.environ.items() if k != "VERCEL"}
    out = subprocess.run(
        [sys.executable, str(SCRIPT)], env=env, capture_output=True, text=True, timeout=60
    )
    assert out.returncode != 0
    assert "Only for the public host" in out.stderr
