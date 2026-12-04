"""Foreman for FastAPI: the HTTP API and the Dovetail routes in one APIRouter.

    foreman = Foreman(
        authenticate=lambda token: users.get(token),        # the principal, or None
        authorize=lambda principal, action, resource: True,  # the policy hook
        store=SqlStore(engine),
    )
    app = FastAPI()
    app.include_router(foreman.router)
"""

from fastapi import APIRouter, FastAPI, Request
from fastapi import Response as HttpResponse
from starlette.concurrency import run_in_threadpool

from .api import Api
from .bridge import Bridge
from .dovetail import DovetailServer, dovetail_routes
from .rate_limit import RateLimiter
from .resources import Resources

# The path of the Dovetail routes in the app.
DOVETAIL_PATH = "/foreman/dovetail"

METHODS = ["GET", "POST", "PATCH", "DELETE", "PUT", "HEAD", "OPTIONS"]


class Foreman:
    """The server of Foreman for a FastAPI app.

    `authenticate`, `authorize`, `run_turn`, `on_answer` and `on_error` are the hooks of Api.
    `tracer` is an OpenTelemetry tracer for the spans of the API (ADR 0065).
    `store` is a record store (default: memory), or give `resources`. `clock` and `ids` are the
    time and the ids of new resources, for tests. `dovetail` gives more options to the
    DovetailServer, as `limits`.

    The Dovetail server uses the same `authenticate` hook. The bridge sends the changed session
    resources and the session events to the room of each session.
    """

    def __init__(
        self,
        authenticate,
        authorize=None,
        store=None,
        resources=None,
        rate_limiter=None,
        run_turn=None,
        on_answer=None,
        on_error=None,
        clock=None,
        ids=None,
        dovetail=None,
        tracer=None,
    ):
        self.authenticate = authenticate
        self.authorize = authorize or (lambda *_: True)
        self.resources = resources or Resources(store=store, clock=clock, ids=ids)
        self.bridge = Bridge(self.resources, authorize=self.authorize, clock=clock)
        self.dovetail = DovetailServer(
            authenticate=authenticate, on_error=on_error, **self.bridge.dovetail_hooks(), **(dovetail or {})
        )
        self.bridge.server = self.dovetail
        self.bridge.track(self.resources)
        self.api = Api(
            self.resources,
            authenticate,
            authorize=self.authorize,
            rate_limiter=rate_limiter or RateLimiter(),
            run_turn=run_turn,
            on_answer=on_answer,
            on_error=on_error,
            bridge=self.bridge,
            tracer=tracer,
        )
        self.router = self._routes()

    def app(self):
        """A FastAPI app with only the routes of Foreman."""
        app = FastAPI()
        app.include_router(self.router)
        return app

    def _routes(self):
        router = APIRouter()
        router.include_router(dovetail_routes(self.dovetail, DOVETAIL_PATH))

        @router.api_route("/foreman/{rest:path}", methods=METHODS, include_in_schema=False)
        async def foreman_api(request: Request):
            raw = request.scope.get("raw_path")
            path = raw.decode("latin-1") if raw else request.url.path
            body = await request.body()
            headers = {name.lower(): value for name, value in request.headers.items()}
            answer = await run_in_threadpool(
                self.api.handle,
                request.method,
                path[len("/foreman") :],
                request.url.query,
                headers,
                body,
            )
            return HttpResponse(content=answer.body or b"", status_code=answer.status, headers=answer.headers)

        return router
