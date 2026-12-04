import json
import unittest
from base64 import b64decode
from io import BytesIO

import httpx
from fastapi.testclient import TestClient
from PIL import Image

from main import MAX_BYTES, Settings, create_app

SETTINGS = Settings("fixture-internal-token", "fixture-gemini-key", "gemini-3.1-flash-lite")
HEADERS = {"Authorization": f"Bearer {SETTINGS.token}", "Content-Type": "image/webp"}
SUGGESTIONS = {
    "title": "Shelf notes",
    "extractedText": "Cut list",
    "category": "Projects",
    "tags": ["Wood", "wood"],
    "summary": "A list of measurements.",
}


def webp(width=20):
    output = BytesIO()
    Image.new("RGB", (width, 12), "orange").save(output, format="WEBP")
    return output.getvalue()


def completed(text):
    return httpx.Response(200, json={
        "candidates": [{
            "finishReason": "STOP",
            "content": {"parts": [
                {"thought": True, "text": "Planning the answer."},
                {"text": text},
            ]},
        }],
    })


class AnalysisTests(unittest.TestCase):
    def test_uses_structured_vision_and_returns_validated_metadata(self):
        image = webp()

        def upstream(request):
            self.assertEqual(
                str(request.url),
                f"https://generativelanguage.googleapis.com/v1beta/models/{SETTINGS.model}:generateContent",
            )
            self.assertEqual(request.headers["x-goog-api-key"], SETTINGS.api_key)
            self.assertNotIn("authorization", request.headers)
            body = json.loads(request.content)
            self.assertNotIn("tools", body)
            config = body["generationConfig"]
            self.assertEqual(config["responseMimeType"], "application/json")
            self.assertEqual(set(config["responseJsonSchema"]["required"]), SUGGESTIONS.keys())
            inline = body["contents"][0]["parts"][0]["inlineData"]
            self.assertEqual(inline["mimeType"], "image/webp")
            self.assertEqual(b64decode(inline["data"], validate=True), image)
            return completed(json.dumps(SUGGESTIONS))

        with TestClient(create_app(SETTINGS, httpx.MockTransport(upstream))) as client:
            response = client.post("/analyze", headers=HEADERS, content=image)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"suggestions": {**SUGGESTIONS, "tags": ["Wood"]}})

    def test_rejects_untrusted_or_invalid_uploads_without_invoking_the_provider(self):
        def unexpected(request):
            self.fail("Rejected input reached the provider")

        with TestClient(create_app(SETTINGS, httpx.MockTransport(unexpected))) as client:
            self.assertEqual(client.get("/health").json(), {"status": "ok"})
            self.assertEqual(client.post("/analyze", content=webp()).status_code, 401)
            self.assertEqual(client.post("/analyze", headers=HEADERS, content=b"invalid").status_code, 415)
            self.assertEqual(client.post("/analyze", headers=HEADERS, content=webp(2049)).status_code, 415)
            self.assertEqual(client.post("/analyze", headers=HEADERS, content=bytes(MAX_BYTES + 1)).status_code, 413)

    def test_handles_blocked_requests_invalid_output_provider_errors_and_timeout(self):
        def timeout(request):
            raise httpx.ReadTimeout("Private provider details", request=request)

        empty = {name: None for name in SUGGESTIONS} | {"tags": []}
        cases = {
            "blocked prompt": (lambda _: httpx.Response(200, json={
                "promptFeedback": {"blockReason": "SAFETY"},
            }), 200),
            "blocked result": (lambda _: httpx.Response(200, json={
                "candidates": [{"finishReason": "SAFETY"}],
            }), 200),
            "truncated result": (lambda _: httpx.Response(200, json={
                "candidates": [{"finishReason": "MAX_TOKENS"}],
            }), 200),
            "empty suggestions": (lambda _: completed(json.dumps(empty)), 200),
            "invalid envelope": (lambda _: httpx.Response(200, json={}), 502),
            "invalid suggestions": (lambda _: completed("{}"), 502),
            "overlong title": (
                lambda _: completed(json.dumps({**SUGGESTIONS, "title": "x" * 161})), 502,
            ),
            "exhausted quota": (lambda _: httpx.Response(429, text="Private provider details"), 502),
            "server error": (lambda _: httpx.Response(500, text="Private provider details"), 502),
            "timeout": (timeout, 504),
        }
        for name, (upstream, status) in cases.items():
            with self.subTest(name=name):
                with TestClient(create_app(SETTINGS, httpx.MockTransport(upstream))) as client:
                    response = client.post("/analyze", headers=HEADERS, content=webp())
                self.assertEqual(response.status_code, status)
                self.assertNotIn("Private provider details", response.text)
                if status == 200:
                    self.assertEqual(response.json(), {"suggestions": None})

    def test_keeps_health_available_when_provider_is_unconfigured(self):
        with TestClient(create_app(Settings(SETTINGS.token, "", ""))) as client:
            self.assertEqual(client.get("/health").status_code, 200)
            self.assertEqual(client.post("/analyze", headers=HEADERS, content=webp()).status_code, 503)
