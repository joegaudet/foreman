# frozen_string_literal: true

require "json"

module Foreman
  module Rails
    # The record store of the resource service on ActiveRecord: one row of `foreman_records`
    # for each resource. The same interface as Foreman::Harness::MemoryStore.
    class ActiveRecordStore
      def list(type) = Record.where(resource_type: type).order(:id).map { |row| record_of(row) }

      def get(type, id)
        row = Record.find_by(resource_type: type, resource_id: id)
        row && record_of(row)
      end

      def put(record)
        row = Record.find_or_initialize_by(resource_type: record["type"], resource_id: record["id"])
        row.payload = JSON.generate({ "attributes" => record["attributes"], "relationships" => record["relationships"] })
        row.save!
      end

      def delete(type, id) = Record.where(resource_type: type, resource_id: id).delete_all.positive?

      private

      def record_of(row)
        payload = JSON.parse(row.payload)
        { "type" => row.resource_type, "id" => row.resource_id, "attributes" => payload["attributes"],
          "relationships" => payload["relationships"] }
      end
    end
  end
end
