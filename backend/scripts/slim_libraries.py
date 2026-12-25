"""Make the libraries small enough for the public host to pack them into the server.

Above 225 MB the host leaves the libraries out and downloads them at every start, which took 2.2 to
2.5 s of a visitor's first run (its log, 2026-12-25). So its build (``pyproject.toml``) runs this:

- the libraries' own tests go, about 50 MB that nothing here imports;
- pandas and statsmodels, which only a few Quant pages use, are zipped. ``hosted.py`` unpacks them
  when a run first imports one.

It deletes files from the environment it runs in, so it refuses to run anywhere else.
"""

from __future__ import annotations

import compileall
import os
import shutil
import sys
import zipfile
from pathlib import Path
from py_compile import PycInvalidationMode

BACKEND = Path(__file__).resolve().parents[1]
PACKED = ("pandas", "statsmodels")


def drop_tests(site: Path) -> None:
    for library in ("numpy", "scipy", *PACKED):
        for folder in sorted((site / library).rglob("tests")):
            if folder.is_dir():
                shutil.rmtree(folder)


def pack(site: Path, target: Path) -> None:
    """Move the ``PACKED`` libraries from ``site`` to the zip file, with their compiled code."""
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as z:
        for library in PACKED:
            # Unpacking changes the files' dates, so the compiled code must not depend on them.
            compileall.compile_dir(
                site / library,
                quiet=2,
                force=True,
                invalidation_mode=PycInvalidationMode.UNCHECKED_HASH,
            )
            # The record of the installation goes too. The host keeps this environment for its next
            # build, and with the record there the library would count as still installed.
            for folder in (site / library, *site.glob(f"{library}-*.dist-info")):
                for f in sorted(folder.rglob("*")):
                    if f.is_file():
                        z.write(f, f.relative_to(site))
                shutil.rmtree(folder)


if __name__ == "__main__":
    if not os.environ.get("VERCEL"):
        sys.exit("Only for the public host's build: this deletes files from the environment.")
    site = Path(sys.prefix) / "lib" / f"python3.{sys.version_info.minor}" / "site-packages"
    drop_tests(site)
    pack(site, BACKEND / "packed_libraries.zip")
