"""The constants of the protocol, the version negotiation and the error documents.

The same rules as @foreman-ts/protocol (version.ts, errors.ts).
"""

import re

PROTOCOL_VERSION = 1
SUPPORTED_VERSIONS = [PROTOCOL_VERSION]
MEDIA_TYPE = "application/vnd.api+json"
VERSION_HEADER = "Foreman-Version"
API_BASE = "/foreman"

ERROR_CODES = {
    "bad-request": 400,
    "unauthenticated": 401,
    "forbidden": 403,
    "not-found": 404,
    "conflict": 409,
    "session-busy": 409,
    "unsupported-media-type": 415,
    "unsupported-version": 400,
    "invalid": 422,
    "rate-limited": 429,
    "budget-exceeded": 429,
}

TITLES = {
    "bad-request": "Bad request",
    "unauthenticated": "Unauthenticated",
    "forbidden": "Forbidden",
    "not-found": "Not found",
    "conflict": "Conflict",
    "session-busy": "Session busy",
    "unsupported-media-type": "Unsupported media type",
    "unsupported-version": "Unsupported version",
    "invalid": "Invalid",
    "rate-limited": "Rate limited",
    "budget-exceeded": "Budget exceeded",
}

_VERSION = re.compile(r"^[1-9]\d{0,5}$")


def negotiate_version(client, server=None):
    """The highest version in both lists, or None when the lists have no version in common."""
    common = [version for version in client if version in (server or SUPPORTED_VERSIONS)]
    return max(common) if common else None


def parse_version_header(header):
    """The versions of a Foreman-Version header.

    With no header, the current version. None when the header is not a list of whole numbers,
    1 or more.
    """
    if header is None:
        return [PROTOCOL_VERSION]
    parts = [part.strip() for part in header.split(",")]
    if not all(_VERSION.match(part) for part in parts):
        return None
    return [int(part) for part in parts]


def error_document(code, detail=None, source=None):
    """A JSON:API error document with one error of `code`."""
    error = {"status": str(ERROR_CODES[code]), "code": code, "title": TITLES[code]}
    if detail is not None:
        error["detail"] = detail
    if source is not None:
        error["source"] = source
    return {"errors": [error]}
