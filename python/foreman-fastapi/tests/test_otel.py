"""The spans with the real OpenTelemetry API and SDK, and an exporter in memory (ADR 0065)."""

import unittest

from fastapi.testclient import TestClient
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import SimpleSpanProcessor
from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter
from opentelemetry.trace import SpanKind, StatusCode

from foreman_fastapi import Foreman

MEDIA = "application/vnd.api+json"
ZERO = {"inputTokens": 0, "outputTokens": 0, "cacheReadTokens": 0, "cacheWriteTokens": 0}


class Model:
    def __init__(self):
        self.calls = 0

    def chat(self, request, cancel, on_text):
        self.calls += 1
        parts = [{"type": "tool-use", "id": "t1", "name": "add", "arguments": {}}] if self.calls == 1 else [{"type": "text", "text": "ok"}]
        return {"parts": parts, "stopReason": "end", "usage": {**ZERO, "inputTokens": 7, "outputTokens": 3}}


class OtelTest(unittest.TestCase):
    def setUp(self):
        self.exporter = InMemorySpanExporter()
        provider = TracerProvider()
        provider.add_span_processor(SimpleSpanProcessor(self.exporter))
        self.foreman = Foreman(
            authenticate={"t": {"id": "u1"}}.get,
            tracer=provider.get_tracer("foreman-fastapi"),
            provider_for=lambda agent, record: Model(),
            tools={"add": lambda _: 2},
        )
        self.addCleanup(self.foreman.runtime.shutdown)
        self.client = TestClient(self.foreman.app())

    def post(self, plural, data):
        headers = {"authorization": "Bearer t", "content-type": MEDIA, "accept": MEDIA}
        response = self.client.post(f"/foreman/{plural}", json={"data": data}, headers=headers)
        self.assertEqual(201, response.status_code, response.text)
        return response.json()["data"]

    def spans(self, name):
        return [span for span in self.exporter.get_finished_spans() if span.name == name]

    def test_the_server_span_of_a_request(self):
        self.client.get("/foreman/sessions/nope", headers={"authorization": "Bearer t"})
        [span] = self.spans("GET /foreman/sessions/{id}")
        self.assertEqual(SpanKind.SERVER, span.kind)
        self.assertEqual(404, span.attributes["http.response.status_code"])
        self.assertEqual("session", span.attributes["foreman.resource.type"])

    def test_the_spans_of_an_agent_turn(self):
        session = self.post("sessions", {"type": "session", "attributes": {"mode": "strict"}})
        tool = self.post("tools", {"type": "tool", "attributes": {"name": "add", "approval": "auto"}})
        tools = {"tools": {"data": [{"type": "tool", "id": tool["id"]}]}}
        agent = self.post("agents", {"type": "agent", "attributes": {"name": "bot", "kind": "loop", "model": "m"}, "relationships": tools})
        session_ref = {"session": {"data": {"type": "session", "id": session["id"]}}}
        turn = self.post("turns", {"type": "turn", "attributes": {"author": "agent", "authorId": agent["id"]}, "relationships": session_ref})
        self.foreman.runtime.wait(5)
        [invoke] = self.spans("invoke_agent bot")
        self.assertEqual("done", invoke.attributes["foreman.turn.state"])
        self.assertEqual((turn["id"], session["id"]), (invoke.attributes["foreman.turn.id"], invoke.attributes["gen_ai.conversation.id"]))
        chats = self.spans("chat m")
        self.assertEqual(2, len(chats))
        self.assertTrue(all(c.kind == SpanKind.CLIENT and c.parent.span_id == invoke.context.span_id for c in chats))
        self.assertEqual((7, 3), (chats[0].attributes["gen_ai.usage.input_tokens"], chats[0].attributes["gen_ai.usage.output_tokens"]))
        [tool_span] = self.spans("execute_tool add")
        self.assertEqual(("add", "server"), (tool_span.attributes["gen_ai.tool.name"], tool_span.attributes["foreman.tool.execution"]))
        self.assertEqual(invoke.context.span_id, tool_span.parent.span_id)

    def test_a_failed_span_has_the_error_status(self):
        from foreman_fastapi import telemetry

        tracer = TracerProvider()
        tracer.add_span_processor(SimpleSpanProcessor(self.exporter))
        with self.assertRaises(ValueError):
            with telemetry.span(tracer.get_tracer("t"), "x", "INTERNAL", {}):
                raise ValueError("boom")
        [span] = self.spans("x")
        self.assertEqual((StatusCode.ERROR, "ValueError"), (span.status.status_code, span.attributes["error.type"]))


TRACE_ID = 0x0AF7651916CD43DD8448EB211C80319C
BROWSER_SPAN_ID = 0xB7AD6B7169203331
TRACEPARENT = "00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01"


