# frozen_string_literal: true

module Foreman
  module Rails
    # The options of the engine.
    #
    # - `authenticate(token)`: the principal of a bearer token, or nil. Required.
    # - `authorize(principal, action, resource)`: true to allow. Or `policy`: a Pundit-style
    #   policy class (see Policy). With neither, each request is allowed.
    # - `rate_limiter`: a Foreman::Harness::RateLimiter. Default: the default limits.
    # - `run_turn(turn, session_id)`: starts an agent turn. Without it, an agent turn fails.
    # - `on_answer(approval, approved)`: gets each answer of an approval.
    # - `on_error(error)`: gets each error that the API does not send to the client.
    # - `store`: a record store. Default: the ActiveRecord store.
    # - `clock` and `ids`: the time and the ids of new resources, for tests.
    # - `tracer`: an OpenTelemetry tracer for the spans of the API (ADR 0065). Default: none.
    # - `install_dovetail`: false to keep the Dovetail hooks of the host. Default: true.
    class Configuration
      attr_accessor :authenticate, :authorize, :policy, :rate_limiter, :run_turn, :on_answer, :on_error,
                    :store, :clock, :ids, :install_dovetail, :tracer

      def initialize = @install_dovetail = true

      def resource_options = { clock: clock, ids: ids }.compact
    end
  end
end
