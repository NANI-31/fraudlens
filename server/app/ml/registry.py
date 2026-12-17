"""In-memory registry for FraudLens Joblib model bundle and drift reference stats."""

import json
from pathlib import Path
from typing import Any

import joblib

from app.core.config import settings

SERVER_DIR = Path(__file__).resolve().parents[2]
_bundle: dict[str, Any] | None = None
_reference_stats: dict[str, Any] | None = None


def _resolve_server_path(raw_path: str) -> Path:
    path = Path(raw_path)
    return path if path.is_absolute() else (SERVER_DIR / path)


def load_model_bundle(force_reload: bool = False) -> dict[str, Any] | None:
    """Load the serialized FraudLens Joblib bundle into memory."""
    global _bundle
    if _bundle is not None and not force_reload:
        return _bundle

    artifact_path = _resolve_server_path(settings.model_artifact_path)
    if not artifact_path.exists():
        _bundle = None
        return None

    _bundle = joblib.load(artifact_path)
    return _bundle


def get_model_bundle() -> dict[str, Any] | None:
    """Return the currently loaded model bundle, loading on first access if present."""
    if _bundle is None:
        return load_model_bundle()
    return _bundle


def load_reference_stats(force_reload: bool = False) -> dict[str, Any] | None:
    """Load training-split quantile and score reference profiles for PSI drift checks."""
    global _reference_stats
    if _reference_stats is not None and not force_reload:
        return _reference_stats

    stats_path = _resolve_server_path(settings.reference_stats_path)
    if not stats_path.exists():
        _reference_stats = None
        return None

    with open(stats_path, "r", encoding="utf-8") as fh:
        _reference_stats = json.load(fh)
    return _reference_stats
