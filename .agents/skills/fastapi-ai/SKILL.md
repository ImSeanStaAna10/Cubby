---
name: fastapi-ai
description: Use when implementing the Personal Cabinet image/screenshot AI service in Python and FastAPI.
---

# FastAPI AI Service

- Keep the service focused on image/screenshot analysis and structured suggestions.
- Validate inputs and return a typed response model with bounded fields.
- Keep provider credentials in server-side environment variables.
- Use timeouts and controlled retries; return clear errors to Express.
- Treat OCR and model output as untrusted suggestions, not verified facts.
- Do not connect to PostgreSQL or save cabinet records from this service.
- Support manual-entry fallback when analysis fails or has no useful output.
- Avoid logging private images or secrets.
- Document the internal request/response contract and failure cases.
