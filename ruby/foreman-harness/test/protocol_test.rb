# frozen_string_literal: true

require_relative "test_helper"

class ProtocolTest < Minitest::Test
  P = Foreman::Harness::Protocol

  def test_the_constants_are_the_constants_of_the_protocol
    assert_equal 1, P::PROTOCOL_VERSION
    assert_equal [1], P::SUPPORTED_VERSIONS
    assert_equal "application/vnd.api+json", P::MEDIA_TYPE
    assert_equal "Foreman-Version", P::VERSION_HEADER
  end

  def test_negotiate_version_gives_the_highest_common_version
    assert_equal 1, P.negotiate_version([2, 1])
    assert_equal 2, P.negotiate_version([1, 2], [1, 2, 3])
    assert_nil P.negotiate_version([99])
  end

  def test_parse_version_header
    assert_equal [1], P.parse_version_header(nil)
    assert_equal [2, 1], P.parse_version_header("2, 1")
    assert_nil P.parse_version_header("one")
    assert_nil P.parse_version_header("0")
    assert_nil P.parse_version_header("1,")
  end

  def test_error_document_has_the_status_code_and_title
    assert_equal({ "errors" => [{ "status" => "422", "code" => "invalid", "title" => "Invalid",
                                  "detail" => "mode is wrong", "source" => { "pointer" => "/data/attributes/mode" } }] },
                 P.error_document("invalid", "mode is wrong", { "pointer" => "/data/attributes/mode" }))
    assert_equal({ "errors" => [{ "status" => "400", "code" => "unsupported-version", "title" => "Unsupported version" }] },
                 P.error_document("unsupported-version"))
    assert_equal 429, P::ERROR_CODES.fetch("budget-exceeded")
  end
end
