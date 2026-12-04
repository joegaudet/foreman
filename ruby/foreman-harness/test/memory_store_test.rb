# frozen_string_literal: true

require_relative "test_helper"

class MemoryStoreTest < Minitest::Test
  def test_the_store_keeps_copies
    store = Foreman::Harness::MemoryStore.new
    record = { "type" => "tool", "id" => "t1", "attributes" => { "name" => "a" }, "relationships" => {} }
    store.put(record)
    record["attributes"]["name"] = "changed"
    assert_equal "a", store.get("tool", "t1")["attributes"]["name"]
    store.get("tool", "t1")["attributes"]["name"] = "changed"
    assert_equal ["a"], store.list("tool").map { |r| r["attributes"]["name"] }
    assert_nil store.get("rule", "t1")
    assert store.delete("tool", "t1")
    refute store.delete("tool", "t1")
    assert_equal [], store.list("tool")
  end
end
