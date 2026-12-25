"""Import libraries that the public host keeps zipped until a run needs them.

``scripts/slim_libraries.py`` makes the zip file and says why. A copy of your own has none.
"""

from __future__ import annotations

import os
import sys
import tempfile
import threading
import zipfile
from collections.abc import Sequence
from importlib.abc import MetaPathFinder
from importlib.machinery import ModuleSpec, PathFinder
from pathlib import Path
from types import ModuleType


class PackedLibraries(MetaPathFinder):
    """Python asks this last, after not finding a module: unpack the zip if it holds it."""

    def __init__(self, packed: Path, unpack_in: Path | None = None) -> None:
        self.packed = packed
        self.target = (unpack_in or Path(tempfile.gettempdir())) / "simforge-libraries"
        with zipfile.ZipFile(packed) as z:
            self.names = {name.split("/")[0] for name in z.namelist()}
        self._lock = threading.Lock()

    def _unpack(self) -> None:
        with self._lock:
            if self.target.is_dir():
                return
            # Under another name until it is complete.
            partial = Path(tempfile.mkdtemp(dir=self.target.parent))
            with zipfile.ZipFile(self.packed) as z:
                z.extractall(partial)
            os.replace(partial, self.target)

    def find_spec(
        self, fullname: str, path: Sequence[str] | None, target: ModuleType | None = None
    ) -> ModuleSpec | None:
        if path is not None or fullname not in self.names:
            return None
        self._unpack()
        return PathFinder.find_spec(fullname, [str(self.target)])


def install(packed: Path) -> None:
    if packed.exists():
        sys.meta_path.append(PackedLibraries(packed))
