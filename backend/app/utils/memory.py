"""
Memory management utilities for deterministic GC and allocation tracking.
"""

from __future__ import annotations

import gc
import logging
import tracemalloc
from contextlib import contextmanager
from typing import Any, Generator, Optional

logger = logging.getLogger(__name__)


class AllocationTracker:
    """
    Tracks memory allocations within a scope using tracemalloc.
    Useful for profiling per-request memory pressure.
    """

    def __init__(self, enabled: bool = False) -> None:
        self._enabled = enabled
        self._snapshot_before: Optional[tracemalloc.Snapshot] = None

    def start(self) -> None:
        if self._enabled:
            if not tracemalloc.is_tracing():
                tracemalloc.start()
            self._snapshot_before = tracemalloc.take_snapshot()

    def stop(self) -> Optional[float]:
        """
        Stop tracking and return estimated memory delta in MB.

        Returns:
            Memory delta in megabytes, or None if tracking is disabled.
        """
        if not self._enabled or self._snapshot_before is None:
            return None

        snapshot_after = tracemalloc.take_snapshot()
        stats = snapshot_after.compare_to(self._snapshot_before, "lineno")

        total_diff = sum(stat.size_diff for stat in stats)
        delta_mb = total_diff / (1024 * 1024)
        self._snapshot_before = None

        return delta_mb


class MemoryManager:
    """
    Manages explicit memory lifecycle for image processing operations.
    Provides context-managed allocation groups and deterministic GC triggers.
    """

    def __init__(
        self,
        gc_threshold: int = 700,
        gc_interval: int = 5,
        enable_tracking: bool = False,
    ) -> None:
        """
        Args:
            gc_threshold: GC generation 0 threshold.
            gc_interval:  Force gc.collect() every N requests.
            enable_tracking: Enable tracemalloc allocation tracking.
        """
        self._gc_interval = gc_interval
        self._request_count = 0
        self._tracker = AllocationTracker(enabled=enable_tracking)

        # Tune GC thresholds for high-concurrency image workloads
        gc.set_threshold(gc_threshold, 10, 10)

    @contextmanager
    def request_context(self, request_id: str) -> Generator[None, None, None]:
        """
        Context manager for a single request's memory lifecycle.
        Tracks allocations and triggers GC on exit.

        Args:
            request_id: Correlation ID for logging.
        """
        self._request_count += 1
        self._tracker.start()

        try:
            yield
        finally:
            delta_mb = self._tracker.stop()
            if delta_mb is not None and delta_mb > 10.0:
                logger.info(
                    "Request %s allocated %.2f MB",
                    request_id, delta_mb,
                )

            if self._request_count % self._gc_interval == 0:
                collected = gc.collect()
                logger.debug(
                    "Request %s: periodic GC collected %d objects",
                    request_id, collected,
                )

    @staticmethod
    def clear_references(*args: Any) -> None:
        """
        Safely delete multiple object references and trigger
        immediate collection on them.
        """
        for obj in args:
            del obj
        gc.collect()


# Global singleton
memory_manager = MemoryManager()


@contextmanager
def track_allocation(scope_name: str) -> Generator[None, None, None]:
    """
    Convenience context manager wrapping MemoryManager.request_context.

    Args:
        scope_name: Logical scope name for logging.
    """
    manager = MemoryManager(gc_interval=1, enable_tracking=False)
    with manager.request_context(scope_name):
        yield
