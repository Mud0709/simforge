"""Runtime configuration, read from environment variables prefixed ``SIMFORGE_``."""

from __future__ import annotations

from pathlib import Path
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict

_BACKEND_ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="SIMFORGE_", env_file=".env", extra="ignore")

    db_path: Path = _BACKEND_ROOT / "data" / "simforge.sqlite3"
    #: Who keeps saved runs. "server": the SQLite log at ``db_path``, one list for everyone who
    #: uses this copy. "browser": the server stores nothing and hands each saved run back, for
    #: the visitor's own browser to keep (the public site, where strangers share one server).
    run_storage: Literal["server", "browser"] = "server"
    cors_origins: list[str] = ["http://localhost:3000", "http://127.0.0.1:3000"]
