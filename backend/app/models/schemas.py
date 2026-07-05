"""
Pydantic v2 polymorphic data-validation layer.
Defines discriminated union schemas for the DeepSeek JSON-to-execution
compiler interface and all API request/response models.
"""

import io
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
from pydantic import (
    BaseModel,
    Field,
    field_validator,
    model_validator,
    ConfigDict,
)


# ---------------------------------------------------------------------------
# Operation base — discriminated by 'operation' field
# ---------------------------------------------------------------------------

class BaseOperation(BaseModel):
    """Abstract base for all image processing operations."""

    model_config = ConfigDict(extra="forbid", frozen=True, use_enum_values=True)

    operation: str = Field(
        ...,
        description="Discriminator key mapping to a registered operation handler.",
    )

    @field_validator("operation")
    @classmethod
    def operation_must_be_registered(cls, v: str) -> str:
        # Validation at the read end is done by the orchestrator;
        # here we just ensure it's a non-empty string.
        if not v or not v.strip():
            raise ValueError("operation must be a non-empty string")
        return v.strip()


# ---------------------------------------------------------------------------
# Concrete operation payloads
# ---------------------------------------------------------------------------

class ContrastAdjustment(BaseOperation):
    """Linear contrast scaling: output = clip(input * exposure, 0, 255)."""

    operation: str = Field(default="contrast", frozen=True)
    exposure: float = Field(
        default=1.0,
        ge=0.05,
        le=5.0,
        description="Multiplicative contrast factor. <1 reduces, >1 increases.",
    )


class BrightnessAdjustment(BaseOperation):
    """Linear brightness shift: output = clip(input + offset, 0, 255)."""

    operation: str = Field(default="brightness", frozen=True)
    offset: float = Field(
        default=0.0,
        ge=-255.0,
        le=255.0,
        description="Additive brightness offset in intensity units.",
    )


class ConvolutionFilter(BaseOperation):
    """Custom 2D convolution kernel applied per-channel."""

    operation: str = Field(default="convolve", frozen=True)
    kernel: list[list[float]] = Field(
        ...,
        min_length=1,
        description="Square convolution kernel as NxN matrix.",
    )

    @field_validator("kernel")
    @classmethod
    def kernel_must_be_square_odd(cls, v: list[list[float]]) -> list[list[float]]:
        n_rows = len(v)
        if n_rows == 0:
            raise ValueError("kernel must not be empty")
        n_cols = len(v[0])
        if n_rows != n_cols:
            raise ValueError(
                f"kernel must be square, got {n_rows}x{n_cols}"
            )
        if n_rows % 2 == 0:
            raise ValueError(
                f"kernel dimensions must be odd, got {n_rows}"
            )
        # Validate all rows have same length
        for i, row in enumerate(v):
            if len(row) != n_cols:
                raise ValueError(
                    f"row {i} has {len(row)} columns, expected {n_cols}"
                )
        return v


class BilateralFilterOp(BaseOperation):
    """
    Edge-preserving bilateral filter.
    Smooths images while retaining sharp edges — ideal for cyberpunk
    preprocessing.
    """

    operation: str = Field(default="bilateral_filter", frozen=True)
    diameter: int = Field(
        default=9,
        ge=1,
        le=31,
        description="Diameter of each pixel neighborhood (odd).",
    )
    sigma_color: float = Field(
        default=75.0,
        ge=1.0,
        le=255.0,
        description="Filter sigma in the color space.",
    )
    sigma_space: float = Field(
        default=75.0,
        ge=1.0,
        le=255.0,
        description="Filter sigma in the coordinate space.",
    )


class LutColorGrading(BaseOperation):
    """
    Look-Up Table color grading.
    Applies a per-channel mapping function using a precomputed 256-entry LUT.
    """

    operation: str = Field(default="lut_grading", frozen=True)
    alpha: float = Field(
        default=1.4,
        ge=0.1,
        le=5.0,
        description="Contrast multiplier for LUT generation.",
    )
    beta: float = Field(
        default=-20.0,
        ge=-255.0,
        le=0.0,
        description="Brightness offset for LUT generation (shadows).",
    )
    channel_multipliers: Optional[list[float]] = Field(
        default=None,
        min_length=3,
        max_length=3,
        description="Per-channel multipliers [R, G, B] applied after LUT.",
    )


