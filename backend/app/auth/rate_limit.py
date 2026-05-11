"""In-memory rate limiter.

Single-process, best-effort. Good enough for development and small deploys;
swap to a Redis-backed counter in production. ``RateLimited`` exposes a
``Depends`` factory so routes can advertise their limits declaratively.
"""
import time
from collections import deque
from typing import Deque

from fastapi import HTTPException, Request, status


class _Bucket:
    __slots__ = ("hits",)

    def __init__(self) -> None:
        self.hits: Deque[float] = deque()


_buckets: dict[str, _Bucket] = {}


def _client_key(request: Request, scope: str) -> str:
    fwd = request.headers.get("x-forwarded-for")
    ip = (fwd.split(",")[0].strip() if fwd else None) or (
        request.client.host if request.client else "unknown"
    )
    return f"{scope}:{ip}"


def _check(key: str, limit: int, window_seconds: int) -> None:
    bucket = _buckets.setdefault(key, _Bucket())
    now = time.monotonic()
    cutoff = now - window_seconds
    while bucket.hits and bucket.hits[0] < cutoff:
        bucket.hits.popleft()
    if len(bucket.hits) >= limit:
        retry_in = max(1, int(window_seconds - (now - bucket.hits[0])))
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Too many requests; retry in {retry_in}s",
            headers={"Retry-After": str(retry_in)},
        )
    bucket.hits.append(now)


def rate_limit(*, scope: str, limit: int, window_seconds: int):
    """FastAPI dependency factory. Use as ``Depends(rate_limit(...))``."""

    async def _dep(request: Request) -> None:
        _check(_client_key(request, scope), limit, window_seconds)

    return _dep
