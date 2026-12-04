import json
import re
from base64 import b64encode

import httpx

from provider import InvalidProviderResponse

CLOUDFLARE_MODEL = "@cf/google/gemma-4-26b-a4b-it"


class CloudflareRateLimit(Exception):
    pass


async def generate_with_cloudflare(
    client: httpx.AsyncClient,
    *,
    api_key: str,
    account_id: str,
    prompt: str,
    schema: dict,
    message: str = "",
    image: bytes | None = None,
) -> str | None:
    content: str | list[dict] = message
    if image is not None:
        content = [
            {"type": "text", "text": message or "Analyze the attached image."},
            {
                "type": "image_url",
                "image_url": {"url": "data:image/webp;base64," + b64encode(image).decode("ascii")},
            },
        ]

    response = await client.post(
        f"https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/v1/chat/completions",
        headers={"Authorization": f"Bearer {api_key}"},
        json={
            "model": CLOUDFLARE_MODEL,
            "messages": [
                {"role": "system", "content": f"{prompt}\nJSON schema:\n{json.dumps(schema)}"},
                {"role": "user", "content": content},
            ],
            "temperature": 0,
            "max_completion_tokens": 2000,
            "store": False,
        },
    )
    if response.status_code == 429:
        raise CloudflareRateLimit
    if response.status_code == 408:
        raise httpx.ReadTimeout("Cloudflare inference timed out.", request=response.request)
    response.raise_for_status()

    try:
        choice = response.json()["choices"][0]
        reason = choice["finish_reason"]
        if reason in {"length", "content_filter"}:
            return None
        if reason != "stop":
            raise InvalidProviderResponse
        text = choice["message"]["content"]
        if text is None:
            return None
        if not isinstance(text, str):
            raise InvalidProviderResponse
        text = text.strip()
        fenced = re.fullmatch(r"```(?:json)?\s*\n(.*?)\n```", text, re.DOTALL)
        return (fenced[1].strip() if fenced else text) or None
    except (IndexError, KeyError, TypeError, ValueError) as error:
        raise InvalidProviderResponse from error