class VintageToneOp(BaseOperation):
    """
    Cinematic vintage tone transformation using a 3x3 color matrix
    and warm offset.
    """

    operation: str = Field(default="vintage_tone", frozen=True)
    warmth: float = Field(
        default=15.0,
        ge=-50.0,
        le=50.0,
        description="Warmth shift added to the red channel after matrix transform.",
    )
    saturation: float = Field(
        default=0.85,
        ge=0.0,
        le=2.0,
        description="Saturation multiplier applied after matrix transform.",
    )


class CyberpunkNeonOp(BaseOperation):
    """
    Advanced cyberpunk/neon pipeline:
      Bilateral filter → LUT contrast → channel color shift → high saturation.
    """

    operation: str = Field(default="cyberpunk_neon", frozen=True)
    bilateral_diameter: int = Field(
        default=9, ge=1, le=31,
        description="Bilateral filter diameter.",
    )
    bilateral_sigma_color: float = Field(
        default=75.0, ge=1.0, le=255.0,
    )
    bilateral_sigma_space: float = Field(
        default=75.0, ge=1.0, le=255.0,
    )
    contrast_alpha: float = Field(
        default=1.5, ge=0.1, le=5.0,
        description="Contrast multiplier for LUT.",
    )
    contrast_beta: float = Field(
        default=-25.0, ge=-255.0, le=0.0,
        description="Shadow offset for LUT.",
    )
    red_multiplier: float = Field(
        default=0.85, ge=0.0, le=3.0,
        description="Red channel multiplier after LUT.",
    )
    blue_multiplier: float = Field(
        default=1.3, ge=0.0, le=3.0,
        description="Blue channel multiplier after LUT.",
    )


class CropOperation(BaseOperation):
    """
    Crop using normalized bounding-box coordinates [0.0, 1.0].
    """

    operation: str = Field(default="crop", frozen=True)
    center_x: float = Field(
        ..., ge=0.0, le=1.0,
        description="Normalized X coordinate of crop center.",
    )
    center_y: float = Field(
        ..., ge=0.0, le=1.0,
        description="Normalized Y coordinate of crop center.",
    )
    width: float = Field(
        ..., ge=0.01, le=1.0,
        description="Normalized crop width (fraction of image width).",
    )
    height: float = Field(
        ..., ge=0.01, le=1.0,
        description="Normalized crop height (fraction of image height).",
    )


class ResizeOperation(BaseOperation):
    """Resize to exact pixel dimensions with aspect-ratio options."""

    operation: str = Field(default="resize", frozen=True)
    width: int = Field(..., ge=1, le=16384)
    height: int = Field(..., ge=1, le=16384)
    maintain_aspect_ratio: bool = Field(
        default=True,
        description="If True, fit inside the box while keeping ratio.",
    )


# ---------------------------------------------------------------------------
# Operation schema map — maps discriminator strings to Pydantic model classes
# Used by the orchestrator for manual polymorphic dispatch (avoids Pydantic
# discriminated union bugs across versions).
# ---------------------------------------------------------------------------

OPERATION_SCHEMA_MAP: dict[str, type[BaseOperation]] = {
    "contrast": ContrastAdjustment,
    "brightness": BrightnessAdjustment,
    "convolve": ConvolutionFilter,
    "bilateral_filter": BilateralFilterOp,
    "lut_grading": LutColorGrading,
    "vintage_tone": VintageToneOp,
    "cyberpunk_neon": CyberpunkNeonOp,
    "crop": CropOperation,
    "resize": ResizeOperation,
}


