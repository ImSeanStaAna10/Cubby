# Hosted AI on Render Free and Cloudflare Workers AI

Cubby Bot and Smart Add use the existing FastAPI service on Render Free. FastAPI sends a single text or vision request to Cloudflare Workers AI using Gemma 4 and validates the generated JSON with the existing Pydantic models. The Cloudflare token is server-side. Express continues to own matching and confirmed changes, and model requests contain only the message and image the user submits. Local development can use Gemini with sample content.

The workspace shares its Render instance allowance. The AI routes allow for wake-up after idle, and Cloudflare's Free plan stops inference at its daily limit. Users can keep editing and save manually after errors, and the hosted AI controls become visible once a live smoke test passes. [Deployment runbook](../../cubby-bot-deploy.md)
