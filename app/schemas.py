from __future__ import annotations

from datetime import datetime
from enum import Enum
from typing import Dict, List, Optional

from pydantic import BaseModel, Field


class DocumentRole(str, Enum):
    INPUT = "input"
    OUTPUT = "output"


class DocumentStatus(str, Enum):
    AVAILABLE = "available"
    REDACTED = "redacted"
    EXPIRED = "expired"


class DocumentSummary(BaseModel):
    id: str = Field(alias="document_id")
    filename: str
    role: DocumentRole
    size_bytes: int
    tags: List[str] = Field(default_factory=list)
    content_type: Optional[str] = None
    checksum: Optional[str] = None
    status: DocumentStatus
    created_at: datetime
    download_url: Optional[str] = None
    download_expires_at: Optional[datetime] = None
    downloaded_at: Optional[datetime] = None

    class Config:
        populate_by_name = True


class JobSummary(BaseModel):
    id: str = Field(alias="job_id")
    tool_type: str
    status: str
    created_at: datetime
    updated_at: datetime
    duration_ms: Optional[int] = None
    total_input_bytes: int = 0
    total_output_bytes: int = 0
    has_unexpired_outputs: bool = False
    expired: bool = False
    analytics: Dict[str, int] = Field(default_factory=dict)

    class Config:
        populate_by_name = True


class JobDetail(JobSummary):
    operation_params: Dict[str, str] = Field(default_factory=dict)
    ai_summary: Optional[str] = None
    retention_expires_at: Optional[datetime] = None
    inputs: List[DocumentSummary] = Field(default_factory=list)
    outputs: List[DocumentSummary] = Field(default_factory=list)


class PaginatedJobsResponse(BaseModel):
    page: int
    page_size: int
    total: int
    items: List[JobSummary]
    analytics: Dict[str, Dict[str, int]]
