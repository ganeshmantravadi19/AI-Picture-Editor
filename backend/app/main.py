"""
AI Picture Editor — FastAPI Application Entry Point.
Async, production-ready server with CORS, middleware, and all routes.
"""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from typing import AsyncGenerator

import pillow_heif
import uvicorn
from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .config import settings
from .models.schemas import ErrorResponse
from .router.health import router as health_router
from .router.process import router as process_router
from .router.video import router as video_router

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    """
    Application lifespan handler.
    Performs startup initialization and shutdown cleanup.
    """
    # ---- Startup ----
    pillow_heif.register_heif_opener()
    logger.info(
        "AI Picture Editor backend starting — "
        "host=%s port=%d log_level=%s",
        settings.host, settings.port, settings.log_level,
    )
    yield
    # ---- Shutdown ----
    logger.info("Shutting down AI Picture Editor backend")


app = FastAPI(
    title="AI Picture Editor API",
    description=(
        "Enterprise-grade asynchronous image processing server. "
        "Supports contrast, brightness, convolution, bilateral filtering, "
        "LUT color grading, vintage tone, cyberpunk neon, crop, and resize "
        "operations — compiled from natural language via DeepSeek."
    ),
    version="1.0.0",
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
)

# ---------------------------------------------------------------------------
# CORS — allow mobile app connections from any origin during development
# ---------------------------------------------------------------------------

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_origin_regex=r"http://(localhost|10\.0\.2\.2|192\.168\..*):\d+",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition"],
)

# ---------------------------------------------------------------------------
# Global exception handler
# ---------------------------------------------------------------------------


@app.exception_handler(Exception)
async def global_exception_handler(
    request: Request, exc: Exception,
) -> JSONResponse:
    """Catch-all exception handler — returns structured ErrorResponse."""
    logger.exception("Unhandled exception on %s %s", request.method, request.url)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content=ErrorResponse(
            error_code="internal_server_error",
            message="An unexpected error occurred. Please try again later.",
            details={
                "method": request.method,
                "path": str(request.url.path),
            },
        ).model_dump(),
    )

# ---------------------------------------------------------------------------
# Register routers
# ---------------------------------------------------------------------------

app.include_router(health_router)
app.include_router(process_router)
app.include_router(video_router)

# ---------------------------------------------------------------------------
# Direct execution
# ---------------------------------------------------------------------------


def main() -> None:
    """Run the application with uvicorn."""
    uvicorn.run(
        "app.main:app",
        host=settings.host,
        port=settings.port,
        log_level=settings.log_level.lower(),
        reload=False,
        loop="asyncio",
        http="httptools",
        limit_concurrency=20,
        limit_max_requests=10000,
    )


if __name__ == "__main__":
    main()
