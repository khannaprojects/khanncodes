from __future__ import annotations

from datetime import datetime
from typing import Dict, Iterable, List

from .config import get_retention_period
from .db import get_collection


def _utcnow() -> datetime:
    return datetime.utcnow()


def _collect_outputs(job_id: str) -> List[Dict]:
    documents = get_collection("document_metadata")
    return list(
        documents.find(
            {
                "job_id": job_id,
                "role": "output",
            }
        )
    )


def expire_job(job: Dict, outputs: Iterable[Dict] | None = None, *, now: datetime | None = None) -> None:
    now = now or _utcnow()
    outputs = list(outputs) if outputs is not None else _collect_outputs(job["_id"])
    jobs = get_collection("job_history")
    documents = get_collection("document_metadata")

    jobs.update_one(
        {"_id": job["_id"]},
        {
            "$set": {
                "status": "expired",
                "expired": True,
                "expired_at": now,
                "retention_expires_at": job.get("retention_expires_at", now),
            }
        },
    )

    for document in outputs:
        documents.update_one(
            {"_id": document["_id"]},
            {
                "$set": {
                    "status": "expired",
                    "location": None,
                    "redacted_at": now,
                }
            },
        )


def enforce_retention(user_id: str | None = None, *, now: datetime | None = None) -> None:
    jobs = get_collection("job_history")
    documents = get_collection("document_metadata")
    now = now or _utcnow()
    retention_period = get_retention_period()

    filters: Dict[str, object] = {"expired": {"$ne": True}}
    if user_id is not None:
        filters["user_id"] = user_id

    for job in jobs.find(filters):
        expires_at = job.get("retention_expires_at")
        if not expires_at:
            expires_at = job.get("completed_at") or job.get("updated_at") or job.get("created_at")
            expires_at = (expires_at or now) + retention_period
            jobs.update_one({"_id": job["_id"]}, {"$set": {"retention_expires_at": expires_at}})

        if expires_at and expires_at <= now:
            expire_job(job, now=now)
            continue

        outputs = list(
            documents.find(
                {
                    "job_id": job["_id"],
                    "role": "output",
                }
            )
        )
        if outputs and all(doc.get("downloaded_at") for doc in outputs):
            expire_job(job, outputs=outputs, now=now)
