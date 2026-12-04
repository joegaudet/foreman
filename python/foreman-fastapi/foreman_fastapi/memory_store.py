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

    def delete(self, type_, id):
        with self._lock:
            return self._records.get(type_, {}).pop(id, None) is not None