class TraceContextTest(unittest.TestCase):
    """The trace context of a request and of its turn (ADR 0198). The runtime runs each turn in
    a new thread."""

    def setUp(self):
        self.exporter = InMemorySpanExporter()
        provider = TracerProvider()
        provider.add_span_processor(SimpleSpanProcessor(self.exporter))
        self.tracer = provider.get_tracer("foreman-fastapi")
        self.client, self.foreman = self.app(self.tracer)

    def app(self, tracer):
        foreman = Foreman(authenticate={"t": {"id": "u1"}}.get, tracer=tracer, provider_for=lambda agent, record: Model(), tools={"add": lambda _: 2})
        self.addCleanup(foreman.runtime.shutdown)
        return TestClient(foreman.app()), foreman

    def post(self, client, plural, data, headers=None):
        headers = {"authorization": "Bearer t", "content-type": MEDIA, "accept": MEDIA, **(headers or {})}
        response = client.post(f"/foreman/{plural}", json={"data": data}, headers=headers)
        self.assertEqual(201, response.status_code, response.text)
        return response.json()["data"]

    def turn(self, client, names):
        session = self.post(client, "sessions", {"type": "session", "attributes": {"mode": "strict"}})
        agents = [self.post(client, "agents", {"type": "agent", "attributes": {"name": name, "kind": "loop", "model": "m"}}) for name in names]
        relationships = {
            "session": {"data": {"type": "session", "id": session["id"]}},
            "agents": {"data": [{"type": "agent", "id": agent["id"]} for agent in agents]},
        }
        data = {"type": "turn", "attributes": {"author": "agent", "authorId": agents[0]["id"]}, "relationships": relationships}
        return self.post(client, "turns", data, {"traceparent": TRACEPARENT})

    def span(self, name):
        [found] = [span for span in self.exporter.get_finished_spans() if span.name == name]
        return found

    def test_the_server_span_is_a_child_of_the_span_in_the_traceparent_header(self):
        self.client.get("/foreman/tools", headers={"authorization": "Bearer t", "traceparent": TRACEPARENT})
        span = self.span("GET /foreman/tools")
        self.assertEqual((TRACE_ID, BROWSER_SPAN_ID), (span.context.trace_id, span.parent.span_id))
        self.assertTrue(span.parent.is_remote)

    def test_a_request_with_no_header_or_a_bad_header_starts_a_new_trace(self):
        self.client.get("/foreman/tools", headers={"authorization": "Bearer t"})
        self.client.get("/foreman/tools", headers={"authorization": "Bearer t", "traceparent": "not-a-trace"})
        spans = self.exporter.get_finished_spans()
        self.assertEqual([None, None], [span.parent for span in spans])

    def test_the_span_of_the_host_stays_the_parent_of_the_server_span(self):
        from foreman_fastapi import telemetry

        with self.tracer.start_as_current_span("host request") as host:
            parent = telemetry.request_context({"traceparent": TRACEPARENT})
            with telemetry.span(self.tracer, "GET /foreman/tools", "SERVER", {}, parent=parent):
                pass
        self.assertEqual(host.get_span_context().span_id, self.span("GET /foreman/tools").parent.span_id)

    def test_a_turn_in_a_new_thread_is_a_child_of_the_span_of_its_request(self):
        self.turn(self.client, ["bot"])
        self.foreman.runtime.wait(5)
        request = self.span("POST /foreman/turns")
        invoke = self.span("invoke_agent bot")
        self.assertEqual(BROWSER_SPAN_ID, request.parent.span_id)
        self.assertEqual((TRACE_ID, request.context.span_id), (invoke.context.trace_id, invoke.parent.span_id))
        chats = [span for span in self.exporter.get_finished_spans() if span.name == "chat m"]
        self.assertEqual({invoke.context.span_id}, {chat.parent.span_id for chat in chats})
        self.assertEqual((), tuple(invoke.links))

    def test_the_turn_of_the_next_agent_is_a_new_trace_with_a_link_to_the_request(self):
        self.turn(self.client, ["first", "second"])
        self.foreman.runtime.wait(5)
        request = self.span("POST /foreman/turns")
        self.assertEqual(request.context.span_id, self.span("invoke_agent first").parent.span_id)
        second = self.span("invoke_agent second")
        self.assertIsNone(second.parent)
        self.assertNotEqual(TRACE_ID, second.context.trace_id)
        self.assertEqual([(TRACE_ID, request.context.span_id)], [(link.context.trace_id, link.context.span_id) for link in second.links])

    def test_a_turn_with_no_tracer_runs_with_a_traceparent_header(self):
        client, foreman = self.app(None)
        turn = self.turn(client, ["bot"])
        foreman.runtime.wait(5)
        response = client.get(f"/foreman/turns/{turn['id']}", headers={"authorization": "Bearer t", "accept": MEDIA})
        self.assertEqual("done", response.json()["data"]["attributes"]["state"])
        self.assertEqual((), tuple(self.exporter.get_finished_spans()))
