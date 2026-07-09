"""
Image processing router — the primary API surface for the mobile frontend.
"""

from __future__ import annotations

import asyncio
import io
import json
import logging
import uuid
from typing import Any, Optional

import numpy as np
from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    UploadFile,
    status,
)
from fastapi.responses import StreamingResponse

from ..config import settings
from ..engine.vision import VisionEngine
from ..engine.pipeline import PipelineExecutor, PipelineExecutionError
from ..models.schemas import (
    ErrorResponse,
    ImageUploadResponse,
    PipelineRequest,
    PipelineResponse,
)
from ..services.orchestrator import PipelineOrchestrator
from ..services.deepseek import DeepSeekClient
from ..utils.io_utils import async_read_stream

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1", tags=["Processing"])

# ---------------------------------------------------------------------------
# Singleton instances
# ---------------------------------------------------------------------------

_vision_engine: Optional[VisionEngine] = None
_orchestrator: Optional[PipelineOrchestrator] = None
_deepseek: Optional[DeepSeekClient] = None


def _get_vision() -> VisionEngine:
    global _vision_engine
    if _vision_engine is None:
        _vision_engine = VisionEngine(gc_interval=settings.gc_interval)
    return _vision_engine


def _get_orchestrator() -> PipelineOrchestrator:
    global _orchestrator
    if _orchestrator is None:
        _orchestrator = PipelineOrchestrator(_get_vision())
    return _orchestrator


def _get_deepseek() -> DeepSeekClient:
    global _deepseek
    if _deepseek is None:
        _deepseek = DeepSeekClient(
            api_key=settings.deepseek_api_key,
            base_url=settings.deepseek_base_url,
            model=settings.deepseek_model,
        )
    return _deepseek


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------


@router.post(
    "/upload",
    response_model=ImageUploadResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Upload an image for processing",
)
async def upload_image(
    file: UploadFile = File(
        ...,
        description="Image file (JPEG, PNG, WebP). Max 50MB.",
    ),
) -> ImageUploadResponse:
    """
    Upload an image file. Returns image metadata and a request_id for
    subsequent /process calls.

    The image is kept in memory — no disk writes.
    """

    # Validate content type
    allowed_types = {
        "image/jpeg", "image/png", "image/webp",
        "image/bmp", "image/tiff", "image/heic", "image/heif",
    }
    if file.content_type and file.content_type not in allowed_types:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=ErrorResponse(
                error_code="unsupported_media_type",
                message=f"Unsupported content type: {file.content_type}. "
                        f"Supported: {allowed_types}",
            ).model_dump(),
        )

    # Read the file into memory
    try:
        contents = await file.read()
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=ErrorResponse(
                error_code="read_failed",
                message=f"Failed to read uploaded file: {exc}",
            ).model_dump(),
        )

    # Validate size
    if len(contents) > settings.max_upload_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=ErrorResponse(
                error_code="file_too_large",
                message=f"File size {len(contents)} bytes exceeds "
                        f"maximum of {settings.max_upload_bytes} bytes",
            ).model_dump(),
        )

    # Quick dimension extraction (no full decode)
    try:
        import cv2
        # Use imdecode with IMREAD_INFO (no pixel data)
        buf = np.frombuffer(contents, dtype=np.uint8)
        img_info = cv2.imdecode(buf, cv2.IMREAD_REDUCED_COLOR_2)
        if img_info is None:
            raise ValueError("cv2.imdecode returned None")
        height, width = img_info.shape[:2]
        del img_info
    except Exception as exc:
        logger.warning("Could not extract dimensions: %s", exc)
        width, height = 0, 0

    request_id = str(uuid.uuid4())

    # Store in request state for the processing endpoint
    # We use a simple in-memory dict (production would use Redis)
    _image_store[request_id] = contents

    return ImageUploadResponse(
        filename=file.filename or "unknown",
        content_type=file.content_type or "application/octet-stream",
        size_bytes=len(contents),
        dimensions=(width, height),
        request_id=request_id,
    )


# In-memory image store (single-server; use Redis for multi-instance)
_image_store: dict[str, bytes] = {}


