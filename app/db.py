from __future__ import annotations

from typing import Any, Dict

import mongomock


_client = mongomock.MongoClient()
_DB_NAME = "metadata_dashboard"


def get_db():
    return _client[_DB_NAME]


def get_collection(name: str):
    return get_db()[name]


def reset_db():
    _client.drop_database(_DB_NAME)


def ensure_indexes() -> None:
    jobs = get_collection("job_history")
    # These calls are no-ops for mongomock but they document intended indexes.
    jobs.create_index("user_id")
    jobs.create_index("created_at")
    jobs.create_index("status")
    jobs.create_index("tool_type")

    documents = get_collection("document_metadata")
    documents.create_index("user_id")
    documents.create_index("job_id")
    documents.create_index("role")
    documents.create_index("tags")
