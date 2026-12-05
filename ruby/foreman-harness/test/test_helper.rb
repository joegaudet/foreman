# frozen_string_literal: true

require "json"
require "minitest/autorun"
require "foreman/harness"

# The folder of the conformance fixtures in this repository.
FIXTURES = File.expand_path("../../../packages/conformance/fixtures", __dir__)
# The folder of the JSON copies of @foreman-ts/protocol.
PROTOCOL_JSON = File.expand_path("../../../packages/protocol/json", __dir__)

def fixture(name) = JSON.parse(File.read(File.join(FIXTURES, "#{name}.json")))
