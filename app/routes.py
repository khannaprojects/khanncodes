from __future__ import annotations

from fastapi import APIRouter, Depends

from .auth import get_current_user
from .schemas import JobDetail, PaginatedJobsResponse
from .services import generate_download_reference, get_job_detail, list_jobs

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])


@router.get("/jobs", response_model=PaginatedJobsResponse)
def api_list_jobs(
    page: int = 1,
    page_size: int = 20,
    tool_type: str | None = None,
    status: str | None = None,
    search: str | None = None,
    sort: str | None = None,
    user_id: str = Depends(get_current_user),
) -> PaginatedJobsResponse:
    return list_jobs(
        user_id=user_id,
        page=page,
        page_size=page_size,
        tool_type=tool_type,
        status_filter=status,
        search=search,
        sort=sort,
    )


@router.get("/jobs/{job_id}", response_model=JobDetail)
def api_get_job_detail(job_id: str, user_id: str = Depends(get_current_user)) -> JobDetail:
    return get_job_detail(user_id=user_id, job_id=job_id)


@router.get("/jobs/{job_id}/outputs/{document_id}/download")
def api_download_job_output(job_id: str, document_id: str, user_id: str = Depends(get_current_user)) -> dict:
    signed = generate_download_reference(user_id=user_id, job_id=job_id, document_id=document_id)
    return {"url": signed["url"], "expires_at": signed["expires_at"]}
