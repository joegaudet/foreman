# frozen_string_literal: true

module Foreman
  module Harness
    # A record store in memory, for tests, development and one process. A store has `list(type)`,
    # `get(type, id)`, `put(record)` and `delete(type, id)`. A record is a Hash with "type",
    # "id", "attributes" and "relationships". The store keeps and gives copies.
    class MemoryStore
      def initialize
        @records = Hash.new { |hash, type| hash[type] = {} }
        @lock = Mutex.new
      end

      def list(type) = @lock.synchronize { @records[type].values.map { |record| copy(record) } }

      # The records of `type` that have the relationships of `filter` ({ name => id }), in the
      # order of their first put. A page starts after the id `after` and has `limit` records at
      # most. Gives [records, the cursor of the next page or nil] (ADR 0132).
      def query(type, filter: {}, after: nil, limit: nil) = MemoryStore.select(list(type), filter, after, limit)

      # The query of a list of records in code, for a store with no `query`.
      def self.select(records, filter, after, limit)
        records = records.select { |record| related?(record, filter) }
        records = records.drop((records.index { |record| record["id"] == after } || -1) + 1) if after
        page(records, limit)
      end

      # True when the record has each relationship of the filter.
      def self.related?(record, filter)
        filter.all? do |name, id|
          value = (record["relationships"] || {})[name]
          data = value.is_a?(Hash) ? value["data"] : nil
          (data.is_a?(Array) ? data : [data]).any? { |item| item.is_a?(Hash) && item["id"] == id }
        end
      end

      # The first `limit` records, and the cursor of the next page when more records exist.
      def self.page(records, limit)
        return [records, nil] if limit.nil? || records.length <= limit

        [records.first(limit), records[limit - 1]["id"]]
      end

      def get(type, id)
        record = @lock.synchronize { @records[type][id] }
        record && copy(record)
      end

      def put(record) = @lock.synchronize { @records[record["type"]][record["id"]] = copy(record) }

      def delete(type, id) = @lock.synchronize { !@records[type].delete(id).nil? }

      private

      def copy(record) = Marshal.load(Marshal.dump(record))
    end

    # The bytes of the attachments, in memory (ADR 0135). A content store has `get(id)`,
    # `put(id, bytes)` and `delete(id)`. A host can give one on its file storage.
    class MemoryContents
      def initialize
        @bytes = {}
        @lock = Mutex.new
      end

      def get(id) = @lock.synchronize { @bytes[id] }
      def put(id, bytes) = @lock.synchronize { @bytes[id] = bytes.b.freeze }
      def delete(id) = @lock.synchronize { !@bytes.delete(id).nil? }
    end
  end
end
