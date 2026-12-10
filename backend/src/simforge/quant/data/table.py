"""The shared loader of the Quant Lab (roadmap 5.1, plan D7).

Source → bytes → 1.3 text table → recipe → :class:`CleanTable`. Every Phase 5 model calls
:func:`load_table`; none parses CSV itself. The bytes live for this request only (decision 13).
"""

from __future__ import annotations

import hashlib

from simforge.quant.data.clean import CleanTable, apply_recipe
from simforge.quant.data.recipe import Recipe
from simforge.quant.profiling.model import (
    _overrides,
    decode_upload,
    sample_bytes,
    sample_with_hash,
)
from simforge.quant.profiling.parsing import ParsedTable, parse_csv
from simforge.quant.profiling.schemas import (
    DatasetIdentity,
    ParseOptions,
    SampleSource,
    UploadSource,
)


def read_source(
    source: UploadSource | SampleSource, options: ParseOptions
) -> tuple[DatasetIdentity, ParsedTable]:
    """The file's identity (as 1.3 reports it) and its 1.3 text table."""
    data = (
        decode_upload(source)
        if isinstance(source, UploadSource)
        else sample_bytes(source.sample_id)
    )
    sha256 = hashlib.sha256(data).hexdigest()
    sample_id = sample_with_hash(sha256)
    table = parse_csv(data, options.delimiter)
    identity = DatasetIdentity(
        source="sample" if sample_id else "upload",
        sample_id=sample_id,
        sha256=sha256,
        byte_size=len(data),
        had_bom=table.had_bom,
    )
    return identity, table


def load_table(
    source: UploadSource | SampleSource, options: ParseOptions, recipe: Recipe
) -> tuple[DatasetIdentity, CleanTable]:
    identity, table = read_source(source, options)
    overrides = _overrides(options, len(table.header))
    return identity, apply_recipe(table, recipe, frozenset(options.missing_markers), overrides)
