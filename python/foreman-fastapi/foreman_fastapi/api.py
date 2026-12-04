"""The HTTP API of docs/protocol.md, with no web framework.

Each request goes through these steps, in order: the version, the token, the rate limit, the
media type, and the `authorize` hook (ADR 0027). The same rules as the Node server and the
foreman-harness gem. `routes.py` connects it to FastAPI.
"""

import json
import re
from urllib.parse import parse_qsl, unquote

from . import protocol, schema, telemetry
from .events import loads
from .principal import principal_id
from .rate_limit import RateLimiter
from .resources import path as resource_path
from .resources import registry_kind, type_of_plural
from .schema import ResourceError

NO_RUNNER = "This server has no agent runner."
_BEARER = re.compile(r"\ABearer\s+(\S+)\s*\Z", re.IGNORECASE)
_FILTER = re.compile(r"\Afilter\[([\w-]+)\]\Z")


class Response:
    """An answer: the status, the headers and the body (bytes, or None)."""

    def __init__(self, status, body=None, media_type=protocol.MEDIA_TYPE, headers=None):
        self.status = status
        self.headers = dict(headers or {})
        self.body = None
        if body is not None:
            self.headers["content-type"] = media_type
            self.body = json.dumps(body, separators=(",", ":"), ensure_ascii=False).encode("utf-8")


def _problem(code, detail=None, source=None, headers=None):
    return Response(protocol.ERROR_CODES[code], protocol.error_document(code, detail, source), headers=headers)


def _attributes_of(body):
    data = body.get("data") if isinstance(body, dict) else None
    return data["attributes"] if isinstance(data, dict) and isinstance(data.get("attributes"), dict) else {}


def _related_id(body, name):
    """The id of a to-one relationship of a JSON:API body, or None."""
    data = body.get("data") if isinstance(body, dict) else None
    relationships = data.get("relationships") if isinstance(data, dict) else None
    relationship = relationships.get(name) if isinstance(relationships, dict) else None
    identifier = relationship.get("data") if isinstance(relationship, dict) else None
    if isinstance(identifier, dict) and isinstance(identifier.get("id"), str):
        return identifier["id"]
    return None


def _route_of(path):
    """The route of a path below /foreman (/foreman/sessions/{id}) and its resource type."""
    if path == "/version":
        return protocol.API_BASE + path, None
    segments = path.split("/")[1:]
    type_ = type_of_plural(segments[0]) if segments else None
    if type_ is None or len(segments) > 2:
        return protocol.API_BASE + "/*", None
    item = len(segments) == 2 and segments[1] != ""
    return f"{protocol.API_BASE}/{segments[0]}" + ("/{id}" if item else ""), type_


def _present(record):
    return {**record, "links": {"self": resource_path(record["type"], record["id"])}}


