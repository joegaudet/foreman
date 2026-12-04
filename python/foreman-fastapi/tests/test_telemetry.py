"""The OpenTelemetry spans of the HTTP API and of the run_turn hook (ADR 0065)."""

import contextlib
import unittest

from foreman_fastapi import Api, Resources, telemetry

PRINCIPALS = {"conformance": {"id": "u1"}}
MEDIA = "application/vnd.api+json"
HEADERS = {"authorization": "Bearer conformance", "content-type": MEDIA}


class FakeSpan:
    def __init__(self, name, kind, attributes):
        self.name = name
        self.kind = getattr(kind, "name", kind)
        self.attributes = dict(attributes or {})
        self.exceptions = []
        self.ended = False

    def set_attribute(self, key, value):
        self.attributes[key] = value

    def set_status(self, status):
        self.status = status

    def record_exception(self, error):
        self.exceptions.append(error)


class FakeTracer:
    """A tracer with the shape of the OpenTelemetry API: start_as_current_span."""

    def __init__(self):
        self.spans = []
        self.open = []

    @contextlib.contextmanager
    def start_as_current_span(self, name, kind=None, attributes=None):
        span = FakeSpan(name, kind, attributes)
        span.parent = self.open[-1].name if self.open else None
        self.spans.append(span)
        self.open.append(span)
        try:
            yield span
        finally:
            self.open.pop()
            span.ended = True

    def named(self, name):
        return next(span for span in self.spans if span.name == name)


def body(type_, attributes, relationships=None):
    import json

    data = {"type": type_, "attributes": attributes}
    if relationships:
        data["relationships"] = relationships
    return json.dumps({"data": data}).encode()


class TelemetryTest(unittest.TestCase):
    def setUp(self):
        self.tracer = FakeTracer()
        self.resources = Resources()
        self.run_turn = lambda turn, session_id: None

    def api(self):
        return Api(
            self.resources,
            PRINCIPALS.get,
            run_turn=lambda turn, session_id: self.run_turn(turn, session_id),
            tracer=self.tracer,
        )

    def test_a_server_span_for_each_request(self):
        api = self.api()
        api.handle("GET", "/sessions/nope", "", {"authorization": "Bearer conformance"}, b"")
        api.handle("GET", "/tools", "", {}, b"")
        show = self.tracer.named("GET /foreman/sessions/{id}")
        self.assertEqual(show.kind, "SERVER")
        self.assertTrue(show.ended)
        self.assertEqual(
            show.attributes,
            {
                "http.request.method": "GET",
                "http.route": "/foreman/sessions/{id}",
                "url.path": "/foreman/sessions/nope",
                "foreman.resource.type": "session",
                "http.response.status_code": 404,
            },
        )
        self.assertEqual(self.tracer.named("GET /foreman/tools").attributes["http.response.status_code"], 401)

    def test_an_error_type_for_an_answer_of_500(self):
        api = Api(self.resources, lambda token: 1 / 0, tracer=self.tracer)
        api.handle("GET", "/tools", "", {"authorization": "Bearer x"}, b"")
        span = self.tracer.named("GET /foreman/tools")
        self.assertEqual(span.attributes["http.response.status_code"], 500)
        self.assertEqual(span.attributes["error.type"], "500")

    def agent_turn(self, api):
        _, agent = self.create(api, "agent", {"name": "Helper", "kind": "loop", "model": "claude-opus-5-5"})
        _, session = self.create(api, "session", {"mode": "strict"})
        status, turn = self.create(
            api,
            "turn",
            {"author": "agent", "authorId": agent["id"]},
            {"session": {"data": {"type": "session", "id": session["id"]}}},
        )
        return status, agent, session, turn

    def create(self, api, type_, attributes, relationships=None):
        import json

        answer = api.handle("POST", f"/{type_}s", "", HEADERS, body(type_, attributes, relationships))
        return answer.status, json.loads(answer.body).get("data")

    def test_an_invoke_agent_span_for_the_run_turn_hook(self):
        def run_turn(turn, session_id):
            self.resources.patch("turn", turn["id"], {"state": "streaming"})

        self.run_turn = run_turn
        api = self.api()
        status, agent, session, turn = self.agent_turn(api)
        self.assertEqual(status, 201)
        span = self.tracer.named("invoke_agent Helper")
        self.assertEqual(span.kind, "INTERNAL")
        self.assertEqual(span.parent, "POST /foreman/turns")
        self.assertEqual(
            span.attributes,
            {
                "gen_ai.operation.name": "invoke_agent",
                "gen_ai.agent.name": "Helper",
                "gen_ai.agent.id": agent["id"],
                "gen_ai.conversation.id": session["id"],
                "gen_ai.request.model": "claude-opus-5-5",
                "foreman.turn.id": turn["id"],
                "foreman.turn.state": "streaming",
            },
        )

    def test_the_span_of_a_run_turn_hook_that_fails(self):
        def run_turn(turn, session_id):
            raise RuntimeError("No runner.")

        self.run_turn = run_turn
        api = self.api()
        status, _, _, _ = self.agent_turn(api)
        self.assertEqual(status, 500)
        span = self.tracer.named("invoke_agent Helper")
        self.assertEqual(span.attributes["error.type"], "RuntimeError")
        self.assertEqual([str(error) for error in span.exceptions], ["No runner."])
        self.assertTrue(span.ended)

    def test_no_tracer_makes_no_span(self):
        api = Api(self.resources, PRINCIPALS.get)
        answer = api.handle("GET", "/tools", "", {"authorization": "Bearer conformance"}, b"")
        self.assertEqual(answer.status, 200)

    def test_the_names_of_the_attributes(self):
        self.assertEqual(telemetry.GEN_AI["operation_name"], "gen_ai.operation.name")
        self.assertEqual(telemetry.GEN_AI["conversation_id"], "gen_ai.conversation.id")


if __name__ == "__main__":
    unittest.main()
