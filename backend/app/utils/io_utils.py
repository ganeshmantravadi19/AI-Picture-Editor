"""
IO utilities for zero-disk streaming and buffer management.
"""

from __future__ import annotations

import io
from typing import AsyncGenerator, AsyncIterator


class BytesReader:
    """
    Wraps a bytes object as a seekable, readable buffer.
    Avoids unnecessary copies when passing between IO layers.
    """

    __slots__ = ("_buffer", "_view")

    def __init__(self, data: bytes) -> None:
        self._buffer = io.BytesIO(data)
        self._view = memoryview(data)

    def read(self, size: int = -1) -> bytes:
        return self._buffer.read(size)

    def seek(self, offset: int, whence: int = 0) -> int:
        return self._buffer.seek(offset, whence)

    def tell(self) -> int:
        return self._buffer.tell()

    @property
    def memory(self) -> memoryview:
        """Zero-copy view of the underlying buffer."""
        return self._view

    def close(self) -> None:
        self._buffer.close()
        self._view.release()

    def __enter__(self) -> "BytesReader":
        return self

    def __exit__(self, *args: object) -> None:
        self.close()


async def async_read_stream(
    stream: AsyncIterator[bytes],
    chunk_size: int = 65536,
) -> bytes:
    """
    Asynchronously read all chunks from a streaming body into a single
    bytes object. The chunks are concatenated in an io.BytesIO to avoid
    repeated string/byte concatenation overhead.

    Args:
        stream:     Async iterator yielding bytes chunks.
        chunk_size: Hint for expected chunk size (not strictly enforced).

    Returns:
        Complete bytes buffer.
    """
    buffer = io.BytesIO()
    async for chunk in stream:
        buffer.write(chunk)
    return buffer.getvalue()


async def async_iterate_bytes(
    data: bytes,
    chunk_size: int = 65536,
) -> AsyncGenerator[bytes, None]:
    """
    Yield bytes from a buffer in fixed-size chunks for streaming responses.

    Args:
        data:       Complete bytes buffer.
        chunk_size: Size of each chunk to yield.

    Yields:
        Fixed-size byte chunks.
    """
    offset = 0
    while offset < len(data):
        yield data[offset:offset + chunk_size]
        offset += chunk_size