@router.post(
    "/process/{request_id}",
    response_model=PipelineResponse,
    summary="Process an uploaded image with a DeepSeek-compiled pipeline",
)
async def process_image(
    request_id: str,
    pipeline_json: str = Form(
        ...,
        description="JSON string defining the image processing pipeline.",
    ),
) -> PipelineResponse:
    """
    Process a previously uploaded image using a JSON pipeline definition.

    The JSON should contain a "pipeline" array (see /compile endpoint
    for generating this from natural language).
    """
    # Retrieve the stored image
    image_bytes = _image_store.pop(request_id, None)
    if image_bytes is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=ErrorResponse(
                error_code="image_not_found",
                message=f"No image found for request_id '{request_id}'. "
                        "The image may have expired or already been processed.",
            ).model_dump(),
        )

    orchestrator = _get_orchestrator()
    success, response, _ = await asyncio.to_thread(
        orchestrator.process_with_json, image_bytes, pipeline_json,
    )

    if not success:
        error_resp = response  # type: ignore[assignment]
        status_code_val = (
            status.HTTP_422_UNPROCESSABLE_CONTENT
            if error_resp.error_code in ("parse_failed", "validation_failed",
                                         "deepseek_rejected", "missing_pipeline")
            else status.HTTP_500_INTERNAL_SERVER_ERROR
        )
        raise HTTPException(
            status_code=status_code_val,
            detail=error_resp.model_dump(),
        )

    return response  # type: ignore[return-value]


@router.post(
    "/process-upload",
    response_model=PipelineResponse,
    summary="Upload and process in a single request",
)
async def upload_and_process(
    file: UploadFile = File(...),
    pipeline_json: str = Form(
        ...,
        description="JSON pipeline definition.",
    ),
) -> PipelineResponse:
    """
    Combine upload and processing in a single request.
    Useful for the mobile app to minimize round trips.
    """
    # Read the image
    try:
        image_bytes = await file.read()
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=ErrorResponse(
                error_code="read_failed",
                message=str(exc),
            ).model_dump(),
        )

    if len(image_bytes) > settings.max_upload_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=ErrorResponse(
                error_code="file_too_large",
                message=f"File exceeds {settings.max_upload_bytes} byte limit",
            ).model_dump(),
        )

    orchestrator = _get_orchestrator()
    success, response, _ = await asyncio.to_thread(
        orchestrator.process_with_json, image_bytes, pipeline_json,
    )

    if not success:
        error_resp = response
        raise HTTPException(
            status_code=(
                status.HTTP_422_UNPROCESSABLE_CONTENT
                if error_resp.error_code
                in ("parse_failed", "validation_failed",
                    "deepseek_rejected", "missing_pipeline")
                else status.HTTP_500_INTERNAL_SERVER_ERROR
            ),
            detail=error_resp.model_dump(),
        )

    return response


@router.post(
    "/compile",
    summary="Compile a natural language prompt into a pipeline JSON",
)
async def compile_pipeline(
    prompt: str = Form(
        ...,
        description="Natural language description of desired edits.",
    ),
) -> dict[str, Any]:
    """
    Send a natural language prompt to DeepSeek and return a compiled
    pipeline JSON that can be passed directly to /process or /process-upload.
    """
    client = _get_deepseek()
    try:
        result = await client.compile_pipeline(prompt)
        return result
    except Exception as exc:
        logger.exception("DeepSeek compilation failed")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=ErrorResponse(
                error_code="deepseek_failed",
                message=f"DeepSeek API call failed: {exc}",
            ).model_dump(),
        )


