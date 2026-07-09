"""
Video processing and generation router.
Endpoints for applying AI effects to video files and generating
videos from image sequences.
"""

from __future__ import annotations

import io
import json
import logging
import uuid
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, File, Form, HTTPException, UploadFile, status
from fastapi.responses import Response

from ..config import settings
from ..models.schemas import ErrorResponse
from ..video.engine import VideoEngine
from ..video.schemas import (
    FrameEffect,
    VideoPipelineRequest,
    VideoPipelineResponse,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/video", tags=["Video"])

_video_engine: Optional[VideoEngine] = None
_video_store: Dict[str, bytes] = {}  # request_id -> video bytes


def _get_video_engine() -> VideoEngine:
    global _video_engine
    if _video_engine is None:
        _video_engine = VideoEngine(gc_interval=settings.gc_interval)
    return _video_engine


@router.post(
    "/process",
    response_model=VideoPipelineResponse,
    summary="Apply AI effects to a video",
)
async def process_video(
    file: UploadFile = File(
        ...,
        description="Video file (MP4, AVI, MOV, etc.). Max 200MB.",
    ),
    effects_json: str = Form(
        ...,
        description="JSON array of FrameEffect objects.",
    ),
) -> VideoPipelineResponse:
    """
    Upload a video and apply a sequence of AI effects to every frame.
    Effects are defined as a JSON array of FrameEffect objects.
    """
    # Validate content type
    allowed_video_types = {
        "video/mp4", "video/quicktime", "video/x-msvideo",
        "video/webm", "video/x-matroska",
    }
    if file.content_type and file.content_type not in allowed_video_types:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=ErrorResponse(
                error_code="unsupported_media_type",
                message=f"Unsupported video type: {file.content_type}",
            ).model_dump(),
        )

    try:
        video_bytes = await file.read()
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=ErrorResponse(
                error_code="read_failed",
                message=f"Failed to read video: {exc}",
            ).model_dump(),
        )

    # 200MB limit
    max_video_bytes = 200 * 1024 * 1024
    if len(video_bytes) > max_video_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=ErrorResponse(
                error_code="file_too_large",
                message=f"Video exceeds 200MB limit",
            ).model_dump(),
        )

    # Parse effects JSON
    try:
        effects_data: List[Dict[str, Any]] = json.loads(effects_json)
        effects = [FrameEffect(**e) for e in effects_data]
    except (json.JSONDecodeError, Exception) as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=ErrorResponse(
                error_code="invalid_effects_json",
                message=f"Invalid effects JSON: {exc}",
            ).model_dump(),
        )

    request = VideoPipelineRequest(
        effects=effects,
    )

    engine = _get_video_engine()
    try:
        response = engine.process_video(video_bytes, request)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=ErrorResponse(
                error_code="video_processing_failed",
                message=str(exc),
                request_id=request.request_id,
            ).model_dump(),
        )
    except Exception as exc:
        logger.exception("Video processing error")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=ErrorResponse(
                error_code="internal_error",
                message=f"Video processing failed: {exc}",
                request_id=request.request_id,
            ).model_dump(),
        )

    if response.status.value == "failed":
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=ErrorResponse(
                error_code="pipeline_execution_failed",
                message=response.error_message or "Unknown error",
                request_id=request.request_id,
            ).model_dump(),
        )

    return response


@router.post(
    "/generate-from-images",
    response_model=VideoPipelineResponse,
    summary="Generate a video from uploaded images with AI effects",
)
async def generate_video_from_images(
    files: List[UploadFile] = File(
        ...,
        description="List of image files to compose into a video (2-100 images). Supports HEIC, JPEG, PNG, WebP.",
    ),
    effects_json: str = Form(
        ...,
        description="JSON array of FrameEffect objects.",
    ),
    fps: int = Form(24, ge=1, le=120),
    transition_frames: int = Form(15, ge=0, le=60),
) -> VideoPipelineResponse:
    """
    Upload multiple images (including HEIC from iPhone) and generate a video
    with cross-fade transitions and AI effects applied to each frame.
    """
    if len(files) < 2:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=ErrorResponse(
                error_code="too_few_images",
                message="At least 2 images are required to generate a video.",
            ).model_dump(),
        )

    if len(files) > 100:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=ErrorResponse(
                error_code="too_many_images",
                message="Maximum 100 images allowed.",
            ).model_dump(),
        )

    # Read all images (PIL with pillow_heif handles HEIC)
    image_bytes_list: List[bytes] = []
    for f in files:
        try:
            data = await f.read()
            if len(data) == 0:
                continue
            image_bytes_list.append(data)
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=ErrorResponse(
                    error_code="read_failed",
                    message=f"Failed to read {f.filename}: {exc}",
                ).model_dump(),
            )

    # Parse effects
    try:
        effects_data: List[Dict[str, Any]] = json.loads(effects_json)
        effects = [FrameEffect(**e) for e in effects_data]
    except (json.JSONDecodeError, Exception) as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=ErrorResponse(
                error_code="invalid_effects_json",
                message=str(exc),
            ).model_dump(),
        )

    request = VideoPipelineRequest(
        effects=effects,
        fps=fps,
    )

    engine = _get_video_engine()
    try:
        response, video_bytes = engine.generate_video_from_images(
            image_bytes_list, request, transition_frames,
        )
    except Exception as exc:
        logger.exception("Video generation error")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=ErrorResponse(
                error_code="generation_failed",
                message=str(exc),
                request_id=request.request_id,
            ).model_dump(),
        )

    # Store video bytes and return a download URL
    rid = response.request_id
    _video_store[rid] = video_bytes
    response.video_url = f"/api/v1/video/download/{rid}"

    # Cleanup old videos (keep last 10)
    if len(_video_store) > 10:
        oldest = next(iter(_video_store))
        del _video_store[oldest]

    return response


@router.get(
    "/download/{request_id}",
    summary="Download a generated video",
)
async def download_video(request_id: str):
    """Download a previously generated video by its request ID."""
    video_bytes = _video_store.get(request_id)
    if video_bytes is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=ErrorResponse(
                error_code="video_not_found",
                message=f"No video found for request_id: {request_id}",
            ).model_dump(),
        )
    return Response(
        content=video_bytes,
        media_type="video/mp4",
        headers={"Content-Disposition": f"inline; filename=latitude_{request_id}.mp4"},
    )
