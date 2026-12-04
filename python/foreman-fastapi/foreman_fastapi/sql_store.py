"""The record store of the resource service on SQLAlchemy.

One row of `foreman_records` for each resource, with its attributes and its relationships as
JSON (ADR 0051). The same interface as MemoryStore, and the same table as the Rails engine.
"""

import json

from sqlalchemy import Column, DateTime, Integer, MetaData, String, Table, Text, UniqueConstraint, delete, func, select

metadata = MetaData()

records = Table(
    "foreman_records",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("resource_type", String(64), nullable=False),
    Column("resource_id", String(256), nullable=False),
    Column("payload", Text, nullable=False),
    Column("created_at", DateTime, nullable=False, server_default=func.now()),
    Column("updated_at", DateTime, nullable=False, server_default=func.now(), onupdate=func.now()),
    UniqueConstraint("resource_type", "resource_id", name="index_foreman_records_on_resource_type_and_resource_id"),
)


def _record(row):
    payload = json.loads(row.payload)
    return {
        "type": row.resource_type,
        "id": row.resource_id,
        "attributes": payload["attributes"],
        "relationships": payload["relationships"],
    }


class SqlStore:
    """`engine` is a SQLAlchemy engine. Call `create_tables()` once, or use a migration that
    makes the same table."""

    def __init__(self, engine):
        self.engine = engine

    def create_tables(self):
        metadata.create_all(self.engine)

    def list(self, type_):
        query = select(records).where(records.c.resource_type == type_).order_by(records.c.id)
        with self.engine.connect() as connection:
            return [_record(row) for row in connection.execute(query)]

    def get(self, type_, id):
        query = select(records).where(records.c.resource_type == type_, records.c.resource_id == id)
        with self.engine.connect() as connection:
            row = connection.execute(query).first()
        return None if row is None else _record(row)

    def put(self, record):
        payload = json.dumps({"attributes": record["attributes"], "relationships": record["relationships"]})
        key = (records.c.resource_type == record["type"], records.c.resource_id == record["id"])
        with self.engine.begin() as connection:
            changed = connection.execute(records.update().where(*key).values(payload=payload)).rowcount
            if changed == 0:
                connection.execute(
                    records.insert().values(resource_type=record["type"], resource_id=record["id"], payload=payload)
                )

    def delete(self, type_, id):
        query = delete(records).where(records.c.resource_type == type_, records.c.resource_id == id)
        with self.engine.begin() as connection:
            return connection.execute(query).rowcount > 0
