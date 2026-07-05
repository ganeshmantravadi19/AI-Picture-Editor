"""
Pipeline executor — maps validated Pydantic operation schemas to native
transformation functions via an explicit, immutable registry.
"""

from __future__ import annotations

import time
from typing import Any, Callable, Dict, List, Optional, Tuple

import cv2
import numpy as np

from ..models.schemas import (
    BaseOperation,
    ContrastAdjustment,
    BrightnessAdjustment,
    ConvolutionFilter,
    BilateralFilterOp,
    LutColorGrading,
    VintageToneOp,
    CyberpunkNeonOp,
    CropOperation,
    ResizeOperation,
    PipelineRequest,
    PipelineResponse,
)
from .transforms import (
    apply_contrast,
    apply_brightness,
    apply_convolution,
    apply_bilateral_filter,
    apply_lut_grading,
    apply_vintage_tone,
    apply_cyberpunk_neon,
    apply_crop,
    apply_resize,
)


# ---------------------------------------------------------------------------
# Immutable operation registry
# Maps each operation discriminator string to its handler function.
# This is the SAFE alternative to eval()/exec()/getattr().
# ---------------------------------------------------------------------------

# Type alias for a handler: (ndarray, validated_params) -> ndarray
OpHandler = Callable[..., np.ndarray]


def _contrast_handler(img: np.ndarray, op: ContrastAdjustment) -> np.ndarray:
    return apply_contrast(img, op.exposure)


def _brightness_handler(img: np.ndarray, op: BrightnessAdjustment) -> np.ndarray:
    return apply_brightness(img, op.offset)


def _convolve_handler(img: np.ndarray, op: ConvolutionFilter) -> np.ndarray:
    kernel = np.asarray(op.kernel, dtype=np.float32)
    return apply_convolution(img, kernel)


def _bilateral_handler(img: np.ndarray, op: BilateralFilterOp) -> np.ndarray:
    return apply_bilateral_filter(
        img, op.diameter, op.sigma_color, op.sigma_space,
    )


def _lut_handler(img: np.ndarray, op: LutColorGrading) -> np.ndarray:
    return apply_lut_grading(
        img, op.alpha, op.beta, op.channel_multipliers,
    )


def _vintage_handler(img: np.ndarray, op: VintageToneOp) -> np.ndarray:
    return apply_vintage_tone(img, op.warmth, op.saturation)


def _cyberpunk_handler(img: np.ndarray, op: CyberpunkNeonOp) -> np.ndarray:
    return apply_cyberpunk_neon(
        img,
        op.bilateral_diameter,
        op.bilateral_sigma_color,
        op.bilateral_sigma_space,
        op.contrast_alpha,
        op.contrast_beta,
        op.red_multiplier,
        op.blue_multiplier,
    )


def _crop_handler(img: np.ndarray, op: CropOperation) -> np.ndarray:
    return apply_crop(img, op.center_x, op.center_y, op.width, op.height)


def _resize_handler(img: np.ndarray, op: ResizeOperation) -> np.ndarray:
    return apply_resize(img, op.width, op.height, op.maintain_aspect_ratio)


# Frozen dictionary — never mutated after module load.
OPERATION_REGISTRY: Dict[str, Tuple[type, OpHandler]] = {
    "contrast": (ContrastAdjustment, _contrast_handler),
    "brightness": (BrightnessAdjustment, _brightness_handler),
    "convolve": (ConvolutionFilter, _convolve_handler),
    "bilateral_filter": (BilateralFilterOp, _bilateral_handler),
    "lut_grading": (LutColorGrading, _lut_handler),
    "vintage_tone": (VintageToneOp, _vintage_handler),
    "cyberpunk_neon": (CyberpunkNeonOp, _cyberpunk_handler),
    "crop": (CropOperation, _crop_handler),
    "resize": (ResizeOperation, _resize_handler),
}


class PipelineExecutionError(RuntimeError):
    """Raised when a pipeline step fails during image processing."""

    def __init__(
        self,
        step_index: int,
        operation_name: str,
        original_error: Exception,
    ) -> None:
        self.step_index = step_index
        self.operation_name = operation_name
        self.original_error = original_error
        super().__init__(
            f"Pipeline step {step_index} ('{operation_name}') failed: "
            f"{type(original_error).__name__}: {original_error}"
        )


class PipelineExecutor:
    """
    Executes an ordered sequence of image processing operations against a
    NumPy image array. Each step is validated, dispatched through the
    registry, and applied in the BGR color space.
    """

    def __init__(self) -> None:
        self._operations_applied: List[str] = []

    @property
    def operations_applied(self) -> List[str]:
        """Read-only view of successfully applied operations."""
        return list(self._operations_applied)

    def execute(
        self,
        image_bgr: np.ndarray,
        pipeline: list[Any],
    ) -> np.ndarray:
        """
        Execute the full pipeline sequentially.

        Args:
            image_bgr: HxWxC uint8 ndarray in BGR color space.
            pipeline:  Ordered list of validated operation payloads.

        Returns:
            Processed HxWxC uint8 ndarray in BGR color space.

        Raises:
            PipelineExecutionError: On first failing step.
        """
        self._operations_applied.clear()
        current = image_bgr.copy()  # defensive copy to isolate input

        for idx, operation in enumerate(pipeline):
            op_name = operation.operation
            entry = OPERATION_REGISTRY.get(op_name)

            if entry is None:
                raise PipelineExecutionError(
                    idx, op_name,
                    ValueError(
                        f"Unknown operation '{op_name}'. "
                        f"Registered: {list(OPERATION_REGISTRY.keys())}"
                    ),
                )

            schema_class, handler = entry

            if not isinstance(operation, schema_class):
                raise PipelineExecutionError(
                    idx, op_name,
                    TypeError(
                        f"Expected {schema_class.__name__}, "
                        f"got {type(operation).__name__}"
                    ),
                )

            try:
                current = handler(current, operation)
            except Exception as exc:
                raise PipelineExecutionError(idx, op_name, exc) from exc

            self._operations_applied.append(op_name)

        return current

    @staticmethod
    def encode_jpeg(
        image_bgr: np.ndarray,
        quality: int = 92,
    ) -> bytes:
        """
        Encode a BGR image to JPEG bytes.

        Args:
            image_bgr: HxWxC uint8 ndarray in BGR space.
            quality:   JPEG quality [1, 100].

        Returns:
            JPEG byte buffer.
        """
        success, buffer = cv2.imencode(
            ".jpg",
            image_bgr,
            [cv2.IMWRITE_JPEG_QUALITY, quality],
        )
        if not success:
            raise RuntimeError("cv2.imencode failed — possibly invalid image data")
        return buffer.tobytes()

    @staticmethod
    def decode_jpeg(jpeg_bytes: bytes) -> np.ndarray:
        """
        Decode JPEG bytes into a BGR ndarray.

        Args:
            jpeg_bytes: Raw JPEG byte sequence.

        Returns:
            HxWxC uint8 ndarray in BGR color space.
        """
        buffer = np.frombuffer(jpeg_bytes, dtype=np.uint8)
        image = cv2.imdecode(buffer, cv2.IMREAD_COLOR)
        if image is None:
            raise ValueError("Failed to decode JPEG — corrupt or unsupported format")
        return image
