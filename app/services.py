from __future__ import annotations

import re
import uuid
from datetime import datetime
from typing import Dict, List, Tuple

from fastapi import HTTPException, status

from .config import is_download_once_enabled
from .db import get_collection
from .retention import enforce_retention
from .schemas import DocumentSummary, JobDetail, JobSummary, PaginatedJobsResponse
from .security import generate_signed_url


def _utcnow() -> datetime:
    return datetime.utcnow()


def generate_id() -> str:
    return uuid.uuid4().hex


def _document_to_summary(document: Dict, *, include_download_url: bool) -> DocumentSummary:
    download_url = None
    download_expires_at = None
    if include_download_url and document.get("status", "available") == "available" and document.get("location"):
        signed = generate_signed_url(document["job_id"], str(document["_id"]))
        download_url = signed["url"]
        download_expires_at = signed["expires_at"]

    data = {
        "document_id": str(document["_id"]),
        "filename": document["filename"],
        "role": document["role"],
        "size_bytes": document.get("size_bytes", 0),
        "tags": document.get("tags", []),
        "content_type": document.get("content_type"),
        "checksum": document.get("checksum"),
        "status": document.get("status", "available"),
        "created_at": document.get("created_at"),
        "download_url": download_url,
        "download_expires_at": download_expires_at,
        "downloaded_at": document.get("downloaded_at"),
    }
    return DocumentSummary.model_validate(data)


def _job_to_summary(job: Dict) -> JobSummary:
    documents = list(get_collection("document_metadata").find({"job_id": job["_id"]}))
    input_bytes = sum(doc.get("size_bytes", 0) for doc in documents if doc.get("role") == "input")
    output_bytes = sum(doc.get("size_bytes", 0) for doc in documents if doc.get("role") == "output")
    has_unexpired_outputs = any(
        doc.get("role") == "output" and doc.get("status", "available") == "available"
        for doc in documents
    )

    analytics = {
        "input_count": sum(1 for doc in documents if doc.get("role") == "input"),
        "output_count": sum(1 for doc in documents if doc.get("role") == "output"),
    }

    data = {
        "job_id": job["_id"],
        "tool_type": job.get("tool_type"),
        "status": job.get("status"),
        "created_at": job.get("created_at"),
        "updated_at": job.get("updated_at"),
        "duration_ms": job.get("duration_ms"),
        "total_input_bytes": input_bytes,
        "total_output_bytes": output_bytes,
        "has_unexpired_outputs": has_unexpired_outputs,
        "expired": job.get("expired", False),
        "analytics": analytics,
    }

    return JobSummary.model_validate(data)


def _job_to_detail(job: Dict) -> JobDetail:
    documents = list(get_collection("document_metadata").find({"job_id": job["_id"]}))
    inputs: List[DocumentSummary] = []
    outputs: List[DocumentSummary] = []

    for document in documents:
        summary = _document_to_summary(
            document,
            include_download_url=document.get("role") == "output",
        )
        if document.get("role") == "output":
            outputs.append(summary)
        else:
            inputs.append(summary)

    summary = _job_to_summary(job)
    data = summary.model_dump()
    detail_data = {
        **data,
        "operation_params": job.get("operation_params", {}),
        "ai_summary": job.get("ai_summary"),
        "retention_expires_at": job.get("retention_expires_at"),
        "inputs": inputs,
        "outputs": outputs,
    }
    return JobDetail.model_validate(detail_data)


def _build_sort(sort: str | None) -> Tuple[str, int]:
    if not sort:
        return "created_at", -1

    direction = -1 if sort.startswith("-") else 1
    field = sort[1:] if sort.startswith("-") else sort
    if field not in {"created_at", "duration_ms", "updated_at"}:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Unsupported sort field")
    return field, direction


