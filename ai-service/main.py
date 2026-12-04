import asyncio
import hmac
import os
from base64 import b64decode
from binascii import Error as Base64Error
from contextlib import asynccontextmanager
from dataclasses import dataclass
from io import BytesIO

import httpx
from fastapi import FastAPI, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from PIL import Image

from cubby_bot import BotRequest, BotResult, plan_with_gemini
from provider import InvalidProviderResponse, analyze_with_gemini
from suggestions import AnalysisResult

MAX_BYTES = 5 * 1024 * 1024
MAX_DIMENSION = 2048
MAX_PLAN_BYTES = ((MAX_BYTES + 2) // 3) * 4 + 16_384


@dataclass(frozen=True)
class Settings:
    token: str
    api_key: str
    model: str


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


def create_app(settings: Settings, transport: httpx.AsyncBaseTransport | None = None) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        async with httpx.AsyncClient(
            timeout=httpx.Timeout(12.0, connect=3.0),
            trust_env=False,
            transport=transport,
        ) as client:
            app.state.provider_client = client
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
        if not settings.api_key or not settings.model:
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
                analyze_with_gemini(
                    request.app.state.provider_client,
                    api_key=settings.api_key,
                    model=settings.model,
                    image=image,
                ),
                timeout=13.0,
            )
        except (asyncio.TimeoutError, httpx.TimeoutException):
            raise HTTPException(504, "Image analysis timed out.") from None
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
                plan_with_gemini(
                    request.app.state.provider_client, api_key=settings.api_key,
                    model=settings.model, message=command.message, image=image,
                ),
                timeout=13.0,
            )
        except (asyncio.TimeoutError, httpx.TimeoutException):
            raise HTTPException(504, "Cubby Bot timed out.") from None
        except (httpx.HTTPError, InvalidProviderResponse):
            raise HTTPException(502, "Cubby Bot is unavailable.") from None
        return BotResult(plan=result)

    return app


app = create_app(Settings(
    token=os.getenv("SMART_ADD_TOKEN", "").strip(),
    api_key=os.getenv("GEMINI_API_KEY", "").strip(),
    model=os.getenv("GEMINI_MODEL", "").strip() or "gemini-3.1-flash-lite",
))