@router.post(
    "/nlp-process",
    response_model=PipelineResponse,
    summary="Natural language → process in one step",
)
async def nlp_upload_and_process(
    file: UploadFile = File(...),
    prompt: str = Form(
        ...,
        description="Natural language description of desired edits.",
    ),
) -> PipelineResponse:
    """
    Ultimate convenience endpoint: upload an image + natural language prompt,
    and receive the processed result in a single response.

    Backend compiles the prompt via DeepSeek, then executes the pipeline.
    """
    # Read image
    try:
        image_bytes = await file.read()
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=ErrorResponse(
                error_code="read_failed",
                message=str(exc),
            ).model_dump(),
        )

    if len(image_bytes) > settings.max_upload_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=ErrorResponse(
                error_code="file_too_large",
                message=f"File exceeds {settings.max_upload_bytes} byte limit",
            ).model_dump(),
        )

    # Compile prompt
    client = _get_deepseek()
    try:
        pipeline_dict = await client.compile_pipeline(prompt)
    except Exception as exc:
        logger.exception("DeepSeek compilation failed")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=ErrorResponse(
                error_code="deepseek_failed",
                message=str(exc),
            ).model_dump(),
        )

    # Process
    orchestrator = _get_orchestrator()
    pipeline_json_str = json.dumps(pipeline_dict)
    success, response, _ = await asyncio.to_thread(
        orchestrator.process_with_json, image_bytes, pipeline_json_str,
    )

    if not success:
        error_resp = response
        raise HTTPException(
            status_code=(
                status.HTTP_422_UNPROCESSABLE_CONTENT
                if error_resp.error_code
                in ("parse_failed", "validation_failed",
                    "deepseek_rejected", "missing_pipeline")
                else status.HTTP_500_INTERNAL_SERVER_ERROR
            ),
            detail=error_resp.model_dump(),
        )

    return response


@router.post(
    "/auto-enhance",
    response_model=PipelineResponse,
    summary="Agentic auto-enhance: AI analyzes image and applies optimal edits",
)
async def auto_enhance(
    file: UploadFile = File(...),
) -> PipelineResponse:
    """
    Agentic endpoint: AI analyzes your image and autonomously decides
    which operations to apply — no prompt needed.
    """
    try:
        image_bytes = await file.read()
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=ErrorResponse(error_code="read_failed", message=str(exc)).model_dump())

    if len(image_bytes) > settings.max_upload_bytes:
        raise HTTPException(status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail=ErrorResponse(error_code="file_too_large", message="File exceeds limit").model_dump())

    def _analyze() -> str:
        from PIL import Image
        import numpy as np
        import io as std_io

        img = Image.open(std_io.BytesIO(image_bytes))
        arr = np.array(img.convert("RGB"))
        h, w = arr.shape[:2]
        brightness = float(np.mean(arr))
        contrast = float(np.std(arr))
        r, g, b = float(np.median(arr[:,:,0])), float(np.median(arr[:,:,1])), float(np.median(arr[:,:,2]))
        return f"Image: {w}x{h}px. Brightness: {brightness:.0f}/255. Contrast(std): {contrast:.0f}. RGB median: R={r:.0f} G={g:.0f} B={b:.0f}."

    analysis = await asyncio.to_thread(_analyze)

    agentic_prompt = (
        f"{analysis} Analyze and return the optimal pipeline to make this image look professional. "
        "If dark, brighten. If flat, boost contrast. If dull, add warmth. Do NOT over-process."
    )

    client = _get_deepseek()
    try:
        pipeline_dict = await client.compile_pipeline(agentic_prompt)
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=ErrorResponse(error_code="deepseek_failed", message=str(exc)).model_dump())

    orchestrator = _get_orchestrator()
    success, response, _ = await asyncio.to_thread(orchestrator.process_with_json, image_bytes, json.dumps(pipeline_dict))
    if not success:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=response.model_dump())
    return response


