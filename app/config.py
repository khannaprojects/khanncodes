from __future__ import annotations

import os
from datetime import timedelta


def get_retention_period() -> timedelta:
    hours = int(os.getenv("RETENTION_HOURS", "48"))
    return timedelta(hours=hours)


def get_download_url_ttl_seconds() -> int:
    return int(os.getenv("DOWNLOAD_URL_TTL_SECONDS", "600"))


def is_download_once_enabled() -> bool:
    return os.getenv("DOWNLOAD_ONCE_POLICY", "true").lower() != "false"


def signing_secret() -> bytes:
    return os.getenv("SIGNING_SECRET", "dev-secret").encode()
