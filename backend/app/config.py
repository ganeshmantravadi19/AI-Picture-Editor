"""
Application configuration loaded from environment variables.
"""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from typing import Optional

from dotenv import load_dotenv

load_dotenv()


@dataclass(frozen=True)
class Settings:
    """Immutable application settings."""

    # Server
    host: str = field(
        default_factory=lambda: os.environ.get("HOST", "0.0.0.0"),
    )
    port: int = field(
        default_factory=lambda: int(os.environ.get("PORT", "8000")),
    )
    log_level: str = field(
        default_factory=lambda: os.environ.get("LOG_LEVEL", "INFO"),
    )
    allowed_origins: list[str] = field(
        default_factory=lambda: os.environ.get(
            "CORS_ORIGINS",
            "http://localhost:8000,http://10.0.2.2:8000,http://192.168.*:*",
        ).split(","),
    )

    # DeepSeek
    deepseek_api_key: Optional[str] = field(
        default_factory=lambda: os.environ.get("DEEPSEEK_API_KEY"),
    )
    deepseek_base_url: Optional[str] = field(
        default_factory=lambda: os.environ.get(
            "DEEPSEEK_BASE_URL",
            "https://api.deepseek.com/v1",
        ),
    )
    deepseek_model: str = field(
        default_factory=lambda: os.environ.get(
            "DEEPSEEK_MODEL", "deepseek-chat",
        ),
    )

    # Processing
    max_upload_size_mb: int = field(
        default_factory=lambda: int(
            os.environ.get("MAX_UPLOAD_SIZE_MB", "50"),
        ),
    )
    jpeg_quality: int = field(
        default_factory=lambda: int(os.environ.get("JPEG_QUALITY", "92")),
    )
    gc_interval: int = field(
        default_factory=lambda: int(os.environ.get("GC_INTERVAL", "5")),
    )

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_size_mb * 1024 * 1024


settings = Settings()