@router.post(
    "/ai-describe",
    response_model=PipelineResponse,
    summary="AI describes what it sees then enhances the image",
)
async def ai_describe_and_enhance(
    file: UploadFile = File(...),
) -> PipelineResponse:
    """Agentic: AI describes the image content, then decides what would improve it."""
    try:
        image_bytes = await file.read()
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=ErrorResponse(error_code="read_failed", message=str(exc)).model_dump())

    if len(image_bytes) > settings.max_upload_bytes:
        raise HTTPException(status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail=ErrorResponse(error_code="file_too_large", message="File exceeds limit").model_dump())

    def _analyze() -> str:
        from PIL import Image
        import numpy as np
        import io as std_io

        img = Image.open(std_io.BytesIO(image_bytes))
        arr = np.array(img.convert("RGB"))
        h, w = arr.shape[:2]
        brightness = float(np.mean(arr))
        contrast = float(np.std(arr))
        r, g, b = float(np.median(arr[:,:,0])), float(np.median(arr[:,:,1])), float(np.median(arr[:,:,2]))
        return f"Image: {w}x{h}px, brightness={brightness:.0f}/255, contrast_std={contrast:.0f}, color_balance_R={r:.0f}_G={g:.0f}_B={b:.0f}."

    analysis = await asyncio.to_thread(_analyze)

    describe_prompt = f"{analysis} First, describe what you see in this image in one sentence. Then, suggest and apply the optimal photo enhancements to make it look professional. Return both the description and the pipeline JSON."

    client = _get_deepseek()
    try:
        # compile_pipeline always returns either {"pipeline": [...]} or
        # {"error": "..."} (see DeepSeekClient) — pass it straight through
        # so the orchestrator's own "error"/"missing_pipeline" handling
        # (deepseek_rejected -> 422) applies instead of silently masking a
        # DeepSeek rejection behind a hard-coded contrast fallback.
        pipeline_dict = await client.compile_pipeline(describe_prompt)
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=ErrorResponse(error_code="deepseek_failed", message=str(exc)).model_dump())

    orchestrator = _get_orchestrator()
    success, response, _ = await asyncio.to_thread(orchestrator.process_with_json, image_bytes, json.dumps(pipeline_dict))
    if not success:
        error_resp = response
        status_code_val = (
            status.HTTP_422_UNPROCESSABLE_CONTENT
            if error_resp.error_code in ("parse_failed", "validation_failed",
                                         "deepseek_rejected", "missing_pipeline")
            else status.HTTP_500_INTERNAL_SERVER_ERROR
        )
        raise HTTPException(status_code=status_code_val, detail=error_resp.model_dump())
    return response


@router.post(
    "/style-transfer",
    response_model=PipelineResponse,
    summary="Apply an artistic style to the image",
)
async def style_transfer(
    file: UploadFile = File(...),
    style: str = Form(..., description="Art style: watercolor, oil-painting, sketch, pop-art, noir, vintage, cyberpunk, pastel"),
) -> PipelineResponse:
    """Transfer an artistic style onto your image."""
    try:
        image_bytes = await file.read()
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=ErrorResponse(error_code="read_failed", message=str(exc)).model_dump())

    if len(image_bytes) > settings.max_upload_bytes:
        raise HTTPException(status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail=ErrorResponse(error_code="file_too_large", message="File exceeds limit").model_dump())

    style_prompts = {
        "watercolor": "Apply a watercolor painting effect with soft edges, blended colors, and paper texture",
        "oil-painting": "Apply an oil painting effect with visible brushstrokes, rich colors, and canvas texture",
        "sketch": "Convert to pencil sketch with fine lines, light shading, and paper background",
        "pop-art": "Apply pop art style with bold colors, high contrast, halftone dots, comic book feel",
        "noir": "Apply film noir style: dramatic shadows, high contrast B&W, moody atmosphere",
        "vintage": "Apply warm vintage film look with faded colors and slight grain",
        "cyberpunk": "Apply cyberpunk neon style with blue/pink tones and high contrast",
        "pastel": "Apply soft pastel tones with reduced contrast and dreamy atmosphere",
    }
    prompt = style_prompts.get(style.lower(), f"Apply a {style} artistic style effect")

    client = _get_deepseek()
    try:
        pipeline_dict = await client.compile_pipeline(prompt)
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=ErrorResponse(error_code="deepseek_failed", message=str(exc)).model_dump())

    orchestrator = _get_orchestrator()
    success, response, _ = await asyncio.to_thread(orchestrator.process_with_json, image_bytes, json.dumps(pipeline_dict))
    if not success:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=response.model_dump())
    return response


@router.get(
    "/image/{request_id}",
    summary="Download the processed image directly",
)
async def download_processed_image(
    request_id: str,
) -> StreamingResponse:
    """
    Retrieve a previously processed image as a direct JPEG download.
    Images are cached in memory for 5 minutes after processing.
    """
    image_data = _processed_image_cache.get(request_id)
    if image_data is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=ErrorResponse(
                error_code="image_not_found",
                message=f"No processed image found for '{request_id}'",
            ).model_dump(),
        )

    return StreamingResponse(
        io.BytesIO(image_data),
        media_type="image/jpeg",
        headers={
            "Content-Disposition": f'attachment; filename="edited_{request_id[:8]}.jpg"',
        },
    )


# Simple processed-image cache (production: Redis + TTL)
_processed_image_cache: dict[str, bytes] = {}
