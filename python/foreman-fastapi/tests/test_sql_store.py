import unittest

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, func, select
from sqlalchemy.pool import StaticPool

from foreman_fastapi import Foreman
from foreman_fastapi.sql_store import SqlStore, records


def _engine():
    # One connection, so each thread of the app sees the same database in memory.
    return create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)


def _record(id, name, type_="tool"):
    return {
        "type": type_,
        "id": id,
        "attributes": {"name": name, "inputSchema": {"type": "object"}},
        "relationships": {"x": {"data": None}},
    }


class SqlStoreTest(unittest.TestCase):
    def setUp(self):
        self.engine = _engine()
        self.addCleanup(self.engine.dispose)
        self.store = SqlStore(self.engine)
        self.store.create_tables()

    def count(self):
        with self.engine.connect() as connection:
            return connection.execute(select(func.count()).select_from(records)).scalar_one()

    def test_the_store_keeps_the_records_in_the_table(self):
        self.store.put(_record("t1", "a"))
        self.store.put(_record("t2", "b"))
        self.assertEqual(2, self.count())
        self.assertEqual(_record("t1", "a"), self.store.get("tool", "t1"))
        self.assertEqual(["t1", "t2"], [r["id"] for r in self.store.list("tool")])
        self.assertIsNone(self.store.get("rule", "t1"))

    def test_put_changes_a_record_that_exists(self):
        self.store.put(_record("t1", "a"))
        self.store.put(_record("t1", "b"))
        self.assertEqual(1, self.count())
        self.assertEqual("b", self.store.get("tool", "t1")["attributes"]["name"])

    def test_delete(self):
        self.store.put(_record("t1", "a"))
        self.assertTrue(self.store.delete("tool", "t1"))
        self.assertFalse(self.store.delete("tool", "t1"))
        self.assertEqual([], self.store.list("tool"))

    def test_the_same_id_can_be_in_two_types(self):
        self.store.put(_record("x", "a"))
        self.store.put(_record("x", "b", "rule"))
        self.assertEqual(2, self.count())

    def test_the_api_on_the_store(self):
        foreman = Foreman(authenticate=lambda token: {"id": "u1"}, store=self.store)
        client = TestClient(foreman.app())
        headers = {"authorization": "Bearer x", "content-type": "application/vnd.api+json"}
        body = '{"data":{"type":"session","attributes":{"mode":"strict","title":"Plan"}}}'
        created = client.post("/foreman/sessions", content=body, headers=headers).json()["data"]
        self.assertEqual("Plan", self.store.get("session", created["id"])["attributes"]["title"])
        self.assertEqual("idle", client.get(f"/foreman/sessions/{created['id']}", headers=headers).json()["data"]["attributes"]["state"])


if __name__ == "__main__":
    unittest.main()
