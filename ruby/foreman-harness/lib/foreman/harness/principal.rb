# frozen_string_literal: true

module Foreman
  module Harness
    # The fields of a principal: the user or the service of a request. A principal is a Hash
    # ("id", and "api_key" when the token is an API key) or an object with `id` and `api_key`.
    module Principal
      module_function

      def id(principal) = field(principal, :id)&.to_s
      def api_key(principal) = field(principal, :api_key)&.to_s

      def field(principal, name)
        return principal[name.to_s] || principal[name] if principal.is_a?(Hash)

        principal.respond_to?(name) ? principal.public_send(name) : nil
      end
    end
  end
end
