"""scripts/connect_vault.py: gives a local session the vault, never the private notes.

The script is copied into a temporary repository layout so the real
`.claude/settings.local.json` is never touched. Expectations come from the vault's rules
(Machine/ is Claude's side; `Imports/Apple Notes/_Private/` is never opened) and from the
permission-rule syntax (`//` starts an absolute path), not from the script's output.
"""

from __future__ import annotations

import json
import shutil
import subprocess
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[3]


def setup(tmp_path: Path, with_machine: bool = True) -> tuple[Path, Path]:
    repo = tmp_path / "repo"
    (repo / "scripts").mkdir(parents=True)
    shutil.copy(ROOT / "scripts" / "connect_vault.py", repo / "scripts")
    vault = tmp_path / "Brain"
    (vault / "Machine" if with_machine else vault).mkdir(parents=True)
    return repo, vault


def run(repo: Path, vault: Path) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        ["python3", str(repo / "scripts" / "connect_vault.py"), "--vault", str(vault)],
        capture_output=True,
        text=True,
        check=False,
    )


def settings(repo: Path) -> dict[str, Any]:
    data: dict[str, Any] = json.loads((repo / ".claude" / "settings.local.json").read_text())
    return data


def test_refuses_a_folder_without_machine(tmp_path: Path) -> None:
    repo, vault = setup(tmp_path, with_machine=False)
    assert run(repo, vault).returncode == 1
    assert not (repo / ".claude" / "settings.local.json").exists()


def test_grants_vault_and_machine_edits_and_denies_private(tmp_path: Path) -> None:
    repo, vault = setup(tmp_path)
    assert run(repo, vault).returncode == 0
    v = vault.resolve().as_posix()
    perms = settings(repo)["permissions"]
    assert perms["additionalDirectories"] == [v]
    assert f"Read(/{v}/**)" in perms["allow"]
    assert f"Edit(/{v}/Machine/**)" in perms["allow"]
    assert not any(r.startswith("Edit") and "Machine" not in r for r in perms["allow"])
    private = f"/{v}/Imports/Apple Notes/_Private/**"
    assert f"Read({private})" in perms["deny"]
    assert f"Edit({private})" in perms["deny"]


def test_keeps_existing_settings_and_is_idempotent(tmp_path: Path) -> None:
    repo, vault = setup(tmp_path)
    (repo / ".claude").mkdir()
    existing = {"model": "x", "permissions": {"allow": ["Bash(ls)"]}}
    (repo / ".claude" / "settings.local.json").write_text(json.dumps(existing))
    assert run(repo, vault).returncode == 0
    first = settings(repo)
    assert run(repo, vault).returncode == 0
    assert settings(repo) == first
    assert first["model"] == "x"
    assert first["permissions"]["allow"][0] == "Bash(ls)"
    assert len(first["permissions"]["allow"]) == 3
