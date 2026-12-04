import json
import unittest
from base64 import b64encode

import httpx
from fastapi.testclient import TestClient

from main import create_app
from test_analysis import SETTINGS, completed, webp

TOKEN = {"Authorization": f"Bearer {SETTINGS.token}"}
PLAN = {
    "action": "move", "entryType": "bookmark", "entryQuery": "Woodworking",
    "cabinet": "Workshop", "shelf": "Ideas", "title": None,
    "description": None, "category": None, "tags": [], "quantity": None,
    "condition": None, "kind": None, "watchStatus": None, "question": None,
}


class CubbyBotTests(unittest.TestCase):
    def test_parses_a_command_with_optional_image_as_one_provider_call(self):
        def upstream(request):
            body = json.loads(request.content)
            parts = body["contents"][0]["parts"]
            self.assertEqual(parts[0]["text"], "Ilipat ang Woodworking sa Workshop, shelf na Ideas.")
            self.assertEqual(parts[1]["inlineData"], {"mimeType": "image/webp", "data": image})
            self.assertNotIn("tools", body)
            return completed(json.dumps(PLAN))

        image = b64encode(webp()).decode("ascii")
        with TestClient(create_app(SETTINGS, httpx.MockTransport(upstream))) as client:
            response = client.post("/plan", headers=TOKEN, json={
                "message": "Ilipat ang Woodworking sa Workshop, shelf na Ideas.",
                "image": image,
            })
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"plan": PLAN})

    def test_rejects_invalid_requests_before_provider_call(self):
        def unexpected(_):
            self.fail("Rejected command reached Gemini")

        with TestClient(create_app(SETTINGS, httpx.MockTransport(unexpected))) as client:
            self.assertEqual(client.post("/plan", json={"message": "Test"}).status_code, 401)
            self.assertEqual(client.post("/plan", headers=TOKEN, json={"message": ""}).status_code, 400)
            self.assertEqual(client.post(
                "/plan", headers=TOKEN, json={"message": "x" * 2001},
            ).status_code, 400)
            self.assertEqual(client.post(
                "/plan", headers=TOKEN, json={"message": "", "image": "aGVsbG8="},
            ).status_code, 415)

    def test_rejects_invented_actions_and_invalid_provider_fields(self):
        for plan in ({**PLAN, "action": "purge"}, {**PLAN, "quantity": -1}, {**PLAN, "entryId": "123"}):
            with self.subTest(plan=plan):
                transport = httpx.MockTransport(lambda _: completed(json.dumps(plan)))
                with TestClient(create_app(SETTINGS, transport)) as client:
                    response = client.post("/plan", headers=TOKEN, json={"message": "Test"})
                self.assertEqual(response.status_code, 502)
