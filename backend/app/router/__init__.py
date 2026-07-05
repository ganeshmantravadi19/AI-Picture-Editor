from .health import router as health_router
from .process import router as process_router
from .video import router as video_router

__all__ = ["health_router", "process_router", "video_router"]
