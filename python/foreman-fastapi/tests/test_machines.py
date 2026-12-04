import unittest

from foreman_fastapi.machines import InvalidTransition, SessionMachine, ToolCallMachine, TurnMachine


class MachinesTest(unittest.TestCase):
    def test_the_session_machine_runs_agents_in_order(self):
        session = SessionMachine("idle")
        session.fire("setMode", "round-robin")
        session.fire("submit", ["a", "b"])
        self.assertEqual(("agentTurn", "round-robin", "a"), (session.state, session.mode, session.holder))
        session.fire("agentDone")
        self.assertEqual(("agentTurn", "b"), (session.state, session.holder))
        session.fire("agentDone")
        self.assertEqual(("idle", None), (session.state, session.holder))

    def test_the_session_machine_stops_and_refuses_a_wrong_event(self):
        session = SessionMachine("agentTurn")
        with self.assertRaises(InvalidTransition):
            session.fire("setMode", "strict")
        session.fire("stop")
        self.assertEqual("idle", session.state)
        with self.assertRaises(InvalidTransition):
            session.fire("stop")

    def test_a_handoff_needs_a_mode_that_allows_it(self):
        session = SessionMachine("agentTurn", mode="strict")
        with self.assertRaises(InvalidTransition):
            session.fire("handOff", "b")
        session = SessionMachine("agentTurn", mode="handoff", queue=["a"])
        session.fire("handOff", "b")
        session.fire("acceptHandoff")
        self.assertEqual(("agentTurn", "b"), (session.state, session.holder))

    def test_the_turn_machine_goes_back_to_streaming_when_the_tools_are_done(self):
        turn = TurnMachine("pending")
        turn.fire("stream")
        turn.fire("requestTool", "c1")
        turn.fire("requestHuman", "approval")
        self.assertEqual(("awaitingHuman", "approval"), (turn.state, turn.human_kind))
        turn.fire("answerHuman")
        self.assertEqual("awaitingTool", turn.state)
        turn.fire("receiveToolResult", "c1")
        self.assertEqual("streaming", turn.state)
        turn.fire("finish")
        self.assertTrue(turn.final)
        with self.assertRaises(InvalidTransition):
            turn.fire("cancel")

    def test_the_tool_call_machine(self):
        call = ToolCallMachine("proposed")
        call.fire("requestApproval")
        call.fire("deny", "No")
        self.assertEqual(("denied", "No"), (call.state, call.reason))
        call = ToolCallMachine("running")
        call.fire("succeed")
        self.assertTrue(call.final)
