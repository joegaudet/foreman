# frozen_string_literal: true

require_relative "test_helper"

# The event fixtures of the conformance suite: parse_event accepts each valid event as it is,
# and refuses each invalid input at its path (docs/protocol.md, section 2).
class EventsTest < Minitest::Test
  E = Foreman::Harness::Events

  fixture("events")["valid"].each do |row|
    define_method("test_accepts #{row['name']}") do
      result = E.parse_event(row["event"])
      assert result[:ok], result[:error].inspect
      assert_equal row["event"], result[:event]
    end
  end

  fixture("events")["invalid"].each do |row|
    define_method("test_refuses #{row['name']}") do
      result = E.parse_event(row["input"])
      refute result[:ok], row["name"]
      assert_equal row["path"], result[:error][:path]
    end
  end

  def event(fields = {})
    { "v" => 1, "session" => "s1", "seq" => 0, "at" => "2026-12-03T10:00:00.000Z" }.merge(fields)
  end

  def test_accepts_json_text
    text = JSON.generate(event("type" => "error", "code" => "x", "message" => "y"))
    assert_equal "error", E.parse_event(text)[:event]["type"]
  end

  def test_keeps_only_the_fields_of_the_protocol
    result = E.parse_event(event("type" => "error", "code" => "x", "message" => "y", "extra" => 1))
    refute result[:event].key?("extra")
  end

  def test_checks_the_side_that_sent_the_event
    delta = event("type" => "token.delta", "turn" => "t", "message" => "m", "text" => "x")
    result = { "type" => "tool.result", "toolCall" => "c1", "ok" => true, "result" => nil }
    assert_equal "type", E.parse_event(delta, from: :client)[:error][:path]
    assert_equal "type", E.parse_event(event(result), from: :server)[:error][:path]
    assert E.parse_event(event(result), from: :client)[:ok]
  end

  def test_a_tool_result_with_ok_needs_a_result
    result = E.parse_event(event("type" => "tool.result", "toolCall" => "c1", "ok" => true))
    assert_equal "result", result[:error][:path]
  end

  def test_refuses_an_event_that_is_too_large
    big = event("type" => "token.delta", "turn" => "t", "message" => "m", "text" => "x" * 2000)
    result = E.parse_event(JSON.generate(big), limits: { max_event_bytes: 1000 })
    assert_equal "too-large", result[:error][:code]
    assert_equal "too-large", E.parse_event(big, limits: { max_event_bytes: 1000 })[:error][:code]
  end

  def test_refuses_json_that_is_nested_too_deep
    deep = (1..40).reduce("x") { |value, _| [value] }
    result = E.parse_event(event("type" => "tool.result", "toolCall" => "c1", "ok" => true, "result" => deep))
    assert_equal "invalid-event", result[:error][:code]
    assert_match(/\Aresult(\[0\])+\z/, result[:error][:path])
  end

  def test_refuses_a_name_that_is_too_long
    result = E.parse_event(event("type" => "error", "code" => "c" * 257, "message" => "y"))
    assert_equal "code", result[:error][:path]
  end

  def test_refuses_a_value_that_is_not_json_data
    result = E.parse_event(event("type" => "tool.result", "toolCall" => "c1", "ok" => true, "result" => Float::NAN))
    assert_equal "result", result[:error][:path]
  end

  def test_refuses_a_wrong_count_of_arguments
    result = E.parse_event(event("type" => "machine", "machine" => "tool-call", "id" => "c",
                                 "event" => "deny", "args" => %w[a b]))
    assert_equal "args", result[:error][:path]
    assert_match(/deny takes 0 to 1 arguments, not 2/, result[:error][:message])
  end
end
