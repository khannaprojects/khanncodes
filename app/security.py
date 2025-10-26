from __future__ import annotations

import base64
import hashlib
import hmac
from datetime import datetime, timedelta

from .config import get_download_url_ttl_seconds, signing_secret


def generate_signed_url(job_id: str, document_id: str, *, now: datetime | None = None) -> dict:
    now = now or datetime.utcnow()
    ttl = get_download_url_ttl_seconds()
    expires_at = now + timedelta(seconds=ttl)
    payload = f"{job_id}:{document_id}:{int(expires_at.timestamp())}".encode()
    signature = hmac.new(signing_secret(), payload, hashlib.sha256).digest()
    token = base64.urlsafe_b64encode(signature).decode().rstrip("=")
    url = f"https://files.example.com/jobs/{job_id}/documents/{document_id}?token={token}&expires={int(expires_at.timestamp())}"
    return {"url": url, "expires_at": expires_at}