def list_jobs(
    *,
    user_id: str,
    page: int = 1,
    page_size: int = 20,
    tool_type: str | None = None,
    status_filter: str | None = None,
    search: str | None = None,
    sort: str | None = None,
) -> PaginatedJobsResponse:
    enforce_retention(user_id)

    if page < 1:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Page must be >= 1")
    page_size = min(max(page_size, 1), 100)

    jobs_collection = get_collection("job_history")
    documents_collection = get_collection("document_metadata")

    query: Dict[str, object] = {"user_id": user_id}
    if tool_type:
        query["tool_type"] = tool_type
    if status_filter:
        query["status"] = status_filter

    job_ids_from_search: List[str] | None = None
    if search:
        pattern = re.compile(re.escape(search), re.IGNORECASE)
        job_ids_from_search = []
        seen = set()
        for document in documents_collection.find({"user_id": user_id}):
            if pattern.search(document.get("filename", "")) or any(
                pattern.search(tag) for tag in document.get("tags", [])
            ):
                job_id = document["job_id"]
                if job_id not in seen:
                    seen.add(job_id)
                    job_ids_from_search.append(job_id)
        if not job_ids_from_search:
            return PaginatedJobsResponse(
                page=page,
                page_size=page_size,
                total=0,
                items=[],
                analytics={"operation_counts": {}, "storage_bytes": {"total": 0}, "storage_by_tool": {}},
            )
        query["_id"] = {"$in": job_ids_from_search}

    sort_field, sort_direction = _build_sort(sort)

    cursor = jobs_collection.find(query).sort(sort_field, sort_direction)
    all_jobs = list(cursor)
    total = len(all_jobs)

    start = (page - 1) * page_size
    end = start + page_size
    page_jobs = all_jobs[start:end]

    summaries = [_job_to_summary(job) for job in page_jobs]

    operation_counts: Dict[str, int] = {}
    storage_by_tool: Dict[str, int] = {}
    total_storage = 0
    for job in all_jobs:
        tool = job.get("tool_type", "unknown")
        operation_counts[tool] = operation_counts.get(tool, 0) + 1
        for document in documents_collection.find({"job_id": job["_id"], "role": "output"}):
            size = document.get("size_bytes", 0)
            total_storage += size
            storage_by_tool[tool] = storage_by_tool.get(tool, 0) + size

    analytics = {
        "operation_counts": operation_counts,
        "storage_bytes": {"total": total_storage},
        "storage_by_tool": storage_by_tool,
    }

    return PaginatedJobsResponse(
        page=page,
        page_size=page_size,
        total=total,
        items=summaries,
        analytics=analytics,
    )


def get_job_detail(*, user_id: str, job_id: str) -> JobDetail:
    enforce_retention(user_id)

    job = get_collection("job_history").find_one({"_id": job_id, "user_id": user_id})
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job not found")

    return _job_to_detail(job)


def generate_download_reference(*, user_id: str, job_id: str, document_id: str) -> dict:
    enforce_retention(user_id)

    jobs = get_collection("job_history")
    job = jobs.find_one({"_id": job_id, "user_id": user_id})
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job not found")

    if job.get("expired"):
        raise HTTPException(status_code=status.HTTP_410_GONE, detail="Job outputs have expired")

    documents = get_collection("document_metadata")
    document = documents.find_one({"_id": document_id, "job_id": job_id, "user_id": user_id})
    if not document:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found")

    if document.get("role") != "output":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Only output documents are downloadable")

    if document.get("status", "available") != "available":
        raise HTTPException(status_code=status.HTTP_410_GONE, detail="Document is no longer available")

    signed = generate_signed_url(job_id, document_id)
    now = _utcnow()

    update: Dict[str, object] = {
        "downloaded_at": now,
    }
    if is_download_once_enabled():
        update.update({
            "status": "redacted",
            "location": None,
            "redacted_at": now,
        })

    documents.update_one({"_id": document_id, "job_id": job_id}, {"$set": update})

    enforce_retention(user_id)

    return signed
