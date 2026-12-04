import asyncio
import hmac
import os
import re
from base64 import b64decode
from binascii import Error as Base64Error
from collections.abc import Mapping
from contextlib import asynccontextmanager
from dataclasses import dataclass
from functools import partial
from io import BytesIO

import httpx
from fastapi import FastAPI, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from PIL import Image

from cloudflare import CloudflareRateLimit, generate_with_cloudflare
from cubby_bot import BotRequest, BotResult, plan_command
from provider import (
    InvalidProviderResponse,
    analyze_image,
    generate_with_gemini,
)
from suggestions import AnalysisResult

MAX_BYTES = 5 * 1024 * 1024
MAX_DIMENSION = 2048
MAX_PLAN_BYTES = ((MAX_BYTES + 2) // 3) * 4 + 16_384


@dataclass(frozen=True)
class Settings:
    token: str
    api_key: str = ""
    model: str = ""
    cloudflare_account_id: str | None = None

    @property
    def configured(self) -> bool:
        provider_setting = self.model if self.cloudflare_account_id is None else self.cloudflare_account_id
        return bool(self.api_key and provider_setting)


def read_settings(env: Mapping[str, str]) -> Settings:
    token = env.get("SMART_ADD_TOKEN", "").strip()
    provider = env.get("SMART_ADD_PROVIDER", "").strip() or "gemini"
    if provider == "cloudflare":
        account_id = env.get("CLOUDFLARE_ACCOUNT_ID", "").strip()
        if account_id and not re.fullmatch(r"[0-9a-fA-F]{32}", account_id):
            raise ValueError("CLOUDFLARE_ACCOUNT_ID must be a 32-character hexadecimal account ID.")
        return Settings(token, env.get("CLOUDFLARE_API_TOKEN", "").strip(), cloudflare_account_id=account_id)
    if provider != "gemini":
        raise ValueError("SMART_ADD_PROVIDER must be gemini or cloudflare.")
    return Settings(
        token,
        env.get("GEMINI_API_KEY", "").strip(),
        env.get("GEMINI_MODEL", "").strip() or "gemini-3.1-flash-lite",
    )


def verify_image(image: bytes) -> None:
    try:
        with Image.open(BytesIO(image), formats=["WEBP"]) as file:
            if max(file.size) > MAX_DIMENSION or file.is_animated:
                raise ValueError("Unsupported image dimensions or frames")
            file.load()
    except (OSError, ValueError, Image.DecompressionBombError):
        raise HTTPException(415, "Expected a readable WebP within the image limits.") from None


async def read_body(request: Request, limit: int, message: str) -> bytes:
    body = bytearray()
    async for chunk in request.stream():
        if len(body) + len(chunk) > limit:
            raise HTTPException(413, message)
        body.extend(chunk)
    return bytes(body)


def create_app(
    settings: Settings,
    transport: httpx.AsyncBaseTransport | None = None,
) -> FastAPI:
    account_id = settings.cloudflare_account_id
    inference_timeout = 30.0 if account_id is not None else 13.0

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        async with httpx.AsyncClient(
            timeout=httpx.Timeout(inference_timeout - 1.0, connect=3.0),
            trust_env=False,
            transport=transport,
        ) as client:
            if account_id is not None:
                app.state.generator = partial(
                    generate_with_cloudflare, client, api_key=settings.api_key,
                    account_id=account_id,
                )
            else:
                app.state.generator = partial(
                    generate_with_gemini, client, api_key=settings.api_key, model=settings.model,
                )
            yield

    app = FastAPI(lifespan=lifespan)

    @app.get("/health")
    async def health():
        return {"status": "ok"}

    def require_service(request: Request):
        if not settings.token:
            raise HTTPException(503, "Image analysis is unavailable.")
        supplied = request.headers.get("authorization", "").encode()
        expected = f"Bearer {settings.token}".encode()
        if not hmac.compare_digest(supplied, expected):
            raise HTTPException(401, "Service authorization is required.")
        if not settings.configured:
            raise HTTPException(503, "Image analysis is unavailable.")

    @app.post("/analyze", response_model=AnalysisResult)
    async def analyze(request: Request):
        require_service(request)
        if request.headers.get("content-type") != "image/webp":
            raise HTTPException(415, "Send a WebP image.")

        image = await read_body(request, MAX_BYTES, "The image is too large.")
        await run_in_threadpool(verify_image, image)

        try:
            suggestions = await asyncio.wait_for(
                analyze_image(request.app.state.generator, image),
                timeout=inference_timeout,
            )
        except (asyncio.TimeoutError, httpx.TimeoutException):
            raise HTTPException(504, "Image analysis timed out.") from None
        except CloudflareRateLimit:
            raise HTTPException(429, "Image analysis is temporarily rate limited.") from None
        except (httpx.HTTPError, InvalidProviderResponse):
            raise HTTPException(502, "Image analysis is unavailable.") from None
        return AnalysisResult(suggestions=suggestions)

    @app.post("/plan", response_model=BotResult)
    async def plan(request: Request):
        require_service(request)
        if request.headers.get("content-type") != "application/json":
            raise HTTPException(415, "Send a JSON command.")
        body = await read_body(request, MAX_PLAN_BYTES, "The command is too large.")
        try:
            command = BotRequest.model_validate_json(body, strict=True)
            image = b64decode(command.image, validate=True) if command.image is not None else None
        except (ValueError, Base64Error):
            raise HTTPException(400, "Send a valid command and optional image.") from None
        if not command.message and not image:
            raise HTTPException(400, "Type a message or choose an image.")
        if image is not None:
            if len(image) > MAX_BYTES:
                raise HTTPException(413, "The image is too large.")
            await run_in_threadpool(verify_image, image)
        try:
            result = await asyncio.wait_for(
                plan_command(
                    request.app.state.generator, message=command.message, image=image,
                ),
                timeout=inference_timeout,
            )
        except (asyncio.TimeoutError, httpx.TimeoutException):
            raise HTTPException(504, "Cubby Bot timed out.") from None
        except CloudflareRateLimit:
            raise HTTPException(429, "Cubby Bot is temporarily rate limited.") from None
        except (httpx.HTTPError, InvalidProviderResponse):
            raise HTTPException(502, "Cubby Bot is unavailable.") from None
        return BotResult(plan=result)

    return app


app = create_app(read_settings(os.environ))
