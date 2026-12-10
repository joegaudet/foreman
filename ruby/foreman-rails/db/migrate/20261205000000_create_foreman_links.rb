# frozen_string_literal: true

# The relationships of the Foreman resources, one row for each related id, so that a list can
# filter in SQL (ADR 0132).
class CreateForemanLinks < ActiveRecord::Migration[7.1]
  def change
    create_table :foreman_links do |t|
      t.string :resource_type, null: false
      t.string :resource_id, null: false
      t.string :name, null: false
      t.string :target_id, null: false
    end
    add_index :foreman_links, %i[resource_type name target_id]
    add_index :foreman_links, %i[resource_type resource_id]
  end
end
