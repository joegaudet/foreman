"""Rate limits (ADR 0009).

Token buckets for each user and each API key, with a stricter bucket for registry writes. The
same rules as the RateLimiter of @foreman-ts/server. The buckets are in memory, for one process.
"""

import math
import threading
import time

from .principal import principal_api_key, principal_id

DEFAULTS = {
    "per_user": {"capacity": 120, "refill_per_second": 2},
    "per_api_key": {"capacity": 600, "refill_per_second": 10},
    "registry_writes": {"capacity": 20, "refill_per_second": 0.2},
}
# The longest wait that Retry-After gives, in seconds: one day.
MAX_RETRY_AFTER = 86400


class RateLimiter:
    """`clock` gives the time in seconds. `limits_for(principal)` gives other limits for one
    principal, as the limits of a plan."""

    def __init__(self, clock=time.monotonic, limits_for=None, **limits):
        self._clock = clock
        self._limits = {**DEFAULTS, **limits}
        self._limits_for = limits_for or (lambda _principal: {})
        self._buckets = {}
        self._lock = threading.Lock()

    def check(self, principal, scope):
        """Takes a token from each bucket of the request.

        `scope` is "request" or "registry-write". Gives {"ok": True} or
        {"ok": False, "retry_after": seconds}.
        """
        limits = {**self._limits, **self._limits_for(principal)}
        now = self._clock()
        user = principal_id(principal)
        key = principal_api_key(principal)
        buckets = [(f"user:{user}", limits["per_user"])]
        if key is not None:
            buckets.append((f"key:{key}", limits["per_api_key"]))
        if scope == "registry-write":
            buckets.append((f"registry:{user}", limits["registry_writes"]))
        for name, rule in buckets:
            wait = self._take(name, rule, now)
            if wait is not None:
                return {"ok": False, "retry_after": min(MAX_RETRY_AFTER, max(1, wait))}
        return {"ok": True}

    def _take(self, name, rule, now):
        """Takes one token. Gives None, or the whole seconds until the bucket has one token."""
        with self._lock:
            tokens, at = self._buckets.get(name, (rule["capacity"], now))
            tokens = min(rule["capacity"], tokens + max(0, now - at) * rule["refill_per_second"])
            if tokens >= 1:
                self._buckets[name] = (tokens - 1, now)
                return None
            self._buckets[name] = (tokens, now)
            if rule["refill_per_second"] <= 0:
                return MAX_RETRY_AFTER
            return math.ceil((1 - tokens) / rule["refill_per_second"])
