from __future__ import annotations

import json
import re
from typing import Annotated

from fastapi import Depends, HTTPException, Request, status

from simforge.persistence.experiments import ExperimentRepository


def get_repository(request: Request) -> ExperimentRepository:
    repo: ExperimentRepository = request.app.state.experiments
    return repo


Repository = Annotated[ExperimentRepository, Depends(get_repository)]


# What could decode to an unpaired surrogate: the escape \uD800..\uDFFF, the same as raw bytes
# (Python's json accepts them), or a body in UTF-16/32 (which holds NUL bytes).
_MAYBE_SURROGATE = re.compile(rb"\\u[dD][89a-fA-F]|\xed[\xa0-\xbf]|\x00")


async def reject_broken_text(request: Request) -> None:
    """Refuse text holding half a character (an unpaired UTF-16 surrogate such as ``"\\ud800"``).

    JSON allows it, but it has no UTF-8 form, so it cannot be hashed, stored or sent back. It
    runs before the body is validated, because the validation error would echo it."""
    body = await request.body()
    if not _MAYBE_SURROGATE.search(body):
        return
    try:
        json.dumps(json.loads(body), ensure_ascii=False).encode()
    except UnicodeEncodeError as err:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "The request holds text with half a character (an unpaired surrogate, such as "
            "\\ud800), which cannot be stored or shown. Remove it and send the request again.",
        ) from err
    except (ValueError, RecursionError):
        return  # not valid JSON: the route's own error says so
