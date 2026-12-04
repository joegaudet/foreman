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
        Record.transaction do
          row = Record.find_or_initialize_by(resource_type: record["type"], resource_id: record["id"])
          row.payload = JSON.generate({ "attributes" => record["attributes"], "relationships" => record["relationships"] })
          row.save!
          links(record["type"], record["id"]).delete_all
          rows = link_rows(record)
          Link.insert_all(rows) unless rows.empty?
        end
      end

      def delete(type, id)
        Record.transaction do
          links(type, id).delete_all
          Record.where(resource_type: type, resource_id: id).delete_all.positive?
        end
      end

      # The records of `type` with the relationships of `filter` ({ name => id }), in the order of
      # their rows, with the filter and the page in SQL. Gives [records, the cursor of the next
      # page or nil] (ADR 0132). The cursor is the id of the last record of the page.
      def query(type, filter: {}, after: nil, limit: nil)
        scope = Record.where(resource_type: type).order(:id)
        filter.each do |name, id|
          scope = scope.where(resource_id: Link.where(resource_type: type, name: name, target_id: id).select(:resource_id))
        end
        if after
          key = Record.where(resource_type: type, resource_id: after).pick(:id)
          scope = scope.where(Record.arel_table[:id].gt(key)) if key
        end
        rows = limit ? scope.limit(limit + 1).to_a : scope.to_a
        records = rows.first(limit || rows.length).map { |row| record_of(row) }
        [records, limit && rows.length > limit ? records.last["id"] : nil]
      end

      private

      def links(type, id) = Link.where(resource_type: type, resource_id: id)

      def link_rows(record)
        (record["relationships"] || {}).flat_map do |name, value|
          data = value.is_a?(Hash) ? value["data"] : nil
          (data.is_a?(Array) ? data : [data]).filter_map do |item|
            next unless item.is_a?(Hash) && item["id"].is_a?(String)

            { resource_type: record["type"], resource_id: record["id"], name: name, target_id: item["id"] }
          end
        end
      end

      def record_of(row)
        payload = JSON.parse(row.payload)
        { "type" => row.resource_type, "id" => row.resource_id, "attributes" => payload["attributes"],
          "relationships" => payload["relationships"] }
      end
    end
  end
end
