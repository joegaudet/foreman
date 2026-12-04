# frozen_string_literal: true

# Milestone M8: each conformance case against the Rails engine, in process. The requests go to
# the Rails app (Rack::MockRequest), with the engine at /foreman on SQLite in memory. The setup
# has the three tokens of the server under test (packages/conformance/README.md).
require_relative "../test/test_helper"
require "foreman_conformance"
require "foreman_conformance/runner"

class RailsConformanceTest < Minitest::Test
  include ForemanTest

  CASES = ForemanConformance.cases

  def setup
    principals = { "conformance" => { "id" => "conformance" }, "conformance-limited" => { "id" => "conformance-limited" } }
    reset_foreman do |config|
      config.authenticate = ->(token) { principals[token] }
      # The limited user has an empty bucket that gets one token each minute.
      config.rate_limiter = Foreman::Harness::RateLimiter.new(
        limits_for: ->(p) { p["id"] == "conformance-limited" ? { per_user: { capacity: 0, refill_per_second: 1.0 / 60 } } : {} }
      )
    end
    Foreman::Rails.install_dovetail
  end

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
    report = ForemanConformance.run_suite(CASES, call)
    assert_equal [], report[:results].reject { |result| result[:ok] }
  end
end
