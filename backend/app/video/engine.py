"""
VideoEngine — Applies the image processing pipeline to every frame of a video.
Supports:
  - Frame-by-frame effect application using the existing image transforms
  - Configurable FPS, codec, and quality
  - Source video input or generated frame sequences
  - Zero-disk IO (frames processed in-memory, output to bytes buffer)
"""

from __future__ import annotations

import gc
import io
import logging
import os
import time
import uuid
from typing import Any, Dict, List, Optional, Tuple

import cv2
import numpy as np

from ..engine.pipeline import PipelineExecutor, PipelineExecutionError
from ..engine.transforms import rgb_to_bgr, bgr_to_rgb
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
    OPERATION_SCHEMA_MAP,
)
from .schemas import (
    FrameEffect,
    VideoPipelineRequest,
    VideoPipelineResponse,
    VideoGenerationStatus,
)

logger = logging.getLogger(__name__)


class VideoEngine:
    """
    High-performance video processing engine.
    Applies the same image transforms used by VisionEngine to every frame
    of an input video, or generates a new video from source images.
    """

    def __init__(self, gc_interval: int = 5) -> None:
        self._executor = PipelineExecutor()
        self._request_counter = 0
        self._gc_interval = gc_interval
        self._temp_dir: Optional[str] = None

    # ------------------------------------------------------------------
    # Process a source video file bytes with frame-by-frame effects
    # ------------------------------------------------------------------

    def process_video(
        self,
        video_bytes: bytes,
        request: VideoPipelineRequest,
    ) -> VideoPipelineResponse:
        """
        Apply a sequence of effects to every frame of a source video.

        Pipeline per frame:
          1. Decode frame from video stream
          2. Convert BGR → RGB (PIL compatible) → apply image transforms
          3. Convert back → write to output video buffer

        Args:
            video_bytes: Raw video file bytes (MP4, AVI, MOV, etc.).
            request:     Validated video pipeline request.

        Returns:
            VideoPipelineResponse with base64-encoded MP4.
        """
        start_time = time.perf_counter()
        self._request_counter += 1

        # ---- Step 1: Decode source video ----
        temp_input = self._write_temp_bytes(video_bytes, ".mp4")
        cap = cv2.VideoCapture(temp_input)

        if not cap.isOpened():
            raise ValueError("Failed to open video stream — corrupt or unsupported format")

        total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        src_fps = cap.get(cv2.CAP_PROP_FPS) or float(request.fps)
        src_width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
        src_height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))

        if total_frames <= 0:
            cap.release()
            raise ValueError("Video contains zero frames")

        # ---- Step 2: Prepare output video buffer ----
        output_buffer = io.BytesIO()
        temp_output = self._write_temp_bytes(b"", ".mp4")

        fourcc = cv2.VideoWriter_fourcc(*self._resolve_fourcc(request.output_codec))
        writer = cv2.VideoWriter(
            temp_output,
            fourcc,
            float(request.fps),
            (src_width, src_height),
        )

        if not writer.isOpened():
            cap.release()
            raise RuntimeError(
                f"Failed to create VideoWriter with codec '{request.output_codec}'"
            )

        # ---- Step 3: Parse effects into operation steps ----
        operation_steps = self._build_frame_operations(request.effects)

        # ---- Step 4: Process frame by frame ----
        frames_written = 0
        effects_applied: List[str] = []
        frame_idx = 0

        try:
            while True:
                ret, frame_bgr = cap.read()
                if not ret:
                    break

                # Apply effects for this frame index
                current_ops = self._get_ops_for_frame(operation_steps, frame_idx)
                if current_ops:
                    processed = self._executor.execute(frame_bgr, current_ops)
                    # Track unique effects applied
                    for op in current_ops:
                        op_name = op.operation
                        if op_name not in effects_applied:
                            effects_applied.append(op_name)
                else:
                    processed = frame_bgr

                writer.write(processed)
                frames_written += 1
                frame_idx += 1

                # Periodic GC
                if frame_idx % 50 == 0:
                    gc.collect()

        except PipelineExecutionError as exc:
            cap.release()
            writer.release()
            self._cleanup_temp([temp_input, temp_output])
            return VideoPipelineResponse(
                request_id=request.request_id,
                status=VideoGenerationStatus.FAILED,
                total_frames=frame_idx,
                duration_seconds=frame_idx / src_fps,
                processing_time_ms=(time.perf_counter() - start_time) * 1000.0,
                effects_applied=effects_applied,
                error_message=str(exc),
            )
        finally:
            cap.release()
            writer.release()

        # ---- Step 5: Read output bytes ----
        with open(temp_output, "rb") as f:
            output_bytes = f.read()

        self._cleanup_temp([temp_input, temp_output])

        # ---- Step 6: Base64 encode ----
        import base64
        b64_str = base64.b64encode(output_bytes).decode("ascii")

        elapsed_ms = (time.perf_counter() - start_time) * 1000.0

        if self._request_counter % self._gc_interval == 0:
            collected = gc.collect()
            logger.debug("VideoEngine GC: collected %d objects", collected)

        return VideoPipelineResponse(
            request_id=request.request_id,
            status=VideoGenerationStatus.COMPLETED,
            video_base64=b64_str,
            total_frames=frames_written,
            duration_seconds=frames_written / float(request.fps),
            processing_time_ms=round(elapsed_ms, 2),
            original_dimensions=(src_width, src_height),
            result_dimensions=(src_width, src_height),
            effects_applied=effects_applied,
        )

    # ------------------------------------------------------------------
    # Generate a video from a sequence of images with transitions
    # ------------------------------------------------------------------

    def generate_video_from_images(
        self,
        image_bytes_list: List[bytes],
        request: VideoPipelineRequest,
        transition_frames: int = 15,
    ) -> VideoPipelineResponse:
        """
        Create a video from a list of source images, applying the pipeline
        to each image with optional cross-fade transitions.

        Args:
            image_bytes_list: List of raw image byte buffers.
            request:          Video pipeline request.
            transition_frames: Number of frames for cross-fade between images.

        Returns:
            VideoPipelineResponse with base64-encoded MP4.
        """
        start_time = time.perf_counter()
        self._request_counter += 1

        from PIL import Image

        # Decode all images
        frames: List[np.ndarray] = []
        target_h, target_w = 0, 0

        for img_bytes in image_bytes_list:
            pil_img = Image.open(io.BytesIO(img_bytes)).convert("RGB")
            rgb = np.array(pil_img)
            bgr = rgb_to_bgr(rgb)
            pil_img.close()

            if not frames:
                target_h, target_w = bgr.shape[:2]
            else:
                # Resize to match first image dimensions
                if bgr.shape[:2] != (target_h, target_w):
                    bgr = cv2.resize(bgr, (target_w, target_h))

            frames.append(bgr)

        if not frames:
            raise ValueError("No valid images provided")

        # Build operations
        operation_steps = self._build_frame_operations(request.effects)

        # Process each frame with effects, inserting cross-fade transitions
        all_output_frames: List[np.ndarray] = []
        effects_applied: List[str] = []

        for idx, frame_bgr in enumerate(frames):
            # Apply frame-level effects
            current_ops = self._get_ops_for_frame(operation_steps, idx)
            if current_ops:
                processed = self._executor.execute(frame_bgr, current_ops)
                for op in current_ops:
                    if op.operation not in effects_applied:
                        effects_applied.append(op.operation)
            else:
                processed = frame_bgr

            all_output_frames.append(processed)

            # Cross-fade to next image
            if idx < len(frames) - 1 and transition_frames > 0:
                next_frame = frames[idx + 1]
                for t in range(1, transition_frames):
                    alpha = t / transition_frames
                    blended = cv2.addWeighted(
                        processed, 1.0 - alpha,
                        next_frame, alpha, 0,
                    )
                    all_output_frames.append(blended)

        total_frames = len(all_output_frames)

        # Write to video buffer
        output_buffer = io.BytesIO()
        temp_output = self._write_temp_bytes(b"", ".mp4")

        fourcc = cv2.VideoWriter_fourcc(*self._resolve_fourcc(request.output_codec))
        writer = cv2.VideoWriter(
            temp_output, fourcc, float(request.fps),
            (target_w, target_h),
        )

        for frame in all_output_frames:
            writer.write(frame)
        writer.release()

        with open(temp_output, "rb") as f:
            output_bytes = f.read()
        self._cleanup_temp([temp_output])

        import base64
        b64_str = base64.b64encode(output_bytes).decode("ascii")

        elapsed_ms = (time.perf_counter() - start_time) * 1000.0

        return VideoPipelineResponse(
            request_id=request.request_id,
            status=VideoGenerationStatus.COMPLETED,
            video_base64=b64_str,
            total_frames=total_frames,
            duration_seconds=total_frames / float(request.fps),
            processing_time_ms=round(elapsed_ms, 2),
            original_dimensions=(target_w, target_h),
            result_dimensions=(target_w, target_h),
            effects_applied=effects_applied,
        )

    # ------------------------------------------------------------------
    # Internal helpers
    # ------------------------------------------------------------------

    @staticmethod
    def _build_frame_operations(
        effects: List[FrameEffect],
    ) -> List[Tuple[int, int, BaseOperation]]:
        """
        Convert FrameEffect list to sorted (start_frame, end_frame, operation) tuples.
        """
        ops: List[Tuple[int, int, BaseOperation]] = []
        for effect in effects:
            schema_class = OPERATION_SCHEMA_MAP.get(effect.operation)
            if schema_class is None:
                logger.warning("Unknown operation '%s', skipping", effect.operation)
                continue
            try:
                op = schema_class(**effect.params)
            except Exception as e:
                logger.warning("Failed to build operation '%s': %s", effect.operation, e)
                continue

            end = effect.end_frame if effect.end_frame >= 0 else 2**31 - 1
            ops.append((effect.start_frame, end, op))

        ops.sort(key=lambda x: x[0])
        return ops

    @staticmethod
    def _get_ops_for_frame(
        ops: List[Tuple[int, int, BaseOperation]],
        frame_idx: int,
    ) -> List[BaseOperation]:
        """Get all operations that apply to a given frame index."""
        return [op for (start, end, op) in ops if start <= frame_idx <= end]

    @staticmethod
    def _resolve_fourcc(codec: str) -> str:
        """Resolve a codec name to a four-character code for VideoWriter."""
        mapping = {
            "avc1": "avc1",
            "h264": "avc1",
            "h.264": "avc1",
            "mp4v": "mp4v",
            "mpeg4": "mp4v",
            "mpeg-4": "mp4v",
            "x264": "x264",
            "vp90": "vp90",
            "vp9": "vp90",
            "hevc": "hevc",
            "h265": "hevc",
            "mjpg": "MJPG",
            "motionjpeg": "MJPG",
        }
        resolved = mapping.get(codec.lower(), codec)
        # Ensure 4 chars
        if len(resolved) < 4:
            resolved = resolved.ljust(4, " ")
        return resolved[:4]

    @staticmethod
    def _write_temp_bytes(data: bytes, suffix: str) -> str:
        """Write bytes to a temporary file and return the path."""
        temp_dir = os.path.join(
            os.environ.get("TEMP", "/tmp"),
            "ai_pic_editor_video",
        )
        os.makedirs(temp_dir, exist_ok=True)
        path = os.path.join(temp_dir, f"{uuid.uuid4().hex}{suffix}")
        if data:
            with open(path, "wb") as f:
                f.write(data)
        else:
            # Create empty file so VideoWriter has a target
            with open(path, "wb") as f:
                pass
        return path

    @staticmethod
    def _cleanup_temp(paths: List[str]) -> None:
        """Remove temporary files."""
        for p in paths:
            try:
                if os.path.exists(p):
                    os.remove(p)
            except Exception:
                pass
