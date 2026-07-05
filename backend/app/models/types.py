"""
Core type definitions and enumerations for the AI Picture Editor domain.
"""

from enum import Enum
from dataclasses import dataclass, field
from typing import Optional


class ProcessingStatus(str, Enum):
    """Enumeration of all possible processing lifecycle states."""

    IDLE = "idle"
    IMAGE_SELECTED = "image_selected"
    UPLOADING = "uploading"
    PROCESSING = "processing"
    COMPLETED = "completed"
    FAILED = "failed"


class AppState(str, Enum):
    """Mobile application state machine phases."""

    IDLE = "IDLE"
    IMAGE_SELECTED = "IMAGE_SELECTED"
    UPLOADING_AND_PROCESSING = "UPLOADING_AND_PROCESSING"
    RENDERING_RESULT = "RENDERING_RESULT"
    CRITICAL_EXCEPTION_RECOVERY = "CRITICAL_EXCEPTION_RECOVERY"


@dataclass(frozen=True)
class BoundingBox:
    """
    Immutable bounding box with normalized coordinates [0.0, 1.0].
    All values are resolution-independent floats.
    """

    center_x: float
    center_y: float
    width: float
    height: float

    def __post_init__(self) -> None:
        if not (0.0 <= self.center_x <= 1.0):
            raise ValueError(f"center_x must be in [0,1], got {self.center_x}")
        if not (0.0 <= self.center_y <= 1.0):
            raise ValueError(f"center_y must be in [0,1], got {self.center_y}")
        if not (0.0 <= self.width <= 1.0):
            raise ValueError(f"width must be in [0,1], got {self.width}")
        if not (0.0 <= self.height <= 1.0):
            raise ValueError(f"height must be in [0,1], got {self.height}")


@dataclass(frozen=True)
class ImageDimensions:
    """Immutable image dimension descriptor."""

    width: int
    height: int
    channels: int = 3

    def __post_init__(self) -> None:
        if self.width < 1:
            raise ValueError(f"width must be >= 1, got {self.width}")
        if self.height < 1:
            raise ValueError(f"height must be >= 1, got {self.height}")
        if self.channels not in (1, 3, 4):
            raise ValueError(
                f"channels must be 1, 3, or 4, got {self.channels}"
            )

    @property
    def aspect_ratio(self) -> float:
        """Compute the width-to-height aspect ratio."""
        return self.width / self.height

    @property
    def total_pixels(self) -> int:
        """Total pixel count."""
        return self.width * self.height

    @property
    def memory_footprint_bytes(self) -> int:
        """Estimated memory footprint in bytes (8-bit depth)."""
        return self.width * self.height * self.channels
