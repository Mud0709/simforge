"""The whole API, for a server of your own (the public site starts from ``hosted.py``).

Run locally with ``uv run uvicorn simforge.main:app --reload``.
"""

from __future__ import annotations

from simforge.api.app import API_PREFIX, create_app

__all__ = ["API_PREFIX", "app", "create_app"]

app = create_app()
