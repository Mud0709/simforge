#!/usr/bin/env python3
"""Let a local Claude Code session in this repository use the author's Obsidian vault.

Run once on the author's Mac, from the repository folder:

    python3 scripts/connect_vault.py

It adds the vault (default `~/Brain`) to `.claude/settings.local.json`, which is personal,
never committed and never present in cloud sessions:
- `additionalDirectories`: the session may read and write files in the vault;
- `allow`: no permission prompt for reading the vault or editing `Machine/` (Claude's side);
- `deny`: the private Apple Notes folder can never be read or edited (vault rule 10).

Existing settings are kept; running it twice changes nothing. Exits 1, writing nothing, when
the vault has no `Machine/` folder (wrong path, or not the author's machine).
What a session does with the vault is in docs/LOCAL_PAIRING.md.

Usage: python3 scripts/connect_vault.py [--vault PATH]
Standard library only.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SETTINGS = ROOT / ".claude" / "settings.local.json"
PRIVATE = "Imports/Apple Notes/_Private"


def rules(vault: Path) -> dict[str, list[str]]:
    v = vault.as_posix()
    # "//" starts an absolute path in a permission rule; Edit rules also cover Write.
    return {
        "additionalDirectories": [v],
        "allow": [f"Read(/{v}/**)", f"Edit(/{v}/Machine/**)"],
        "deny": [f"Read(/{v}/{PRIVATE}/**)", f"Edit(/{v}/{PRIVATE}/**)"],
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--vault", default="~/Brain", help="vault folder (default ~/Brain)")
    vault = Path(parser.parse_args(argv).vault).expanduser().resolve()
    if not (vault / "Machine").is_dir():
        print(f"No Machine/ folder in {vault}: nothing written. Is the vault path right?")
        return 1

    settings = json.loads(SETTINGS.read_text()) if SETTINGS.exists() else {}
    permissions = settings.setdefault("permissions", {})
    added = 0
    for key, values in rules(vault).items():
        current = permissions.setdefault(key, [])
        for value in values:
            if value not in current:
                current.append(value)
                added += 1
    SETTINGS.parent.mkdir(exist_ok=True)
    SETTINGS.write_text(json.dumps(settings, indent=2) + "\n")
    print(f"Vault {vault}: {added} setting(s) added to {SETTINGS.relative_to(ROOT)}.")
    print("Restart Claude Code in this folder for it to take effect.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
