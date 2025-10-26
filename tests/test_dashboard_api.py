from __future__ import annotations

from datetime import datetime, timedelta
from typing import Dict, List

import pytest
from fastapi.testclient import TestClient

from app.db import get_collection, reset_db
from app.main import create_app
from app.services import generate_id


@pytest.fixture(autouse=True)
def _clear_database():
    reset_db()
    yield
    reset_db()


@pytest.fixture
def client() -> TestClient:
    app = create_app()
    with TestClient(app) as test_client:
        yield test_client


def _insert_job(
    *,
    user_id: str,
    tool_type: str,
    status: str = "completed",
    created_at: datetime | None = None,
    duration_ms: int | None = None,
    operation_params: Dict[str, str] | None = None,
    ai_summary: str | None = None,
    retention_expires_at: datetime | None = None,
    expired: bool = False,
) -> Dict:
    jobs = get_collection("job_history")
    created_at = created_at or datetime.utcnow()
    updated_at = created_at
    job_id = generate_id()
    job = {
        "_id": job_id,
        "user_id": user_id,
        "tool_type": tool_type,
        "status": status,
        "created_at": created_at,
        "updated_at": updated_at,
        "completed_at": created_at,
        "duration_ms": duration_ms,
        "operation_params": operation_params or {},
        "ai_summary": ai_summary,
        "retention_expires_at": retention_expires_at,
        "expired": expired,
    }
    jobs.insert_one(job)
    return job


def _insert_document(
    *,
    job: Dict,
    user_id: str,
    role: str,
    filename: str,
    size_bytes: int = 0,
    tags: List[str] | None = None,
    status: str = "available",
    location: str | None = "s3://bucket/object",
) -> Dict:
    documents = get_collection("document_metadata")
    document_id = generate_id()
    now = datetime.utcnow()
    document = {
        "_id": document_id,
        "job_id": job["_id"],
        "user_id": user_id,
        "filename": filename,
        "role": role,
        "size_bytes": size_bytes,
        "tags": tags or [],
        "status": status,
        "location": location,
        "created_at": now,
    }
    documents.insert_one(document)
    return document


def _auth_headers(user_id: str) -> Dict[str, str]:
    return {"X-User-Id": user_id}


def test_list_jobs_returns_user_data_and_analytics(client: TestClient):
    user_id = "user-1"
    job_a = _insert_job(user_id=user_id, tool_type="ocr", duration_ms=1200)
    _insert_document(job=job_a, user_id=user_id, role="input", filename="doc-a.pdf", size_bytes=2_000)
    _insert_document(job=job_a, user_id=user_id, role="output", filename="doc-a.txt", size_bytes=1_500)

    job_b = _insert_job(user_id=user_id, tool_type="summarize", duration_ms=800)
    _insert_document(job=job_b, user_id=user_id, role="input", filename="doc-b.pdf", size_bytes=3_000)
    _insert_document(job=job_b, user_id=user_id, role="output", filename="doc-b.txt", size_bytes=4_000)

    other_job = _insert_job(user_id="user-2", tool_type="ocr")
    _insert_document(job=other_job, user_id="user-2", role="output", filename="private.txt", size_bytes=8_000)

    response = client.get("/api/dashboard/jobs", headers=_auth_headers(user_id))
    assert response.status_code == 200

    body = response.json()
    assert body["total"] == 2
    assert len(body["items"]) == 2

    ids = [item["job_id"] for item in body["items"]]
    assert job_a["_id"] in ids and job_b["_id"] in ids

    analytics = body["analytics"]
    assert analytics["operation_counts"] == {"ocr": 1, "summarize": 1}
    assert analytics["storage_bytes"]["total"] == 5_500
    assert analytics["storage_by_tool"] == {"ocr": 1_500, "summarize": 4_000}


def test_filter_and_search_jobs(client: TestClient):
    user_id = "user-1"
    job = _insert_job(user_id=user_id, tool_type="translate")
    _insert_document(job=job, user_id=user_id, role="output", filename="report-final.txt", size_bytes=500, tags=["finance"])

    other_job = _insert_job(user_id=user_id, tool_type="translate")
    _insert_document(job=other_job, user_id=user_id, role="output", filename="notes.txt", size_bytes=200, tags=["hr"])

    response = client.get(
        "/api/dashboard/jobs",
        params={"search": "report", "tool_type": "translate"},
        headers=_auth_headers(user_id),
    )
    assert response.status_code == 200
    body = response.json()
    assert body["total"] == 1
    assert body["items"][0]["job_id"] == job["_id"]


