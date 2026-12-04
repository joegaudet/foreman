import unittest

from foreman_fastapi import protocol as p


class ProtocolTest(unittest.TestCase):
    def test_the_constants_are_the_constants_of_the_protocol(self):
        self.assertEqual(1, p.PROTOCOL_VERSION)
        self.assertEqual([1], p.SUPPORTED_VERSIONS)
        self.assertEqual("application/vnd.api+json", p.MEDIA_TYPE)
        self.assertEqual("Foreman-Version", p.VERSION_HEADER)

    def test_negotiate_version_gives_the_highest_common_version(self):
        self.assertEqual(1, p.negotiate_version([2, 1]))
        self.assertEqual(2, p.negotiate_version([1, 2], [1, 2, 3]))
        self.assertIsNone(p.negotiate_version([99]))

    def test_parse_version_header(self):
        self.assertEqual([1], p.parse_version_header(None))
        self.assertEqual([2, 1], p.parse_version_header("2, 1"))
        self.assertIsNone(p.parse_version_header("one"))
        self.assertIsNone(p.parse_version_header("0"))
        self.assertIsNone(p.parse_version_header("1,"))

    def test_error_document_has_the_status_code_and_title(self):
        self.assertEqual(
            {
                "errors": [
                    {
                        "status": "422",
                        "code": "invalid",
                        "title": "Invalid",
                        "detail": "mode is wrong",
                        "source": {"pointer": "/data/attributes/mode"},
                    }
                ]
            },
            p.error_document("invalid", "mode is wrong", {"pointer": "/data/attributes/mode"}),
        )
        self.assertEqual(
            {"errors": [{"status": "400", "code": "unsupported-version", "title": "Unsupported version"}]},
            p.error_document("unsupported-version"),
        )
        self.assertEqual(429, p.ERROR_CODES["budget-exceeded"])
        self.assertEqual(
            {"errors": [{"status": "409", "code": "session-busy", "title": "Session busy"}]},
            p.error_document("session-busy"),
        )


if __name__ == "__main__":
    unittest.main()
