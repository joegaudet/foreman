"""Milestone M8: each conformance case against the FastAPI app, in process.

The requests go to the FastAPI app through the TestClient, with the SQLAlchemy store on SQLite
in memory. The setup has the three tokens of the server under test
(packages/conformance/README.md). The Python reader and runner of the suite must be on the
path (PYTHONPATH=packages/conformance/python).
"""

import unittest

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.pool import StaticPool

import foreman_conformance
from foreman_conformance.runner import client_call, run_case, run_suite
from foreman_fastapi import Foreman, RateLimiter
from foreman_fastapi.sql_store import SqlStore

CASES = foreman_conformance.cases()
PRINCIPALS = {"conformance": {"id": "conformance"}, "conformance-limited": {"id": "conformance-limited"}}
# The limited user has an empty bucket that gets one token each minute.
LIMITED = {"per_user": {"capacity": 0, "refill_per_second": 1 / 60}}


def server_under_test(test):
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    test.addCleanup(engine.dispose)
    store = SqlStore(engine)
    store.create_tables()
    foreman = Foreman(
        authenticate=PRINCIPALS.get,
        store=store,
        rate_limiter=RateLimiter(limits_for=lambda p: LIMITED if p["id"] == "conformance-limited" else {}),
    )
    return client_call(TestClient(foreman.app()))


class FastApiConformanceTest(unittest.TestCase):
    def test_the_suite_has_each_case(self):
        self.assertGreaterEqual(len(CASES), 13)

    def test_the_cases_pass_one_after_the_other_on_one_server(self):
        report = run_suite(CASES, server_under_test(self))
        self.assertEqual([], [result for result in report["results"] if not result["ok"]])


def _case_test(case):
    def test(self):
        self.assertEqual({"id": case["id"], "ok": True}, run_case(case, server_under_test(self)))

    return test


for _case in CASES:
    setattr(FastApiConformanceTest, f"test_{_case['id'].replace('-', '_')}", _case_test(_case))


if __name__ == "__main__":
    unittest.main()
