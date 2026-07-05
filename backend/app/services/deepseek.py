"""
DeepSeek API integration client.
Provides an asynchronous HTTPX-based wrapper around DeepSeek's chat completions
endpoint for generating image processing pipelines from natural language prompts.
"""

from __future__ import annotations

import json
import logging
import os
from typing import Any, Optional

import httpx

from ..models.schemas import DeepSeekResponse

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# DeepSeek system instruction — forces raw JSON-only output
# ---------------------------------------------------------------------------

SYSTEM_INSTRUCTION: str = """\
You are a strict JSON-only image processing pipeline compiler. \
You receive a natural language description of image edits and must respond \
with **only** a valid JSON object containing a "pipeline" array. \
No markdown, no code fences, no prose, no conversation — just raw JSON.

Each element in the "pipeline" array must have an "operation" field and a \
"params" object with the required parameters for that operation.

Supported operations and their parameters:

1. {"operation": "contrast", "exposure": float [0.05-5.0]}
2. {"operation": "brightness", "offset": float [-255-255]}
3. {"operation": "convolve", "kernel": [[float]]}  (square odd-dimension matrix)
4. {"operation": "bilateral_filter", "diameter": int [1-31 odd], \
"sigma_color": float, "sigma_space": float}
5. {"operation": "lut_grading", "alpha": float [0.1-5.0], "beta": float [-255-0], \
"channel_multipliers": [R, G, B] or null}
6. {"operation": "vintage_tone", "warmth": float [-50-50], "saturation": float [0-2]}
7. {"operation": "cyberpunk_neon", "bilateral_diameter": int, \
"bilateral_sigma_color": float, "bilateral_sigma_space": float, \
"contrast_alpha": float, "contrast_beta": float, \
"red_multiplier": float, "blue_multiplier": float}
8. {"operation": "crop", "center_x": float [0-1], "center_y": float [0-1], \
"width": float [0.01-1], "height": float [0.01-1]}
9. {"operation": "resize", "width": int, "height": int, \
"maintain_aspect_ratio": bool}

Example valid response:
{"pipeline": [{"operation": "contrast", "exposure": 1.2}, \
{"operation": "vintage_tone", "warmth": 10.0, "saturation": 0.8}]}

If the request is ambiguous or impossible, respond with:
{"error": "description of why the request cannot be compiled"}
"""


