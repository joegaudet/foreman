# frozen_string_literal: true

# Milestone M8: each conformance case against the Rails engine, in process. The requests go to
# the Rails app (Rack::MockRequest), with the engine at /foreman on SQLite in memory. The setup
# has the three tokens of the server under test (packages/conformance/README.md).
require_relative "../test/test_helper"
require "foreman_conformance"
require "foreman_conformance/runner"
require_relative "scripts"

class RailsConformanceTest < Minitest::Test
  include ForemanTest

  CASES = ForemanConformance.cases_for("rails")

  LIMITS = lambda do |principal|
    case principal["id"]
    when "conformance-limited" then { per_user: { capacity: 0, refill_per_second: 1.0 / 60 } }
    when "conformance" then { registry_writes: { capacity: Float::INFINITY, refill_per_second: 0 } }
    else {}
    end
  end

  def setup
    principals = { "conformance" => { "id" => "conformance" }, "conformance-limited" => { "id" => "conformance-limited" } }
    reset_foreman do |config|
      config.authenticate = ->(token) { principals[token] }
      # The limited user has an empty bucket that gets one token each minute. The token
      # `conformance` has no limit on registry writes (packages/conformance/README.md).
      config.rate_limiter = Foreman::Harness::RateLimiter.new(limits_for: LIMITS)
      config.provider_for = ConformanceScripts::PROVIDER_FOR
      config.tools = ConformanceScripts::TOOLS
    end
    Foreman::Rails.install_dovetail
  end

  def teardown = Foreman::Rails.runtime.shutdown

  def call = ForemanConformance.rack_call(Rails.application)

  def test_the_suite_has_each_case
    assert_operator CASES.length, :>=, 13
  end

  CASES.each do |test_case|
    define_method("test_#{test_case['id']}: #{test_case['title']}") do
      assert_equal({ id: test_case["id"], ok: true }, ForemanConformance.run_case(test_case, call))
    end
  end

  def test_the_cases_pass_one_after_the_other_on_one_server
    failures = CASES.filter_map do |test_case|
      result = ForemanConformance.run_case(test_case, call)
      # Many cases name their agent "agent", and a registry name is unique, so the agents of a
      # case go before the next case.
      resources = Foreman::Rails.resources
      resources.list("agent").each { |agent| resources.delete("agent", agent["id"]) }
      result unless result[:ok]
    end
    assert_equal [], failures
  end
end
