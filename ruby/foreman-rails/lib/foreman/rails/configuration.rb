# frozen_string_literal: true

module Foreman
  module Rails
    # The options of the engine.
    #
    # - `authenticate(token)`: the principal of a bearer token, or nil. Required.
    # - `authorize(principal, action, resource)`: true to allow. Or `policy`: a Pundit-style
    #   policy class (see Policy). With neither, each request is allowed.
    # - `rate_limiter`: a Foreman::Harness::RateLimiter. Default: the default limits.
    # - `run_turn(turn, session_id)`: starts an agent turn. It replaces the built-in loop.
    # - `provider_for(agent, provider)`: the provider of an agent, for the built-in loop
    #   (ADR 0130). With no `run_turn` and no `provider_for`, an agent turn fails.
    # - `tools`: { name => callable(arguments) } for the tools with `execution: server`.
    # - `webhooks`: a Foreman::Harness::Webhooks for the webhook tools and the hooks. With it,
    #   the hooks of the registry get the session events.
    # - `vault`: a Foreman::Harness::Vault. With no `provider_for`, the engine builds the
    #   provider of an agent from its `provider` resource and the key in the vault.
    # - `prices`: the prices of the models, for the cost totals.
    # - `spawn`: runs a turn in the background. Default: a thread in the Rails executor.
    # - `contents`: the store of the attachment bytes. Default: memory (ADR 0135).
    # - `on_answer(approval, approved)`: gets each answer of an approval.
    # - `on_error(error)`: gets each error that the API does not send to the client.
    # - `store`: a record store. Default: the ActiveRecord store.
    # - `clock` and `ids`: the time and the ids of new resources, for tests.
    # - `tracer`: an OpenTelemetry tracer for the spans of the API (ADR 0065). Default: none.
    # - `install_dovetail`: false to keep the Dovetail hooks of the host. Default: true.
    class Configuration
      attr_accessor :authenticate, :authorize, :policy, :rate_limiter, :run_turn, :on_answer, :on_error,
                    :store, :clock, :ids, :install_dovetail, :tracer, :provider_for, :tools, :webhooks, :prices,
                    :spawn, :contents, :vault

      def initialize = @install_dovetail = true

      def resource_options = { clock: clock, ids: ids }.compact
    end
  end
end
