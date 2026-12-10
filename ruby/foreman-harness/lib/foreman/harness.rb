# frozen_string_literal: true

require_relative "harness/version"
require_relative "harness/protocol"
require_relative "harness/principal"
require_relative "harness/events"
require_relative "harness/schema"
require_relative "harness/machines"
require_relative "harness/providers"
require_relative "harness/resources"
require_relative "harness/memory_store"
require_relative "harness/rate_limiter"
require_relative "harness/telemetry"
require_relative "harness/vault"
require_relative "harness/webhooks"
require_relative "harness/runtime"
require_relative "harness/api"
require_relative "harness/bridge"

module Foreman
  # The Ruby core of Foreman: the protocol (docs/protocol.md), the JSON:API resources and their
  # checks, a Rack app for the HTTP API, and the bridge to Dovetail. The Rails engine
  # (foreman-rails) uses it with ActiveRecord and ActionCable.
  module Harness
  end
end
