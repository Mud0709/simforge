"""Import libraries that the public host keeps zipped until a run needs them.

``scripts/slim_libraries.py`` makes the zip file and says why. A copy of your own has none.
"""

from __future__ import annotations

import os
import shutil
import sys
import tempfile
import threading
import zipfile
from collections.abc import Iterable, Sequence
from importlib.machinery import ModuleSpec, PathFinder
from importlib.metadata import Distribution, DistributionFinder, MetadataPathFinder
from pathlib import Path
from types import ModuleType


class PackedLibraries(DistributionFinder):
    """Python asks this last for a module or a version. Unpacks the zip if it holds it."""

    def __init__(self, packed: Path, unpack_in: Path | None = None) -> None:
        self.packed = packed
        self.target = (unpack_in or Path(tempfile.gettempdir())) / "simforge-libraries"
        with zipfile.ZipFile(packed) as z:
            tops = {name.split("/")[0] for name in z.namelist()}
        self.names = {name for name in tops if not name.endswith(".dist-info")}
        self._lock = threading.Lock()

    def _unpack(self) -> None:
        with self._lock:
            if self.target.is_dir():
                return
            # Under another name until it is complete.
            partial = Path(tempfile.mkdtemp(dir=self.target.parent))
            try:
                with zipfile.ZipFile(self.packed) as z:
                    z.extractall(partial)
                os.replace(partial, self.target)
            except OSError:
                shutil.rmtree(partial, ignore_errors=True)
                # Another process may have finished first; its copy is as good.
                if not self.target.is_dir():
                    raise

    def find_spec(
        self, fullname: str, path: Sequence[str] | None, target: ModuleType | None = None
    ) -> ModuleSpec | None:
        if path is not None or fullname not in self.names:
            return None
        self._unpack()
        return PathFinder.find_spec(fullname, [str(self.target)])

    def find_distributions(
        self, context: DistributionFinder.Context | None = None
    ) -> Iterable[Distribution]:
        """For ``importlib.metadata.version``."""
        if context is None or context.name not in self.names:
            return []
        self._unpack()
        where = DistributionFinder.Context(name=context.name, path=[str(self.target)])
        return MetadataPathFinder.find_distributions(where)


def install(packed: Path) -> None:
    if packed.exists():
        sys.meta_path.append(PackedLibraries(packed))
