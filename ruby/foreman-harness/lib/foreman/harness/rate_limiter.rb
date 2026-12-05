# frozen_string_literal: true

module Foreman
  module Harness
    # Rate limits (ADR 0009): token buckets for each user and each API key, with a stricter bucket
    # for registry writes. The same rules as the RateLimiter of @foreman-ts/server. The buckets
    # are in memory, for one process.
    class RateLimiter
      DEFAULTS = {
        per_user: { capacity: 120, refill_per_second: 2 },
        per_api_key: { capacity: 600, refill_per_second: 10 },
        registry_writes: { capacity: 20, refill_per_second: 0.2 }
      }.freeze
      # The longest wait that Retry-After gives, in seconds: one day.
      MAX_RETRY_AFTER = 86_400

      # `clock` gives the time in seconds. `limits_for(principal)` gives other limits for one
      # principal, as the limits of a plan.
      def initialize(clock: -> { Process.clock_gettime(Process::CLOCK_MONOTONIC) }, limits_for: ->(_) { {} }, **limits)
        @clock = clock
        @limits = DEFAULTS.merge(limits)
        @limits_for = limits_for
        @buckets = {}
        @lock = Mutex.new
      end

      # Takes a token from each bucket of the request. `scope` is :request or :registry_write.
      # Gives { ok: true } or { ok: false, retry_after: } in whole seconds.
      def check(principal, scope)
        limits = @limits.merge(@limits_for.call(principal))
        now = @clock.call
        id = Principal.id(principal)
        key = Principal.api_key(principal)
        buckets = [["user:#{id}", limits[:per_user]]]
        buckets << ["key:#{key}", limits[:per_api_key]] if key
        buckets << ["registry:#{id}", limits[:registry_writes]] if scope == :registry_write
        buckets.each do |name, rule|
          wait = take(name, rule, now)
          return { ok: false, retry_after: wait.clamp(1, MAX_RETRY_AFTER) } if wait
        end
        { ok: true }
      end

      private

      # Takes one token. Gives nil, or the whole seconds until the bucket has one token.
      def take(name, rule, now)
        @lock.synchronize do
          tokens, at = @buckets.fetch(name, [rule[:capacity], now])
          tokens = [rule[:capacity], tokens + ([now - at, 0].max * rule[:refill_per_second])].min
          if tokens >= 1
            @buckets[name] = [tokens - 1, now]
            return nil
          end
          @buckets[name] = [tokens, now]
          rule[:refill_per_second].positive? ? ((1 - tokens) / rule[:refill_per_second]).ceil : MAX_RETRY_AFTER
        end
      end
    end
  end
end
