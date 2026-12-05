# frozen_string_literal: true

module Foreman
  module Rails
    # The base of a Pundit-style policy. A policy gets the principal and the resource
    # ({ "type" => type } or { "type" => type, "id" => id }), and has one method for each action.
    # Each method allows the action. A host overrides the methods that it limits:
    #
    #   class ForemanPolicy < Foreman::Rails::Policy
    #     def destroy? = principal.admin?
    #   end
    class Policy
      attr_reader :principal, :resource

      def initialize(principal, resource)
        @principal = principal
        @resource = resource
      end

      def index? = true
      def show? = true
      def create? = true
      def update? = true
      def destroy? = true
      # A Dovetail join of the room of a session.
      def join? = true
      # A Dovetail write (a tool result) to the room of a session.
      def write? = true
    end

    # The authorize hook of a policy. `policy` is a policy class, or a callable that gives the
    # policy class of a resource. A Pundit policy class works too, when it has the methods.
    class PolicyAuthorize
      # The method of the policy for each action of the protocol.
      METHODS = { "list" => :index?, "read" => :show?, "create" => :create?, "update" => :update?,
                  "delete" => :destroy?, "join" => :join?, "send" => :write? }.freeze

      def initialize(policy) = @policy = policy

      def call(principal, action, resource)
        policy = @policy.is_a?(Class) ? @policy : @policy.call(resource)
        policy.new(principal, resource).public_send(METHODS.fetch(action)) ? true : false
      end
    end
  end
end
