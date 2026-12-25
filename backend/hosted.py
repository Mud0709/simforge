"""Entry point of the public site (``vercel.json`` runs ``hosted:app``).

Strangers share that server, so it stores no runs: each visitor's browser keeps its own. Its
code is not a git checkout either, so the commit in each run's metadata comes from the host.
Both are set before the app is created. Anything set explicitly in the environment wins.

Idle time switches the server off, so each start should be short: only the models a visitor asks for
are imported (``OnDemand``), and two large libraries stay zipped until a run needs them.

The host installs the libraries but not this package itself, so ``src`` is put on the import path.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent / "src"))

os.environ.setdefault("SIMFORGE_RUN_STORAGE", "browser")
if commit := os.environ.get("VERCEL_GIT_COMMIT_SHA"):
    os.environ.setdefault("SIMFORGE_GIT_COMMIT", commit)

from simforge.api.app import OnDemand, create_app
from simforge.config import Settings
from simforge.packed_libraries import install

install(Path(__file__).with_name("packed_libraries.zip"))

app = OnDemand() if Settings().run_storage == "browser" else create_app()

__all__ = ["app"]
