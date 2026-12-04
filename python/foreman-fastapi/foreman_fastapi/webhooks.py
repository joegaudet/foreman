"""Webhook calls (ADR 0009, ADR 0029), with the rules of packages/server/src/webhook.ts.

The server sends a signed POST of JSON to the URL of a webhook tool or a hook. The header
`Foreman-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<body>">` signs it. An allow
list of hosts protects against SSRF: the server calls only a host on the list, only `https:`
unless `allow_http`, never a URL with a user name or a password, and never follows a redirect.
An answer must be 2xx JSON of 1 MiB or less.
"""

import hashlib
import hmac
import json
import re
import time
import urllib.error
import urllib.request
from urllib.parse import urlsplit

SIGNATURE_HEADER = "foreman-signature"
MAX_RESPONSE_BYTES = 1024 * 1024
_SIGNATURE = re.compile(r"\At=(\d+),v1=([0-9a-f]{64})\Z")


class WebhookError(Exception):
    pass


def _digest(secret, timestamp, body):
    return hmac.new(secret.encode("utf-8"), f"{timestamp}.{body}".encode("utf-8"), hashlib.sha256).hexdigest()


def sign(secret, now, body):
    """The signature header of `body` (text) at the time `now` (seconds)."""
    timestamp = int(now)
    return f"t={timestamp},v1={_digest(secret, timestamp, body)}"


def verify(secret, header, body, now=None, tolerance=300):
    """True when `header` signs `body` with `secret`, no more than `tolerance` seconds from
    `now`. A receiver of a webhook uses it."""
    match = _SIGNATURE.match(header or "")
    if match is None:
        return False
    timestamp = int(match.group(1))
    if abs(int(time.time() if now is None else now) - timestamp) > tolerance:
        return False
    return hmac.compare_digest(_digest(secret, timestamp, body), match.group(2))


def is_allowed_host(host, allow):
    """True when `host` is on the allow list: a host name, or `*.` and a domain."""
    name = host.lower()
    return any(name.endswith(rule.lower()[1:]) if rule.startswith("*.") else name == rule.lower() for rule in allow)


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def urllib_transport(url, headers, body, timeout):
    """Sends the POST with no redirect. Gives (status, at most 1 MiB + 1 byte of the body)."""
    request = urllib.request.Request(url, data=body, headers=headers, method="POST")
    try:
        response = urllib.request.build_opener(_NoRedirect).open(request, timeout=timeout)
    except urllib.error.HTTPError as error:
        return error.code, b""
    with response:
        return response.status, response.read(MAX_RESPONSE_BYTES + 1)


class Webhooks:
    """The webhook client of the server, for webhook tools and hooks.

    `allow` is the allow list of hosts. `secret` is the HMAC secret (resolve it from the vault,
    as `vault.resolve("vault:webhook-secret")`). `transport(url, headers, body, timeout)` gives
    (status, body bytes); the default uses urllib.
    """

    def __init__(self, allow, secret, allow_http=False, transport=None, timeout=10, clock=time.time):
        self.allow = list(allow)
        self._secret = secret
        self._allow_http = allow_http
        self._transport = transport or urllib_transport
        self._timeout = timeout
        self._clock = clock

    def _check(self, url):
        try:
            parts = urlsplit(url)
            host = parts.hostname
        except ValueError as error:
            raise WebhookError(f"The webhook URL is not valid: {url}") from error
        if parts.scheme != "https" and not (self._allow_http and parts.scheme == "http"):
            raise WebhookError("A webhook URL must use https.")
        if parts.username is not None or parts.password is not None:
            raise WebhookError("A webhook URL must not hold a user name or a password.")
        if not host or not is_allowed_host(host, self.allow):
            raise WebhookError(f"The host {host} is not on the webhook allow list.")

    def call(self, url, payload):
        """Sends a signed POST of `payload` as JSON, and gives the JSON answer."""
        self._check(url)
        if not self._secret:
            raise WebhookError("The server has no secret for webhook signatures.")
        body = json.dumps(payload, separators=(",", ":"), ensure_ascii=False)
        headers = {
            "content-type": "application/json",
            "accept": "application/json",
            SIGNATURE_HEADER: sign(self._secret, self._clock(), body),
        }
        try:
            status, answer = self._transport(url, headers, body.encode("utf-8"), self._timeout)
        except OSError as error:
            raise WebhookError(f"The webhook call failed: {error}") from error
        if not 200 <= status <= 299:
            raise WebhookError(f"The webhook answered with the status {status}.")
        if len(answer) > MAX_RESPONSE_BYTES:
            raise WebhookError(f"The webhook answer is too large: more than {MAX_RESPONSE_BYTES} bytes.")
        try:
            return json.loads(answer)
        except ValueError as error:
            raise WebhookError("The webhook answer is not JSON.") from error
