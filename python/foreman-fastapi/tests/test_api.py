"""The HTTP API through the FastAPI app (docs/protocol.md, ADR 0027)."""

import json
import unittest

from fastapi.testclient import TestClient

from foreman_fastapi import Foreman, RateLimiter, Resources

MEDIA = "application/vnd.api+json"
PRINCIPALS = {"conformance": {"id": "u1"}, "other": {"id": "u2"}}


def _ref(type_, id):
    return {"data": {"type": type_, "id": id}}


class ApiTest(unittest.TestCase):
    def setUp(self):
        self.authorized = []
        self.errors = []
        self.refuse = None
        self.resources = Resources()

        def authorize(principal, action, resource):
            self.authorized.append((principal["id"], action, resource))
            return self.refuse != (action, resource["type"])

        self.use(
            authorize=authorize,
            rate_limiter=RateLimiter(per_user={"capacity": 1000, "refill_per_second": 1}),
            on_error=self.errors.append,
        )

    def use(self, **options):
        options.setdefault("authenticate", PRINCIPALS.get)
        self.foreman = Foreman(resources=self.resources, **options)
        self.client = TestClient(self.foreman.app())

    def request(self, method, path, body=None, token="conformance", headers=None):
        sent = {"accept": MEDIA}
        if token:
            sent["authorization"] = f"Bearer {token}"
        if body is not None:
            sent["content-type"] = MEDIA
        sent.update(headers or {})
        content = None if body is None else (body if isinstance(body, str) else json.dumps(body))
        response = self.client.request(method, path, content=content, headers=sent)
        data = response.json() if response.content else None
        return response.status_code, response.headers, data

    def create(self, type_, attributes, relationships=None, token="conformance"):
        data = {"type": type_, "attributes": attributes}
        if relationships:
            data["relationships"] = relationships
        plural = {"tool-call": "tool-calls", "mcp-server": "mcp-servers"}.get(type_, type_ + "s")
        return self.request("POST", f"/foreman/{plural}", body={"data": data}, token=token)

    def error_of(self, data):
        return {key: data["errors"][0][key] for key in ("status", "code")}

    def pointer(self, data):
        return data["errors"][0]["source"]["pointer"]

    def test_version_needs_no_token(self):
        status, headers, data = self.request("GET", "/foreman/version", token=None)
        self.assertEqual(200, status)
        self.assertTrue(headers["content-type"].startswith("application/json"))
        self.assertEqual({"versions": [1]}, data)

    def test_the_version_header(self):
        status, headers, data = self.request("GET", "/foreman/sessions", headers={"foreman-version": "2, 1"})
        self.assertEqual((200, "1", []), (status, headers["foreman-version"], data["data"]))
        status, _, data = self.request("GET", "/foreman/sessions", headers={"foreman-version": "99"})
        self.assertEqual((400, {"status": "400", "code": "unsupported-version"}), (status, self.error_of(data)))
        status, _, data = self.request("GET", "/foreman/sessions", headers={"foreman-version": "x"})
        self.assertEqual((400, {"status": "400", "code": "bad-request"}), (status, self.error_of(data)))
        self.assertEqual({"header": "Foreman-Version"}, data["errors"][0]["source"])

    def test_a_request_needs_a_token_that_the_server_accepts(self):
        status, headers, data = self.request("GET", "/foreman/tools", token=None)
        self.assertEqual((401, {"status": "401", "code": "unauthenticated"}), (status, self.error_of(data)))
        self.assertEqual("Bearer", headers["www-authenticate"])
        self.assertTrue(headers["content-type"].startswith(MEDIA))
        self.assertEqual(401, self.request("GET", "/foreman/tools", token="bad")[0])

    def test_the_rate_limit(self):
        self.use(rate_limiter=RateLimiter(per_user={"capacity": 0, "refill_per_second": 0.5}))
        status, headers, data = self.request("GET", "/foreman/sessions")
        self.assertEqual((429, "2", "rate-limited"), (status, headers["retry-after"], data["errors"][0]["code"]))

    def test_a_body_must_be_json_api(self):
        status, _, data = self.request(
            "POST", "/foreman/sessions", body={"data": {}}, headers={"content-type": "application/json"}
        )
        self.assertEqual((415, {"status": "415", "code": "unsupported-media-type"}), (status, self.error_of(data)))
        status, _, data = self.request("POST", "/foreman/sessions", body="{not json")
        self.assertEqual((400, {"status": "400", "code": "bad-request"}), (status, self.error_of(data)))

    def test_a_path_with_no_route_gets_404(self):
        status, _, data = self.request("GET", "/foreman/robots")
        self.assertEqual((404, {"status": "404", "code": "not-found"}), (status, self.error_of(data)))
        self.assertEqual(404, self.request("PUT", "/foreman/sessions/x")[0])
        self.assertEqual(404, self.request("GET", "/foreman/sessions/a/b")[0])

    def test_the_resource_operations(self):
        status, headers, data = self.create("tool", {"name": "echo", "approval": "auto"})
        self.assertEqual(201, status)
        id = data["data"]["id"]
        self.assertEqual(f"/foreman/tools/{id}", headers["location"])
        self.assertEqual({"self": f"/foreman/tools/{id}"}, data["data"]["links"])
        self.assertEqual("echo", self.request("GET", f"/foreman/tools/{id}")[2]["data"]["attributes"]["name"])
        self.assertEqual([id], [r["id"] for r in self.request("GET", "/foreman/tools")[2]["data"]])
        body = {"data": {"type": "tool", "id": id, "attributes": {"approval": "ask"}}}
        status, _, data = self.request("PATCH", f"/foreman/tools/{id}", body=body)
        self.assertEqual((200, "ask"), (status, data["data"]["attributes"]["approval"]))
        status, _, data = self.request("DELETE", f"/foreman/tools/{id}")
        self.assertEqual((204, None), (status, data))
        status, _, data = self.request("DELETE", f"/foreman/tools/{id}")
        self.assertEqual((404, "not-found"), (status, data["errors"][0]["code"]))

    def test_the_errors_of_the_resource_service(self):
        status, _, data = self.create("session", {"mode": "chaos"})
        self.assertEqual((422, "/data/attributes/mode"), (status, self.pointer(data)))
        status, _, data = self.create("session", {"mode": "strict", "state": "closed"})
        self.assertEqual((422, "/data/attributes/state"), (status, self.pointer(data)))
        status, _, data = self.request("GET", "/foreman/sessions/conformance-missing")
        self.assertEqual((404, "not-found"), (status, data["errors"][0]["code"]))

    def test_the_authorize_hook(self):
        self.create("tool", {"name": "echo"})
        self.refuse = ("list", "tool")
        status, _, data = self.request("GET", "/foreman/tools")
        self.assertEqual((403, {"status": "403", "code": "forbidden"}), (status, self.error_of(data)))
        self.assertEqual(("u1", "list", {"type": "tool"}), self.authorized[-1])
        self.request("GET", "/foreman/sessions/s9")
        self.assertEqual(("u1", "read", {"type": "session", "id": "s9"}), self.authorized[-1])

    def test_a_list_takes_a_filter_of_relationships(self):
        s1 = self.create("session", {"mode": "strict"})[2]["data"]["id"]
        s2 = self.create("session", {"mode": "strict"})[2]["data"]["id"]
        user = {"author": "user", "authorId": "u1"}
        t1 = self.create("turn", user, {"session": _ref("session", s1)})[2]["data"]["id"]
        self.create("turn", user, {"session": _ref("session", s2)})
        data = self.request("GET", f"/foreman/turns?filter%5Bsession%5D={s1}")[2]
        self.assertEqual([t1], [r["id"] for r in data["data"]])

    def test_a_user_turn_is_done_at_once_and_belongs_to_the_user(self):
        session = self.create("session", {"mode": "strict"})[2]["data"]["id"]
        status, _, data = self.create("turn", {"author": "user", "authorId": "u1"})
        self.assertEqual((422, "/data/relationships/session"), (status, self.pointer(data)))
        status, _, data = self.create("turn", {"author": "user", "authorId": "u2"}, {"session": _ref("session", session)})
        self.assertEqual((422, "/data/attributes/authorId"), (status, self.pointer(data)))
        status, _, data = self.create("turn", {"author": "user", "authorId": "u1"}, {"session": _ref("session", session)})
        self.assertEqual((201, "done"), (status, data["data"]["attributes"]["state"]))
        status, _, data = self.request("PATCH", f"/foreman/turns/{data['data']['id']}", body={"data": {"type": "turn"}})
        self.assertEqual((422, "/data/attributes"), (status, self.pointer(data)))

    def test_an_agent_turn_needs_an_agent_and_fails_with_no_runner(self):
        session = self.create("session", {"mode": "strict"})[2]["data"]["id"]
        relationships = {"session": _ref("session", session)}
        status, _, data = self.create("turn", {"author": "agent", "authorId": "nope"}, relationships)
        self.assertEqual((422, "/data/attributes/authorId"), (status, self.pointer(data)))
        agent = self.create("agent", {"name": "helper", "kind": "loop"})[2]["data"]["id"]
        status, _, data = self.create("turn", {"author": "agent", "authorId": agent}, relationships)
        self.assertEqual((201, "error"), (status, data["data"]["attributes"]["state"]))

    def test_an_agent_turn_goes_to_the_run_turn_hook(self):
        runs = []
        self.use(run_turn=lambda turn, session_id: runs.append((turn["id"], session_id)))
        session = self.create("session", {"mode": "strict"})[2]["data"]["id"]
        agent = self.create("agent", {"name": "helper", "kind": "loop"})[2]["data"]["id"]
        data = self.create("turn", {"author": "agent", "authorId": agent}, {"session": _ref("session", session)})[2]
        self.assertEqual("pending", data["data"]["attributes"]["state"])
        self.assertEqual([(data["data"]["id"], session)], runs)

    def test_a_client_adds_only_user_messages_to_its_own_user_turn(self):
        session = self.create("session", {"mode": "strict"})[2]["data"]["id"]
        turn = self.create("turn", {"author": "user", "authorId": "u1"}, {"session": _ref("session", session)})[2]
        on_turn = {"turn": _ref("turn", turn["data"]["id"])}
        parts = [{"type": "text", "text": "Hello"}]
        status, _, data = self.create("message", {"role": "user", "parts": parts})
        self.assertEqual((422, "/data/relationships/turn"), (status, self.pointer(data)))
        self.assertEqual(422, self.create("message", {"role": "user", "parts": parts}, on_turn, token="other")[0])
        status, _, data = self.create("message", {"role": "assistant", "parts": parts}, on_turn)
        self.assertEqual((422, "/data/attributes/role"), (status, self.pointer(data)))
        status, _, data = self.create("message", {"role": "user", "parts": parts}, on_turn)
        self.assertEqual(201, status)
        body = {"data": {"type": "message"}}
        self.assertEqual(422, self.request("PATCH", f"/foreman/messages/{data['data']['id']}", body=body)[0])

    def test_only_the_server_makes_tool_calls_and_approvals(self):
        status, _, data = self.create("tool-call", {"name": "echo"})
        self.assertEqual((422, "/data/type"), (status, self.pointer(data)))
        self.assertEqual(422, self.create("approval", {})[0])

    def server_approval(self):
        session = self.create("session", {"mode": "strict"})[2]["data"]["id"]
        turn = self.resources.insert(
            "turn",
            {"attributes": {"author": "agent", "authorId": "a1"}, "relationships": {"session": _ref("session", session)}},
        )
        return self.resources.insert(
            "approval",
            {"attributes": {"kind": "approval", "prompt": "Run it?"}, "relationships": {"turn": _ref("turn", turn["id"])}},
        )

    def test_an_approval_takes_one_answer(self):
        answers = []
        self.use(on_answer=lambda approval, approved: answers.append((approval["id"], approved)))
        approval = self.server_approval()
        path = f"/foreman/approvals/{approval['id']}"
        body = {"data": {"type": "approval", "attributes": {"answer": "approve"}}}
        status, _, data = self.request("PATCH", path, body=body)
        attributes = data["data"]["attributes"]
        self.assertEqual((200, "answered", "approve"), (status, attributes["state"], attributes["answer"]))
        self.assertEqual([(approval["id"], True)], answers)
        body = {"data": {"type": "approval", "attributes": {"answer": "deny"}}}
        status, _, data = self.request("PATCH", path, body=body)
        self.assertEqual((422, "/data/attributes/answer"), (status, self.pointer(data)))

    def test_deleting_a_session_deletes_its_turns_and_their_resources(self):
        approval = self.server_approval()
        turn = approval["relationships"]["turn"]["data"]["id"]
        session = self.resources.get("turn", turn)["relationships"]["session"]["data"]["id"]
        on_turn = {"turn": _ref("turn", turn)}
        message = self.resources.insert("message", {"attributes": {"role": "assistant"}, "relationships": on_turn})
        call = self.resources.insert("tool-call", {"attributes": {"name": "echo"}, "relationships": on_turn})
        self.assertEqual(204, self.request("DELETE", f"/foreman/sessions/{session}")[0])
        for type_, id in [
            ("turn", turn),
            ("message", message["id"]),
            ("tool-call", call["id"]),
            ("approval", approval["id"]),
            ("session", session),
        ]:
            self.assertIsNone(self.resources.get(type_, id), type_)

    def test_an_unknown_error_is_500_and_goes_to_on_error(self):
        def authorize(*_):
            raise RuntimeError("boom")

        self.use(authorize=authorize, on_error=self.errors.append)
        status, _, data = self.request("GET", "/foreman/tools")
        self.assertEqual((500, "500"), (status, data["errors"][0]["status"]))
        self.assertEqual(["boom"], [str(error) for error in self.errors])


if __name__ == "__main__":
    unittest.main()
