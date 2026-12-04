"""A record store in memory, for tests, development and one process.

A store has `list(type_)`, `get(type_, id)`, `put(record)` and `delete(type_, id)`. A record is
a dict with "type", "id", "attributes" and "relationships". The store keeps and gives copies.
"""

import copy
import threading


class MemoryStore:
    def __init__(self):
        self._records = {}
        self._lock = threading.Lock()

    def list(self, type_):
        with self._lock:
            return [copy.deepcopy(record) for record in self._records.get(type_, {}).values()]

    def get(self, type_, id):
        with self._lock:
            record = self._records.get(type_, {}).get(id)
            return None if record is None else copy.deepcopy(record)

    def put(self, record):
        with self._lock:
            self._records.setdefault(record["type"], {})[record["id"]] = copy.deepcopy(record)

    def query(self, type_, filter=None, after=None, limit=None):
        """The records of `type_` with the relationships of `filter` ({name: id}), in order,
        after the record `after`, at most `limit`. Gives (records, the id for the next page or
        None)."""
        records = [r for r in self.list(type_) if all(id in _ids(r, name) for name, id in (filter or {}).items())]
        return _page(records, after, limit)

    def delete(self, type_, id):
        with self._lock:
            return self._records.get(type_, {}).pop(id, None) is not None


def _ids(record, name):
    data = (record["relationships"].get(name) or {}).get("data")
    items = data if isinstance(data, list) else [data]
    return [item["id"] for item in items if isinstance(item, dict) and isinstance(item.get("id"), str)]


def _page(records, after, limit):
    """A page of records in order. The same rules as the SQL store."""
    if after is not None:
        at = next((index for index, record in enumerate(records) if record["id"] == after), None)
        records = [] if at is None else records[at + 1 :]
    if limit is None or len(records) <= limit:
        return records, None
    return records[:limit], records[limit - 1]["id"]
