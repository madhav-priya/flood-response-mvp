import unittest

from fastapi.testclient import TestClient

from app.main import app


class SecurityTests(unittest.TestCase):
    def test_cors_allows_only_configured_local_frontends(self) -> None:
        client = TestClient(app)
        allowed = client.get("/health", headers={"Origin": "http://127.0.0.1:5173"})
        denied = client.get("/health", headers={"Origin": "https://untrusted.example"})

        self.assertEqual(allowed.status_code, 200)
        self.assertEqual(
            allowed.headers.get("access-control-allow-origin"), "http://127.0.0.1:5173"
        )
        self.assertNotIn("access-control-allow-origin", denied.headers)


if __name__ == "__main__":
    unittest.main()
