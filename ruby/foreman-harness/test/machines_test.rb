# frozen_string_literal: true

require_relative "test_helper"

class MachinesTest < Minitest::Test
  M = Foreman::Harness::Machines

  def test_a_turn_streams_waits_for_tools_and_finishes
    turn = M::Turn.new
    assert_equal "streaming", turn.fire("stream")
    assert_equal "awaitingTool", turn.fire("requestTool", "c1")
    assert_equal "awaitingHuman", turn.fire("requestHuman", "approval")
    assert_equal "approval", turn.human_kind
    assert_equal "awaitingTool", turn.fire("answerHuman")
    # The last tool result sends the turn back to streaming (the `always` transition).
    assert_equal "streaming", turn.fire("receiveToolResult", "c1")
    assert_equal "done", turn.fire("finish")
  end

  def test_a_final_state_refuses_each_event
    turn = M::Turn.new("cancelled")
    assert turn.final?
    assert_raises(M::InvalidTransition) { turn.fire("finish") }
  end

  def test_a_turn_with_two_tools_waits_for_both
    turn = M::Turn.new("streaming")
    turn.fire("requestTool", "c1")
    turn.fire("requestTool", "c2")
    assert_equal "awaitingTool", turn.fire("receiveToolResult", "c1")
    assert_equal "streaming", turn.fire("receiveToolResult", "c2")
  end

  def test_the_session_runs_its_agents_in_order
    session = M::Session.new
    assert_equal "agentTurn", session.fire("submit", %w[a b])
    assert_equal "a", session.holder
    assert_equal "agentTurn", session.fire("agentDone")
    assert_equal "b", session.holder
    assert_equal "idle", session.fire("agentDone")
    assert_raises(M::InvalidTransition) { session.fire("agentDone") }
  end

  def test_the_session_mode_changes_only_when_idle
    session = M::Session.new
    session.fire("setMode", "round-robin")
    assert_equal "round-robin", session.mode
    session.fire("submit", ["a"])
    assert_raises(M::InvalidTransition) { session.fire("setMode", "strict") }
    assert_equal "idle", session.fire("stop")
  end

  def test_a_handoff_needs_a_mode_that_allows_it
    session = M::Session.new("agentTurn", mode: "strict")
    assert_raises(M::InvalidTransition) { session.fire("handOff", "b") }
    session = M::Session.new("agentTurn", mode: "handoff", queue: ["a"])
    assert_equal "handoff", session.fire("handOff", "b")
    assert_equal "agentTurn", session.fire("acceptHandoff")
    assert_equal "b", session.holder
  end

  def test_a_tool_call_follows_its_approval
    call = M::ToolCall.new
    assert_equal "awaitingApproval", call.fire("requestApproval")
    assert_equal "denied", call.fire("deny", "No")
    assert_equal "No", call.reason
    assert_equal "succeeded", M::ToolCall.new.tap { |c| c.fire("run") }.fire("succeed")
    assert_equal "cancelled", M::ToolCall.new("running").fire("cancel")
  end
end
