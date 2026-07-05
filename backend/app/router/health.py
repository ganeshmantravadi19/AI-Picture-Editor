"""
Health-check endpoint for load balancers and Kubernetes probes.
"""

from __future__ import annotations

from fastapi import APIRouter

from ..models.schemas import HealthResponse

router = APIRouter(tags=["Health"])


@router.get(
    "/health",
    response_model=HealthResponse,
    summary="Backend health check",
    description="Returns server health status, version, and current timestamp.",
)
async def health_check() -> HealthResponse:
    """Simple health check endpoint."""
    return HealthResponse()
