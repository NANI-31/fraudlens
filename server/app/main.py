"""Unified FastAPI application entry point for FraudLens."""

from contextlib import asynccontextmanager
import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes_analytics import router as analytics_router
from app.api.routes_audit import router as audit_router
from app.api.routes_auth import router as auth_router
from app.api.routes_health import router as health_router
from app.api.routes_models import router as models_router
from app.api.routes_queue import router as queue_router
from app.api.routes_transactions import router as transactions_router
from app.core.config import settings
from app.core.db import close_mongo_connection, connect_to_mongo
from app.ml.registry import load_model_bundle
from app.services.seed_service import ensure_model_metadata_seeded

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Preload ML model bundle and open MongoDB Atlas connection on startup."""
    bundle = load_model_bundle()
    if bundle:
        logger.info("Loaded model %s (%s)", bundle.get("model_version"), bundle.get("algorithm"))
    else:
        logger.warning("No model artifact found at %s", settings.model_artifact_path)

    try:
        database = await connect_to_mongo()
        if database is not None:
            await ensure_model_metadata_seeded(database)
    except Exception as exc:
        logger.warning("MongoDB startup connection warning: %s", exc)

    yield
    await close_mongo_connection()


app = FastAPI(
    title="FraudLens API",
    version="0.2.0",
    description="Unified FastAPI backend and ML transaction risk detection service.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health_router, prefix="/api/v1")
app.include_router(auth_router, prefix="/api/v1")
app.include_router(transactions_router, prefix="/api/v1")
app.include_router(queue_router, prefix="/api/v1")
app.include_router(analytics_router, prefix="/api/v1")
app.include_router(models_router, prefix="/api/v1")
app.include_router(audit_router, prefix="/api/v1")
