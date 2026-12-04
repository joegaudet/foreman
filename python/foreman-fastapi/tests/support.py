"""Paths and helpers of the tests."""

import json
from pathlib import Path

REPO = Path(__file__).resolve().parents[3]
FIXTURES = REPO / "packages" / "conformance" / "fixtures"
PROTOCOL_JSON = REPO / "packages" / "protocol" / "json"


def fixture(name):
    """A fixture of the conformance suite: "events" or "matcher"."""
    return json.loads((FIXTURES / f"{name}.json").read_text())
