"""Lightweight HTTP rate limiter using Redis with bounded in-memory fallback."""

import time
from collections import defaultdict, deque

import redis.asyncio as aioredis

from app.core.logging import get_logger

logger = get_logger("rate_limit")

_WINDOW_SECONDS = 60
_MAX_MEMORY_KEYS = 10_000


class SlidingWindowRateLimiter:
    """Per-key fixed/sliding 60-second rate limiter backed by Redis or local memory."""

    def __init__(self, redis_url: str) -> None:
        self._redis_url = redis_url
        self._redis: aioredis.Redis | None = None
        self._memory_buckets: dict[str, deque[float]] = defaultdict(deque)

    def _get_redis(self) -> aioredis.Redis | None:
        if not self._redis_url or self._redis_url in (":memory:", "mock", "disabled"):
            return None
        if self._redis is None:
            self._redis = aioredis.from_url(
                self._redis_url,
                socket_timeout=0.3,
                socket_connect_timeout=0.3,
            )
        return self._redis

    async def close(self) -> None:
        """Close Redis client if initialized."""
        if self._redis is not None:
            await self._redis.close()
            self._redis = None

    async def is_allowed(self, key: str, limit: int, window_seconds: int = _WINDOW_SECONDS) -> tuple[bool, int]:
        """Return (allowed, retry_after_seconds) for the given rate limit bucket."""
        client = self._get_redis()
        if client is not None:
            try:
                bucket = int(time.time() // window_seconds)
                redis_key = f"accessguard:rl:{key}:{bucket}"
                count = await client.incr(redis_key)
                if count == 1:
                    await client.expire(redis_key, window_seconds + 5)
                if count > limit:
                    ttl = await client.ttl(redis_key)
                    return False, max(1, int(ttl) if ttl and ttl > 0 else window_seconds)
                return True, 0
            except Exception as exc:
                logger.debug("Redis rate limiter fallback to memory", error=str(exc))

        now = time.monotonic()
        cutoff = now - window_seconds
        if len(self._memory_buckets) > _MAX_MEMORY_KEYS:
            self._memory_buckets.clear()

        dq = self._memory_buckets[key]
        while dq and dq[0] < cutoff:
            dq.popleft()
        if len(dq) >= limit:
            retry_after = max(1, int(window_seconds - (now - dq[0])))
            return False, retry_after
        dq.append(now)
        return True, 0
