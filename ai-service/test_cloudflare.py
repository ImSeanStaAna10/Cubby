import json
import unittest
from base64 import b64encode

import httpx
from fastapi.testclient import TestClient

from main import create_app, read_settings
from test_analysis import HEADERS, SETTINGS, SUGGESTIONS, webp
from test_cubby_bot import PLAN

ENV = {
    "SMART_ADD_PROVIDER": "cloudflare",
    "SMART_ADD_TOKEN": SETTINGS.token,
    "CLOUDFLARE_ACCOUNT_ID": "0123456789abcdef" * 2,
    "CLOUDFLARE_API_TOKEN": "fixture-cloudflare-token",
}


def completion(text, reason="stop"):
    return httpx.Response(200, json={"choices": [{
        "finish_reason": reason,
        "message": {"content": text},
    }]})


class CloudflareTests(unittest.TestCase):
    def client(self, upstream, env=ENV):
        return TestClient(create_app(read_settings(env), httpx.MockTransport(upstream)))

    def test_sends_text_and_inline_images_to_the_selected_model(self):
        image = webp()
        command = "Ilipat ang sample bookmark sa shelf na Ideas."
        image_part = {
            "type": "image_url",
            "image_url": {"url": "data:image/webp;base64," + b64encode(image).decode("ascii")},
        }
        messages = []

        def upstream(request):
            url = "https://api.cloudflare.com/client/v4/accounts/" + ENV["CLOUDFLARE_ACCOUNT_ID"]
            self.assertEqual(str(request.url), url + "/ai/v1/chat/completions")
            self.assertEqual(request.headers["authorization"], "Bearer " + ENV["CLOUDFLARE_API_TOKEN"])
            self.assertNotIn(SETTINGS.token.encode(), request.content)
            body = json.loads(request.content)
            self.assertEqual(body["model"], "@cf/google/gemma-4-26b-a4b-it")
            self.assertFalse(body["store"])
            self.assertNotIn("tools", body)
            system, user = body["messages"]
            self.assertEqual(user["role"], "user")
            messages.append(user["content"])
            schema = json.loads(system["content"].split("JSON schema:\n", 1)[1])
            fixture = SUGGESTIONS if len(messages) == 1 else PLAN
            self.assertEqual(set(schema["required"]), set(fixture))
            return completion(f"```json\n{json.dumps(fixture)}\n```")

        auth = {"Authorization": HEADERS["Authorization"]}
        with self.client(upstream) as client:
            result = client.post("/analyze", content=image, headers=HEADERS)
            self.assertEqual(result.status_code, 200)
            self.assertEqual(result.json(), {"suggestions": SUGGESTIONS | {"tags": ["Wood"]}})
            for attachment in ({}, {"image": b64encode(image).decode("ascii")}):
                result = client.post("/plan", json={"message": command, **attachment}, headers=auth)
                self.assertEqual(result.status_code, 200)
                self.assertEqual(result.json(), {"plan": PLAN})

        self.assertEqual(messages, [
            [{"type": "text", "text": "Analyze the attached image."}, image_part],
            command,
            [{"type": "text", "text": command}, image_part],
        ])

    def test_maps_provider_errors_without_disclosing_details_or_retrying(self):
        for status, expected in ((429, 429), (408, 504), (403, 502), (500, 502)):
            with self.subTest(status=status):
                calls = []

                def upstream(request):
                    calls.append(request.method)
                    return httpx.Response(status, text="Private upstream details")

                with self.client(upstream) as client:
                    result = client.post("/analyze", headers=HEADERS, content=webp())
                    self.assertEqual(result.status_code, expected)
                    self.assertNotIn("Private upstream details", result.text)
                self.assertEqual(calls, ["POST"])

    def test_drops_truncated_output_and_rejects_invalid_structured_output(self):
        cases = (
            ("{", "length", 200),
            (None, "content_filter", 200),
            ('{"action":"permanently_delete"}', "stop", 502),
        )
        for payload, reason, expected in cases:
            with self.subTest(reason=reason):
                with self.client(lambda _: completion(payload, reason)) as client:
                    result = client.post("/plan", json={"message": "Test"}, headers={
                        "Authorization": HEADERS["Authorization"],
                    })
                self.assertEqual(result.status_code, expected)
                if expected == 200:
                    self.assertEqual(result.json(), {"plan": None})

    def test_requires_service_auth_and_both_cloudflare_credentials(self):
        def unexpected(_):
            self.fail("An unauthorized or unconfigured request reached Cloudflare")

        with self.client(unexpected) as client:
            self.assertEqual(client.get("/health").status_code, 200)
            self.assertEqual(client.post("/analyze", content=webp()).status_code, 401)
            self.assertEqual(client.post("/analyze", headers=HEADERS, content=b"bad").status_code, 415)
        for name in ("CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_API_TOKEN"):
            with self.client(unexpected, ENV | {name: "", "GEMINI_API_KEY": "fixture"}) as client:
                self.assertEqual(client.post("/analyze", headers=HEADERS, content=webp()).status_code, 503)
        with self.assertRaisesRegex(ValueError, "CLOUDFLARE_ACCOUNT_ID"):
            read_settings(ENV | {"CLOUDFLARE_ACCOUNT_ID": "account/other"})
