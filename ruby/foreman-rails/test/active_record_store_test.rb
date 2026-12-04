# frozen_string_literal: true

require_relative "test_helper"

class ActiveRecordStoreTest < Minitest::Test
  include ForemanTest

  def setup
    reset_foreman
    @store = Foreman::Rails::ActiveRecordStore.new
  end

  def record(id, name)
    { "type" => "tool", "id" => id, "attributes" => { "name" => name, "inputSchema" => { "type" => "object" } },
      "relationships" => { "x" => { "data" => nil } } }
  end

  def test_the_store_keeps_the_records_in_the_table
    @store.put(record("t1", "a"))
    @store.put(record("t2", "b"))
    assert_equal 2, Foreman::Rails::Record.where(resource_type: "tool").count
    assert_equal record("t1", "a"), @store.get("tool", "t1")
    assert_equal %w[t1 t2], @store.list("tool").map { |r| r["id"] }
    assert_nil @store.get("rule", "t1")
  end

  def test_put_changes_a_record_that_exists
    @store.put(record("t1", "a"))
    @store.put(record("t1", "b"))
    assert_equal 1, Foreman::Rails::Record.count
    assert_equal "b", @store.get("tool", "t1")["attributes"]["name"]
  end

  def test_delete
    @store.put(record("t1", "a"))
    assert @store.delete("tool", "t1")
    refute @store.delete("tool", "t1")
    assert_equal [], @store.list("tool")
  end

  def test_the_same_id_can_be_in_two_types
    @store.put(record("x", "a"))
    @store.put(record("x", "b").merge("type" => "rule"))
    assert_equal 2, Foreman::Rails::Record.count
  end
end
