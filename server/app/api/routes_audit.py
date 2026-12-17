"""Tenant-scoped immutable audit log query endpoint."""

from fastapi import APIRouter, Depends, Query

from app.api.deps import get_database, require_roles
from app.core.constants import Role
from app.schemas.auth import AuditLogOut

router = APIRouter(prefix="/audit-logs", tags=["audit"])


@router.get("")
async def list_audit_logs(
    action: str | None = Query(default=None),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=200),
    current_user: dict = Depends(require_roles(Role.ADMIN, Role.INVESTIGATOR)),
    db=Depends(get_database),
):
    """List immutable governance, alert resolution, and policy-change audit events."""
    filt: dict = {"organizationId": current_user["organizationId"]}
    if action and action.strip():
        filt["action"] = action.strip()

    total = await db["auditLogs"].count_documents(filt)
    docs = (
        await db["auditLogs"]
        .find(filt)
        .sort("timestamp", -1)
        .skip(skip)
        .limit(limit)
        .to_list(length=limit)
    )
    items = [
        AuditLogOut(
            id=str(doc["_id"]),
            organization_id=doc["organizationId"],
            actor_id=doc["actorId"],
            action=doc["action"],
            resource_type=doc["resourceType"],
            resource_id=doc["resourceId"],
            metadata=doc.get("metadata", {}),
            timestamp=doc["timestamp"],
        )
        for doc in docs
    ]
    return {"items": items, "total": total, "skip": skip, "limit": limit}
