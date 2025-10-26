from __future__ import annotations

from fastapi import FastAPI

from .db import ensure_indexes
from .routes import router


def create_app() -> FastAPI:
    ensure_indexes()
    application = FastAPI(title="Metadata Dashboard API")
    application.include_router(router)
    return application


app = create_app()