def test_job_detail_includes_documents_and_signed_urls(client: TestClient):
    user_id = "user-1"
    job = _insert_job(user_id=user_id, tool_type="ocr", ai_summary="Summary")
    input_doc = _insert_document(job=job, user_id=user_id, role="input", filename="input.pdf")
    output_doc = _insert_document(job=job, user_id=user_id, role="output", filename="output.txt", size_bytes=1000)

    response = client.get(f"/api/dashboard/jobs/{job['_id']}", headers=_auth_headers(user_id))
    assert response.status_code == 200

    body = response.json()
    assert body["job_id"] == job["_id"]
    assert body["ai_summary"] == "Summary"
    assert len(body["inputs"]) == 1
    assert len(body["outputs"]) == 1

    output_summary = body["outputs"][0]
    assert output_summary["document_id"] == output_doc["_id"]
    assert output_summary["download_url"]
    assert output_summary["download_expires_at"]
    assert output_summary["status"] == "available"

    input_summary = body["inputs"][0]
    assert input_summary["document_id"] == input_doc["_id"]
    assert input_summary["download_url"] is None


def test_download_redacts_document_and_expires_job(client: TestClient):
    user_id = "user-1"
    job = _insert_job(user_id=user_id, tool_type="summarize")
    document = _insert_document(job=job, user_id=user_id, role="output", filename="result.txt", size_bytes=1200)

    response = client.get(
        f"/api/dashboard/jobs/{job['_id']}/outputs/{document['_id']}/download",
        headers=_auth_headers(user_id),
    )
    assert response.status_code == 200
    data = response.json()
    assert "url" in data and data["url"].startswith("https://files.example.com")

    # Document should now be redacted and job expired
    document_record = get_collection("document_metadata").find_one({"_id": document["_id"]})
    assert document_record["status"] in ("redacted", "expired")
    assert document_record["location"] is None
    assert document_record["downloaded_at"] is not None

    job_record = get_collection("job_history").find_one({"_id": job["_id"]})
    assert job_record["expired"] is True
    assert job_record["status"] == "expired"

    # Subsequent download should fail with gone
    response_again = client.get(
        f"/api/dashboard/jobs/{job['_id']}/outputs/{document['_id']}/download",
        headers=_auth_headers(user_id),
    )
    assert response_again.status_code == 410


def test_expired_job_blocks_download(client: TestClient):
    user_id = "user-1"
    now = datetime.utcnow()
    job = _insert_job(
        user_id=user_id,
        tool_type="ocr",
        status="expired",
        created_at=now - timedelta(days=3),
        expired=True,
        retention_expires_at=now - timedelta(days=1),
    )
    document = _insert_document(
        job=job,
        user_id=user_id,
        role="output",
        filename="old.txt",
        status="expired",
        location=None,
    )

    response = client.get(
        f"/api/dashboard/jobs/{job['_id']}/outputs/{document['_id']}/download",
        headers=_auth_headers(user_id),
    )
    assert response.status_code == 410


def test_retention_expiration_on_old_jobs(client: TestClient):
    user_id = "user-1"
    created_at = datetime.utcnow() - timedelta(days=3)
    job = _insert_job(user_id=user_id, tool_type="translate", created_at=created_at)
    document = _insert_document(job=job, user_id=user_id, role="output", filename="aged.txt", size_bytes=100)

    response = client.get(
        f"/api/dashboard/jobs/{job['_id']}",
        headers=_auth_headers(user_id),
    )
    assert response.status_code == 200

    job_detail = response.json()
    assert job_detail["status"] == "expired"
    assert job_detail["expired"] is True

    output_summary = job_detail["outputs"][0]
    assert output_summary["status"] == "expired"
    assert output_summary["download_url"] is None


def test_pagination_and_sorting(client: TestClient):
    user_id = "user-1"
    base_time = datetime.utcnow() - timedelta(hours=1)

    for index in range(5):
        _insert_job(
            user_id=user_id,
            tool_type="ocr" if index % 2 == 0 else "translate",
            created_at=base_time + timedelta(minutes=index * 5),
            duration_ms=index * 100,
        )

    response = client.get(
        "/api/dashboard/jobs",
        params={"page": 2, "page_size": 2, "sort": "created_at"},
        headers=_auth_headers(user_id),
    )
    assert response.status_code == 200

    body = response.json()
    assert body["page"] == 2
    assert body["page_size"] == 2
    assert len(body["items"]) == 2

    # With ascending sort by created_at, items on page 2 should be the third and fourth oldest
    timestamps = [item["created_at"] for item in body["items"]]
    assert timestamps == sorted(timestamps)


def test_authentication_required(client: TestClient):
    response = client.get("/api/dashboard/jobs")
    assert response.status_code == 401
