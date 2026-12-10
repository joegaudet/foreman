import unittest

from foreman_fastapi.rate_limit import RateLimiter


class RateLimiterTest(unittest.TestCase):
    def setUp(self):
        self.now = 0.0

    def limiter(self, **options):
        return RateLimiter(clock=lambda: self.now, **options)

    def test_a_bucket_gives_its_capacity_then_refuses_with_retry_after(self):
        limits = self.limiter(per_user={"capacity": 2, "refill_per_second": 0.5})
        user = {"id": "u1"}
        self.assertEqual({"ok": True}, limits.check(user, "request"))
        self.assertEqual({"ok": True}, limits.check(user, "request"))
        self.assertEqual({"ok": False, "retry_after": 2}, limits.check(user, "request"))
        self.now += 2
        self.assertEqual({"ok": True}, limits.check(user, "request"))

    def test_registry_writes_have_their_own_bucket(self):
        limits = self.limiter(registry_writes={"capacity": 1, "refill_per_second": 0.2})
        user = {"id": "u1"}
        self.assertTrue(limits.check(user, "registry-write")["ok"])
        self.assertEqual({"ok": False, "retry_after": 5}, limits.check(user, "registry-write"))
        self.assertTrue(limits.check(user, "request")["ok"])

    def test_an_api_key_has_its_own_bucket(self):
        limits = self.limiter(per_api_key={"capacity": 1, "refill_per_second": 1})
        self.assertTrue(limits.check({"id": "u1", "api_key": "k"}, "request")["ok"])
        self.assertFalse(limits.check({"id": "u2", "api_key": "k"}, "request")["ok"])

    def test_limits_for_gives_other_limits_to_one_principal(self):
        limited = {"per_user": {"capacity": 0, "refill_per_second": 1 / 60}}
        limits = self.limiter(limits_for=lambda p: limited if p["id"] == "limited" else {})
        self.assertEqual({"ok": False, "retry_after": 60}, limits.check({"id": "limited"}, "request"))
        self.assertTrue(limits.check({"id": "other"}, "request")["ok"])

    def test_an_empty_bucket_with_no_refill_waits_one_day(self):
        limits = self.limiter(per_user={"capacity": 0, "refill_per_second": 0})
        self.assertEqual({"ok": False, "retry_after": 86400}, limits.check({"id": "u"}, "request"))

    def test_a_principal_can_be_an_object(self):
        class User:
            id = 7
            api_key = None

        limits = self.limiter(per_user={"capacity": 1, "refill_per_second": 0})
        self.assertTrue(limits.check(User(), "request")["ok"])
        self.assertFalse(limits.check(User(), "request")["ok"])


if __name__ == "__main__":
    unittest.main()