def parse_pipeline_step(data: dict[str, Any]) -> BaseOperation:
    """
    Manually parse and validate a single pipeline step dict against the
    correct Pydantic schema based on its 'operation' discriminator field.

    This avoids relying on Pydantic's discriminated union which has
    cross-version compatibility issues.
    """
    op_name = data.get("operation", "")
    schema_class = OPERATION_SCHEMA_MAP.get(op_name)
    if schema_class is None:
        raise ValueError(
            f"Unknown operation '{op_name}'. "
            f"Supported: {list(OPERATION_SCHEMA_MAP.keys())}"
        )
    return schema_class(**data)


# ---------------------------------------------------------------------------
# Top-level request / response models
# ---------------------------------------------------------------------------

class PipelineRequest(BaseModel):
    """
    Full processing request submitted by the DeepSeek orchestrator.
    Contains an ordered list of pipeline steps to apply sequentially.
    """

    model_config = ConfigDict(extra="forbid")

    request_id: str = Field(
        default_factory=lambda: str(uuid.uuid4()),
        description="Unique request identifier for tracing.",
    )
    # Pipeline steps are pre-validated by the orchestrator.
    # Using list[Any] to avoid Pydantic's type-stripping of subclass fields
    # when validating against the abstract base type.
    pipeline: list[Any] = Field(
        ..., min_length=1, max_length=50,
        description="Ordered list of pre-validated operation objects.",
    )
    quality: int = Field(
        default=92, ge=10, le=100,
        description="Output JPEG quality (10=worst, 100=best).",
    )

    def get_parsed_pipeline(self) -> list[BaseOperation]:
        """Return the already-validated pipeline."""
        return self.pipeline  # type: ignore[return-value]


class PipelineResponse(BaseModel):
    """
    Response returned after successful pipeline execution.
    Contains a Base64-encoded JPEG and execution metadata.
    """

    model_config = ConfigDict(extra="forbid")

    request_id: str
    status: str = Field(default="completed", frozen=True)
    image_base64: str = Field(
        ..., description="Base64-encoded JPEG byte string of the result.",
    )
    original_dimensions: tuple[int, int] = Field(
        ..., description="(width, height) of the source image.",
    )
    result_dimensions: tuple[int, int] = Field(
        ..., description="(width, height) of the output image.",
    )
    processing_time_ms: float = Field(
        ..., ge=0.0,
        description="Total pipeline execution time in milliseconds.",
    )
    operations_applied: list[str] = Field(
        ..., description="Names of successfully applied operations.",
    )


class ImageUploadResponse(BaseModel):
    """
    Intermediate response after image upload, before pipeline execution.
    """

    model_config = ConfigDict(extra="forbid")

    filename: str
    content_type: str
    size_bytes: int
    dimensions: tuple[int, int]
    request_id: str
    upload_timestamp: str = Field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat(),
    )


class HealthResponse(BaseModel):
    """Backend health-check payload."""

    model_config = ConfigDict(extra="forbid")

    status: str = Field(default="healthy", frozen=True)
    version: str = Field(default="1.0.0", frozen=True)
    timestamp: str = Field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat(),
    )


class ErrorResponse(BaseModel):
    """Standardized error response across all endpoints."""

    model_config = ConfigDict(extra="forbid")

    error_code: str = Field(
        ..., description="Machine-readable error classifier.",
    )
    message: str = Field(
        ..., description="Human-readable error description.",
    )
    request_id: Optional[str] = Field(
        default=None,
        description="Correlation ID for server-side tracing.",
    )
    details: Optional[dict[str, Any]] = Field(
        default=None,
        description="Optional structured error context.",
    )
    timestamp: str = Field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat(),
    )


class DeepSeekResponse(BaseModel):
    """
    Raw response envelope from DeepSeek's API gateway.
    Wraps the content and usage metadata.
    """

    model_config = ConfigDict(extra="allow")

    id: str
    object: str = "chat.completion"
    created: int
    model: str
    choices: list[dict[str, Any]]
    usage: dict[str, Any] = Field(default_factory=dict)

    @model_validator(mode="after")
    def extract_pipeline(self) -> "DeepSeekResponse":
        """
        Validate that at least one choice exists with content.
        The actual JSON->PipelineRequest parse is handled by the orchestrator.
        """
        if not self.choices:
            raise ValueError("DeepSeek returned zero choices")
        return self