class Api:
    """The HTTP API.

    Hooks:

    - `authenticate(token)` gives the principal of a bearer token, or None to refuse it.
    - `authorize(principal, action, resource)` gives True to allow the request. The action is
      list, read, create, update or delete. The resource is {"type"} or {"type", "id"}.
    - `run_turn(turn, session_id)` starts an agent turn. Without it, an agent turn fails.
    - `on_answer(approval, approved)` gets each answer of an approval.
    - `on_error(error)` gets each error that the API does not send to the client.

    `bridge` (a Bridge) gets the machine event of an agent turn that fails. `tracer` is an
    OpenTelemetry tracer (see telemetry.py): each request gets a server span, and each run of
    `run_turn` gets an `invoke_agent` span.
    """

    def __init__(
        self,
        resources,
        authenticate,
        authorize=None,
        rate_limiter=None,
        run_turn=None,
        on_answer=None,
        on_error=None,
        bridge=None,
        tracer=None,
    ):
        self.resources = resources
        self._tracer = tracer
        self._authenticate = authenticate
        self._authorize = authorize or (lambda *_: True)
        self._limiter = rate_limiter or RateLimiter()
        self._run_turn = run_turn
        self._on_answer = on_answer
        self._on_error = on_error
        self._bridge = bridge

    def handle(self, method, path, query, headers, body):
        """Answers one request. `path` is the path below /foreman, as /sessions/1. `headers` is a
        mapping with lower-case names. `body` is bytes."""
        route, type_ = _route_of(path)
        attributes = {"http.request.method": method, "http.route": route, "url.path": protocol.API_BASE + path}
        if type_ is not None:
            attributes["foreman.resource.type"] = type_
        with telemetry.span(self._tracer, f"{method} {route}", "SERVER", attributes) as current:
            response = self._answer_request(method, path, query, headers, body)
            telemetry.end_http(current, response.status)
            return response

    def _answer_request(self, method, path, query, headers, body):
        try:
            if method == "GET" and path == "/version":
                return Response(200, {"versions": protocol.SUPPORTED_VERSIONS}, "application/json")
            return self._handle(method, path, query, headers, body)
        except ResourceError as error:
            return _problem(error.code, error.message, {"pointer": error.pointer} if error.pointer else None)
        except Exception as error:  # The API answers 500 to each error that it does not know.
            if self._on_error:
                self._on_error(error)
            return Response(500, {"errors": [{"status": "500", "title": "Internal error"}]})

    def _handle(self, method, path, query, headers, body):
        versions = protocol.parse_version_header(headers.get("foreman-version"))
        header = {"header": protocol.VERSION_HEADER}
        if versions is None:
            return _problem("bad-request", f"{protocol.VERSION_HEADER} must be a list of versions.", header)
        version = protocol.negotiate_version(versions)
        if version is None:
            supported = ", ".join(str(v) for v in protocol.SUPPORTED_VERSIONS)
            return _problem("unsupported-version", f"This server supports the versions {supported}.", header)

        match = _BEARER.match(headers.get("authorization") or "")
        token = match.group(1) if match else None
        principal = self._authenticate(token) if token is not None else None
        if principal is None:
            detail = "The request has no bearer token." if token is None else "The server refuses the token."
            return _problem("unauthenticated", detail, headers={"www-authenticate": "Bearer"})

        segments = path.split("/")[1:]
        type_ = type_of_plural(segments[0]) if segments else None
        write = method not in ("GET", "HEAD")
        scope = "registry-write" if write and type_ and registry_kind(type_) else "request"
        decision = self._limiter.check(principal, scope)
        if not decision["ok"]:
            return _problem("rate-limited", "Too many requests.", headers={"retry-after": str(decision["retry_after"])})

        if method in ("POST", "PATCH") and (headers.get("content-type") or "").strip() != protocol.MEDIA_TYPE:
            return _problem(
                "unsupported-media-type", f"The body must be {protocol.MEDIA_TYPE}.", {"header": "Content-Type"}
            )

        response = self._route(method, path, query, segments, type_, principal, body)
        response.headers["foreman-version"] = str(version)
        return response

    def _route(self, method, path, query, segments, type_, principal, body):
        if type_ is not None and len(segments) == 1:
            if method == "GET":
                return self._list(type_, query, principal)
            if method == "POST":
                return self._create(type_, body, principal)
        if type_ is not None and len(segments) == 2 and segments[1]:
            id = unquote(segments[1])
            if method == "GET":
                return self._show(type_, id, principal)
            if method == "PATCH":
                return self._update(type_, id, body, principal)
            if method == "DELETE":
                return self._destroy(type_, id, principal)
        return _problem("not-found", f"No route for {method} {protocol.API_BASE}{path}.")

    def _allowed(self, principal, action, type_, id=None):
        resource = {"type": type_} if id is None else {"type": type_, "id": id}
        return bool(self._authorize(principal, action, resource))

    @staticmethod
    def _forbidden():
        return _problem("forbidden", "The authorize hook refuses the request.")

    @staticmethod
    def _read(body):
        try:
            return loads((body or b"").decode("utf-8"))
        except ValueError:
            return None

    def _list(self, type_, query, principal):
        if not self._allowed(principal, "list", type_):
            return self._forbidden()
        filter = {}
        for key, value in parse_qsl(query or "", keep_blank_values=True):
            match = _FILTER.match(key)
            if match:
                filter[match.group(1)] = value
        return Response(200, {"data": [_present(r) for r in self.resources.list(type_, filter)]})

    def _create(self, type_, body, principal):
        if not self._allowed(principal, "create", type_):
            return self._forbidden()
        document = self._read(body)
        if document is None:
            return _problem("bad-request", "The body is not JSON.")
        record = self._create_record(type_, document, principal)
        return Response(201, {"data": _present(record)}, headers={"location": resource_path(type_, record["id"])})

    def _show(self, type_, id, principal):
        if not self._allowed(principal, "read", type_, id):
            return self._forbidden()
        return Response(200, {"data": _present(self.resources.find(type_, id))})

    def _update(self, type_, id, body, principal):
        if not self._allowed(principal, "update", type_, id):
            return self._forbidden()
        document = self._read(body)
        if document is None:
            return _problem("bad-request", "The body is not JSON.")
        return Response(200, {"data": _present(self._update_record(type_, id, document))})

    def _destroy(self, type_, id, principal):
        if not self._allowed(principal, "delete", type_, id):
            return self._forbidden()
        deleted = self._delete_session(id) if type_ == "session" else self.resources.delete(type_, id)
        if not deleted:
            return _problem("not-found", f"No {type_} has the id {id}.")
        return Response(204)

    # The rules of each type (ADR 0027).

    def _create_record(self, type_, body, principal):
        if type_ == "turn":
            return self._create_turn(body, principal)
        if type_ == "message":
            return self._create_message(body, principal)
        if type_ in ("tool-call", "approval"):
            raise ResourceError("invalid", f"Only the server makes a {type_}.", "/data/type")
        return self.resources.create(type_, body)

    def _update_record(self, type_, id, body):
        if type_ == "turn":
            raise ResourceError("invalid", "A turn does not change.", "/data/attributes")
        if type_ == "message":
            raise ResourceError("invalid", "A message does not change. Edit makes a new turn.", "/data/attributes")
        if type_ == "tool-call":
            raise ResourceError("invalid", "Only the server makes a tool-call.", "/data/type")
        if type_ == "approval":
            return self._answer(id, body)
        return self.resources.update(type_, id, body)

    def _create_turn(self, body, principal):
        session_id = _related_id(body, "session")
        if session_id is None:
            raise ResourceError("invalid", "A turn needs a session.", "/data/relationships/session")
        attributes = _attributes_of(body)
        author_id = attributes.get("authorId")
        if attributes.get("author") == "user" and author_id != principal_id(principal):
            raise ResourceError(
                "invalid", "The authorId of a user turn is the id of the user.", "/data/attributes/authorId"
            )
        if attributes.get("author") == "agent" and isinstance(author_id, str):
            if self.resources.get("agent", author_id) is None:
                raise ResourceError("invalid", f"No agent has the id {author_id}.", "/data/attributes/authorId")
        turn = self.resources.create("turn", body)
        if turn["attributes"]["author"] == "user":
            return self.resources.patch("turn", turn["id"], {"state": "done"})
        if self._run_turn:
            return self._start_turn(turn, session_id)
        if self._bridge:
            event = {"type": "machine", "machine": "turn", "id": turn["id"], "event": "fail", "args": [NO_RUNNER]}
            self._bridge.emit(session_id, event)
        return self.resources.patch("turn", turn["id"], {"state": "error"})

    def _start_turn(self, turn, session_id):
        """Calls the run_turn hook in an `invoke_agent` span. The span ends when the hook returns,
        so a hook that runs the turn in the background ends the span early."""
        agent_id = turn["attributes"]["authorId"]
        agent = self.resources.get("agent", agent_id)
        name = agent["attributes"]["name"] if agent else agent_id
        names = telemetry.GEN_AI
        attributes = {
            names["operation_name"]: telemetry.INVOKE_AGENT,
            names["agent_name"]: name,
            names["agent_id"]: agent_id,
            names["conversation_id"]: session_id,
        }
        model = agent["attributes"].get("model") if agent else None
        if model is not None:
            attributes[names["request_model"]] = model
        attributes[names["turn_id"]] = turn["id"]
        with telemetry.span(self._tracer, f"{telemetry.INVOKE_AGENT} {name}", "INTERNAL", attributes) as current:
            self._run_turn(turn, session_id)
            found = self.resources.find("turn", turn["id"])
            current.set_attribute(names["turn_state"], found["attributes"]["state"])
            return found

    def _create_message(self, body, principal):
        turn_id = _related_id(body, "turn")
        if turn_id is None:
            raise ResourceError("invalid", "A message needs a turn.", "/data/relationships/turn")
        turn = self.resources.get("turn", turn_id)
        own = (
            turn is not None
            and turn["attributes"]["author"] == "user"
            and turn["attributes"]["authorId"] == principal_id(principal)
        )
        if not own:
            raise ResourceError(
                "invalid", "A client adds a message only to its own user turn.", "/data/relationships/turn"
            )
        if _attributes_of(body).get("role") != "user":
            raise ResourceError("invalid", "A client adds only user messages.", "/data/attributes/role")
        return self.resources.create("message", body)

    def _answer(self, id, body):
        approval = self.resources.find("approval", id)
        data = schema.check_write("approval", body)
        if "id" in data and data["id"] != id:
            raise ResourceError("conflict", f"The id must be {id}.", "/data/id")
        if approval["attributes"]["state"] != "pending":
            raise ResourceError("invalid", "The approval has an answer.", "/data/attributes/answer")
        answer = (data.get("attributes") or {}).get("answer")
        answered = self.resources.patch("approval", id, {"answer": answer, "state": "answered"})
        if self._on_answer:
            self._on_answer(answered, answer is True or answer in ("approve", "approved"))
        return answered

    def _delete_session(self, id):
        """Deletes a session with its turns, messages, tool calls and approvals."""
        if self.resources.get("session", id) is None:
            return False
        for turn in self.resources.list("turn", {"session": id}):
            for type_ in ("message", "tool-call", "approval"):
                for record in self.resources.list(type_, {"turn": turn["id"]}):
                    self.resources.delete(type_, record["id"])
            self.resources.delete("turn", turn["id"])
        return self.resources.delete("session", id)
