# frozen_string_literal: true

# The table of the Foreman resources: one row for each resource, with its attributes and its
# relationships as JSON (ADR 0051).
class CreateForemanRecords < ActiveRecord::Migration[7.1]
  def change
    create_table :foreman_records do |t|
      t.string :resource_type, null: false
      t.string :resource_id, null: false
      t.text :payload, null: false
      t.timestamps
    end
    add_index :foreman_records, %i[resource_type resource_id], unique: true
  end
end
