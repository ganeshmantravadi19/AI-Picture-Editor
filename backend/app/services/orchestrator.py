"""
PipelineOrchestrator — the polymorphic JSON-to-execution compiler.
Receives raw JSON from DeepSeek, validates it recursively against Pydantic v2
schemas, and dispatches to the VisionEngine.
"""

import json
import logging
from typing import Any, Dict, List, Optional, Tuple

from pydantic import ValidationError

from ..models.schemas import (
    BaseOperation,
    parse_pipeline_step,
    OPERATION_SCHEMA_MAP,
    PipelineRequest,
    PipelineResponse,
    ErrorResponse,
)
from ..engine.vision import VisionEngine
from ..engine.pipeline import PipelineExecutionError

logger = logging.getLogger(__name__)


class OrchestrationError(Exception):
    """Raised when the orchestrator encounters an unresolvable error."""

    def __init__(self, error_code: str, message: str,
                 details: Optional[Dict[str, Any]] = None) -> None:
        self.error_code = error_code
        self.details = details or {}
        super().__init__(message)


class PipelineOrchestrator:
    """
    Orchestrates the complete flow:
      DeepSeek JSON → validate → VisionEngine → response.
    Provides structured error boundaries at each stage.
    """

    def __init__(self, vision_engine: VisionEngine) -> None:
        self._vision = vision_engine

    # ------------------------------------------------------------------
    # Public API — process raw bytes + JSON pipeline
    # ------------------------------------------------------------------

    def process_with_json(
        self,
        image_bytes: bytes,
        json_payload: str,
    ) -> Tuple[bool, PipelineResponse | ErrorResponse, Optional[str]]:
        """
        Process an image using a JSON string as the pipeline definition.

        Three-layer exception boundary:
          1. JSON parse errors → ErrorResponse (422)
          2. Pydantic validation errors → ErrorResponse (422)
          3. Pipeline execution errors → ErrorResponse (500)

        Args:
            image_bytes:  Raw image bytes.
            json_payload: JSON string containing the pipeline definition.

        Returns:
            (success, response, request_id) tuple.
        """
        # ---- Layer 1: JSON decode ----
        try:
            raw_dict: Dict[str, Any] = json.loads(json_payload)
        except json.JSONDecodeError as exc:
            error = ErrorResponse(
                error_code="parse_failed",
                message=f"Invalid JSON: {exc.msg}",
                details={"position": exc.pos, "line": exc.lineno},
            )
            return False, error, None

        request_id = raw_dict.get("request_id", "unknown")

        # ---- Layer 2: Pydantic validation ----
        try:
            pipeline_steps = self._parse_pipeline(raw_dict)
            request = PipelineRequest(
                request_id=request_id,
                pipeline=pipeline_steps,
                quality=raw_dict.get("quality", 92),
            )
        except ValidationError as exc:
            error = ErrorResponse(
                error_code="validation_failed",
                message="Pipeline schema validation failed",
                details={"errors": exc.errors(include_url=False)},
                request_id=request_id,
            )
            return False, error, request_id
        except OrchestrationError as exc:
            error = ErrorResponse(
                error_code=exc.error_code,
                message=str(exc),
                details=exc.details,
                request_id=request_id,
            )
            return False, error, request_id

        # ---- Layer 3: Pipeline execution ----
        try:
            response: PipelineResponse = self._vision.process_image(
                image_bytes, request,
            )
            return True, response, request_id
        except PipelineExecutionError as exc:
            error = ErrorResponse(
                error_code="pipeline_execution_failed",
                message=str(exc),
                details={
                    "step_index": exc.step_index,
                    "operation": exc.operation_name,
                    "original_error": str(exc.original_error),
                },
                request_id=request_id,
            )
            return False, error, request_id
        except ValueError as exc:
            error = ErrorResponse(
                error_code="image_decode_failed",
                message=str(exc),
                request_id=request_id,
            )
            return False, error, request_id
        except RuntimeError as exc:
            error = ErrorResponse(
                error_code="internal_error",
                message=str(exc),
                request_id=request_id,
            )
            return False, error, request_id

    # ------------------------------------------------------------------
    # Internal: recursive pipeline parser
    # ------------------------------------------------------------------

    def _parse_pipeline(
        self,
        raw: Dict[str, Any],
    ) -> List[BaseOperation]:
        """
        Recursively parse and validate the pipeline array from a raw dict.

        Args:
            raw: Dictionary containing a "pipeline" key with a list of
                 operation dicts.

        Returns:
            List of validated BaseOperation instances.

        Raises:
            OrchestrationError: If the pipeline structure is invalid.
            ValidationError:    If individual operation schemas fail.
        """
        pipeline_data = raw.get("pipeline")
        if pipeline_data is None:
            # Check for error response from DeepSeek
            if "error" in raw:
                raise OrchestrationError(
                    "deepseek_rejected",
                    f"DeepSeek could not compile pipeline: {raw['error']}",
                )
            raise OrchestrationError(
                "missing_pipeline",
                "JSON payload must contain a 'pipeline' array",
                details={"keys_present": list(raw.keys())},
            )

        if not isinstance(pipeline_data, list):
            raise OrchestrationError(
                "invalid_pipeline_type",
                f"'pipeline' must be a list, got {type(pipeline_data).__name__}",
            )

        if not pipeline_data:
            raise OrchestrationError(
                "empty_pipeline",
                "'pipeline' array must contain at least one operation",
            )

        operations: List[BaseOperation] = []
        errors: List[Dict[str, Any]] = []

        for idx, step in enumerate(pipeline_data):
            if not isinstance(step, dict):
                errors.append({
                    "index": idx,
                    "error": f"Step must be a dict, got {type(step).__name__}",
                })
                continue

            try:
                validated = parse_pipeline_step(step)
                operations.append(validated)
            except ValidationError as exc:
                errors.append({
                    "index": idx,
                    "operation": step.get("operation", "unknown"),
                    "error": exc.errors(include_url=False),
                })
            except ValueError as exc:
                errors.append({
                    "index": idx,
                    "operation": step.get("operation", "unknown"),
                    "error": str(exc),
                })

        if errors:
            raise ValidationError.from_exception_data(
                "Pipeline validation failed",
                line_errors=[
                    {
                        "type": "pipeline_parse_error",
                        "loc": ("pipeline", err["index"]),
                        "msg": err["error"],
                        "input": err.get("operation", "unknown"),
                    }
                    for err in errors
                ],
            )

        return operations
