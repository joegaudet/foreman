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

      def get(type, id)
        record = @lock.synchronize { @records[type][id] }
        record && copy(record)
      end

      def put(record) = @lock.synchronize { @records[record["type"]][record["id"]] = copy(record) }

      def delete(type, id) = @lock.synchronize { !@records[type].delete(id).nil? }

      private

      def copy(record) = Marshal.load(Marshal.dump(record))
    end
  end
end
