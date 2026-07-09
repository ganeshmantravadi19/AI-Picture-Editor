"""
Pydantic schemas for the video generation and processing pipeline.
"""

from __future__ import annotations

import enum
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field, field_validator, ConfigDict


class FrameEffect(BaseModel):
    """
    Describes a single effect to apply to a frame or range of frames.
    Maps to the same operations as the image pipeline.
    """

    operation: str = Field(
        ..., description="Operation name (contrast, vintage_tone, cyberpunk_neon, etc.)."
    )
    params: Dict[str, Any] = Field(
        default_factory=dict,
        description="Operation-specific parameters.",
    )
    start_frame: int = Field(
        default=0, ge=0,
        description="First frame index to apply this effect (inclusive).",
    )
    end_frame: int = Field(
        default=-1, ge=-1,
        description="Last frame index (inclusive). -1 means all remaining frames.",
    )


class VideoPipelineRequest(BaseModel):
    """
    Request to process or generate a video with AI effects.
    """

    model_config = ConfigDict(extra="forbid")

    request_id: str = Field(
        default_factory=lambda: str(uuid.uuid4()),
        description="Unique request identifier.",
    )
    effects: List[FrameEffect] = Field(
        ..., min_length=1, max_length=100,
        description="Ordered list of frame effects to apply.",
    )
    fps: int = Field(
        default=24, ge=1, le=120,
        description="Output frames per second.",
    )
    output_codec: str = Field(
        default="mp4v",
        description="FourCC codec for output video (mp4v=MPEG-4, avc1=h.264, vp90=VP9).",
    )
    quality: int = Field(
        default=23, ge=0, le=51,
        description="CRF quality (0=lossless, 23=default, 51=worst).",
    )


class VideoGenerationStatus(str, enum.Enum):
    """Status of a video generation job."""

    QUEUED = "queued"
    PROCESSING = "processing"
    COMPLETED = "completed"
    FAILED = "failed"


class VideoPipelineResponse(BaseModel):
    """
    Response from video processing/generation.
    """

    model_config = ConfigDict(extra="forbid")

    request_id: str
    status: VideoGenerationStatus = VideoGenerationStatus.COMPLETED
    video_base64: Optional[str] = Field(
        default=None,
        description="Base64-encoded MP4 byte string (legacy, prefer video_url).",
    )
    video_url: Optional[str] = Field(
        default=None,
        description="Relative URL to download the generated video (e.g. /api/v1/video/download/{id}).",
    )
    total_frames: int = Field(
        ..., ge=0,
        description="Total number of frames in the output.",
    )
    duration_seconds: float = Field(
        ..., ge=0.0,
        description="Total duration of the output video in seconds.",
    )
    processing_time_ms: float = Field(
        ..., ge=0.0,
        description="Total video processing time in milliseconds.",
    )
    original_dimensions: Optional[tuple[int, int]] = Field(
        default=None,
        description="(width, height) of the source video or frames.",
    )
    result_dimensions: Optional[tuple[int, int]] = Field(
        default=None,
        description="(width, height) of the output video.",
    )
    effects_applied: List[str] = Field(
        default_factory=list,
        description="Names of successfully applied effects.",
    )
    error_message: Optional[str] = Field(
        default=None,
        description="Error message if status is FAILED.",
    )


class ImagePayload(BaseModel):
    """A single base64-encoded image for video generation."""

    data: str = Field(..., description="Base64-encoded image bytes.")
    mime_type: str = Field(default="image/jpeg", description="MIME type of the image.")


class VideoFromImagesJsonRequest(BaseModel):
    """JSON request to generate a video from base64-encoded images."""

    model_config = ConfigDict(extra="forbid")

    images: List[ImagePayload] = Field(..., min_length=2, max_length=100)
    effects: List[FrameEffect] = Field(default_factory=list)
    fps: int = Field(default=24, ge=1, le=120)
    transition_frames: int = Field(default=15, ge=0, le=60)
