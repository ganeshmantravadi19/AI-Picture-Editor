"""
VisionEngine — high-level orchestrator for the computer vision subsystem.
Manages the full lifecycle: raw bytes → PIL → NumPy/OpenCV → processing → encode.
"""

from __future__ import annotations

import io
import gc
import time
import logging
from typing import Optional, Tuple

import cv2
import numpy as np
from PIL import Image, UnidentifiedImageError

from .pipeline import PipelineExecutor, PipelineExecutionError
from .transforms import rgb_to_bgr, bgr_to_rgb
from ..models.schemas import PipelineRequest, PipelineResponse

logger = logging.getLogger(__name__)


class VisionEngine:
    """
    Central vision processing engine.
    Owns a PipelineExecutor and exposes a single async-safe entry point
    for processing image bytes through a DeepSeek-generated pipeline.
    """

    def __init__(self, gc_interval: int = 5) -> None:
        """
        Args:
            gc_interval: Run explicit gc.collect() every N requests.
        """
        self._executor = PipelineExecutor()
        self._request_counter: int = 0
        self._gc_interval = gc_interval

    @property
    def executor(self) -> PipelineExecutor:
        """Expose for direct use if needed."""
        return self._executor

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    def process_image(
        self,
        image_bytes: bytes,
        request: PipelineRequest,
    ) -> PipelineResponse:
        """
        Full processing pipeline: decode → color-convert → execute → encode.

        Args:
            image_bytes: Raw image bytes (JPEG, PNG, WebP, etc.).
            request:     Validated pipeline request.

        Returns:
            PipelineResponse containing base64-encoded result JPEG.

        Raises:
            ValueError:      If the image cannot be decoded.
            PipelineExecutionError: If a pipeline step fails.
        """
        start_time = time.perf_counter()
        self._request_counter += 1

        # ---- Step 1: Decode to PIL (RGB) ----
        pil_image = self._bytes_to_pil(image_bytes)
        original_size = pil_image.size  # (width, height)

        # ---- Step 2: PIL RGB -> NumPy RGB -> OpenCV BGR ----
        rgb_array = np.array(pil_image)
        # Explicitly close PIL object to free its memory before processing
        pil_image.close()
        del pil_image

        bgr_array = rgb_to_bgr(rgb_array)
        # Free the RGB array — no longer needed
        del rgb_array

        # ---- Step 3: Execute pipeline in BGR space ----
        parsed_pipeline = request.get_parsed_pipeline()
        result_bgr = self._executor.execute(bgr_array, parsed_pipeline)
        del bgr_array  # Free input if it wasn't reused

        # ---- Step 4: Encode result to JPEG bytes ----
        result_rgb = bgr_to_rgb(result_bgr)
        del result_bgr

        jpeg_bytes = self._ndarray_to_jpeg(result_rgb, request.quality)
        result_size = (result_rgb.shape[1], result_rgb.shape[0])
        del result_rgb

        # ---- Step 5: Base64 encode ----
        import base64
        base64_str = base64.b64encode(jpeg_bytes).decode("ascii")
        del jpeg_bytes

        elapsed_ms = (time.perf_counter() - start_time) * 1000.0

        # ---- Step 6: Deterministic GC (periodic) ----
        if self._request_counter % self._gc_interval == 0:
            collected = gc.collect()
            logger.debug(
                "Periodic GC: collected %d objects after %d requests",
                collected, self._request_counter,
            )

        return PipelineResponse(
            request_id=request.request_id,
            image_base64=base64_str,
            original_dimensions=original_size,
            result_dimensions=result_size,
            processing_time_ms=round(elapsed_ms, 2),
            operations_applied=self._executor.operations_applied,
        )

    # ------------------------------------------------------------------
    # Internal helpers
    # ------------------------------------------------------------------

    @staticmethod
    def _bytes_to_pil(data: bytes) -> Image.Image:
        """
        Convert raw bytes to a PIL Image using io.BytesIO.
        No disk writes occur at any point.
        """
        try:
            buffer = io.BytesIO(data)
            image = Image.open(buffer)
            # Force decode into RGB to catch corrupt headers early
            image = image.convert("RGB")
            return image
        except UnidentifiedImageError as exc:
            raise ValueError(
                f"Cannot identify image format from byte stream: {exc}"
            ) from exc
        except Exception as exc:
            raise ValueError(
                f"Failed to decode image bytes: {type(exc).__name__}: {exc}"
            ) from exc

    @staticmethod
    def _ndarray_to_jpeg(
        rgb_array: np.ndarray,
        quality: int = 92,
    ) -> bytes:
        """
        Encode an RGB ndarray to JPEG bytes.
        Uses OpenCV for maximum encoding speed.
        """
        # OpenCV expects BGR for imencode
        bgr_for_encode = rgb_to_bgr(rgb_array)
        success, buffer = cv2.imencode(
            ".jpg",
            bgr_for_encode,
            [cv2.IMWRITE_JPEG_QUALITY, quality],
        )
        if not success:
            raise RuntimeError("JPEG encoding failed — check image validity")
        return buffer.tobytes()