class DeepSeekClient:
    """
    Async HTTPX-based client for DeepSeek's API.
    Communicates with configurable base URL and API key.
    """

    def __init__(
        self,
        api_key: Optional[str] = None,
        base_url: Optional[str] = None,
        model: str = "deepseek-chat",
        timeout_seconds: float = 30.0,
        max_retries: int = 2,
    ) -> None:
        """
        Args:
            api_key:         DeepSeek API key. Falls back to DEEPSEEK_API_KEY env.
            base_url:        API base URL. Falls back to DEEPSEEK_BASE_URL env,
                             or default "https://api.deepseek.com/v1".
            model:           Model identifier.
            timeout_seconds: Request timeout.
            max_retries:     Number of retries on transient failures.
        """
        self._api_key = api_key or os.environ.get("DEEPSEEK_API_KEY", "")
        if not self._api_key:
            logger.warning(
                "No DEEPSEEK_API_KEY configured. "
                "DeepSeek integration will return mock pipelines."
            )

        self._base_url = (
            base_url
            or os.environ.get("DEEPSEEK_BASE_URL")
            or "https://api.deepseek.com/v1"
        )
        self._model = model
        self._timeout = httpx.Timeout(timeout_seconds)
        self._max_retries = max_retries

        self._client: httpx.AsyncClient = httpx.AsyncClient(
            base_url=self._base_url,
            timeout=self._timeout,
            headers={
                "Authorization": f"Bearer {self._api_key}",
                "Content-Type": "application/json",
            },
        )

    async def compile_pipeline(
        self,
        user_prompt: str,
    ) -> dict[str, Any]:
        """
        Send a natural language prompt to DeepSeek and return the compiled
        JSON pipeline dictionary.

        Args:
            user_prompt: Natural language description of desired edits.

        Returns:
            Parsed JSON dictionary containing either a "pipeline" array
            or an "error" string.

        Raises:
            httpx.HTTPStatusError: On non-2xx API responses.
            json.JSONDecodeError: If DeepSeek returns unparseable text.
        """
        if not self._api_key:
            # Development fallback — return a mock pipeline
            logger.info("No API key: returning mock pipeline for prompt")
            return self._mock_pipeline(user_prompt)

        payload = {
            "model": self._model,
            "messages": [
                {"role": "system", "content": SYSTEM_INSTRUCTION},
                {"role": "user", "content": user_prompt},
            ],
            "temperature": 0.1,  # Low temperature for deterministic output
            "max_tokens": 2048,
        }

        last_exception: Optional[Exception] = None

        for attempt in range(self._max_retries + 1):
            try:
                response = await self._client.post(
                    "/chat/completions",
                    json=payload,
                )
                response.raise_for_status()
                raw: dict[str, Any] = response.json()

                # Validate structure
                deepseek_resp = DeepSeekResponse(**raw)

                # Extract content from first choice
                content: str = (
                    deepseek_resp.choices[0]
                    .get("message", {})
                    .get("content", "")
                )

                if not content:
                    raise ValueError("DeepSeek returned empty content")

                # Parse the JSON from the content
                # Strip any potential markdown fences
                content = content.strip()
                if content.startswith("```"):
                    # Remove code fence
                    first_newline = content.find("\n")
                    if first_newline != -1:
                        content = content[first_newline:].strip()
                    if content.endswith("```"):
                        content = content[:-3].strip()

                parsed: dict[str, Any] = json.loads(content)
                return parsed

            except (httpx.HTTPStatusError, httpx.TimeoutException,
                    json.JSONDecodeError, ValueError) as exc:
                last_exception = exc
                logger.warning(
                    "DeepSeek API attempt %d/%d failed: %s",
                    attempt + 1, self._max_retries + 1, exc,
                )
                if attempt < self._max_retries:
                    continue
                raise

        # Should not reach here, but satisfy the type checker
        raise RuntimeError(
            f"DeepSeek API failed after {self._max_retries + 1} attempts"
        ) from last_exception

    async def close(self) -> None:
        """Gracefully close the underlying HTTPX client."""
        await self._client.aclose()

    # ------------------------------------------------------------------
    # Mock pipeline generator (development / no-key fallback)
    # ------------------------------------------------------------------

    @staticmethod
    def _mock_pipeline(prompt: str) -> dict[str, Any]:
        """
        Generate a plausible pipeline based on keyword matching.
        Used when no API key is configured — enables local development.
        """
        prompt_lower = prompt.lower()
        pipeline: list[dict[str, Any]] = []

        if "vintage" in prompt_lower or "warm" in prompt_lower or "film" in prompt_lower:
            pipeline.append({
                "operation": "vintage_tone",
                "warmth": 12.0,
                "saturation": 0.8,
            })
        elif "cyberpunk" in prompt_lower or "neon" in prompt_lower:
            pipeline.append({"operation": "cyberpunk_neon", "bilateral_diameter": 9,
                             "bilateral_sigma_color": 75.0, "bilateral_sigma_space": 75.0,
                             "contrast_alpha": 1.5, "contrast_beta": -25.0,
                             "red_multiplier": 0.85, "blue_multiplier": 1.3})
        elif "contrast" in prompt_lower:
            pipeline.append({"operation": "contrast", "exposure": 1.3})
        else:
            # Default: subtle enhancement
            pipeline.append({"operation": "contrast", "exposure": 1.1})
            pipeline.append({"operation": "brightness", "offset": 5.0})

        return {"pipeline": pipeline}
