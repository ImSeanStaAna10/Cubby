# Reviewable image analysis

Express verifies the account and normalizes the selected file. It forwards the normalized WebP to FastAPI using a server-side token. FastAPI calls Google Gemini with inline image bytes and requests structured JSON. Suggestions stay in the response and draft until the user saves through the existing image-entry endpoint. [Gemini generateContent API](https://aistudio.google.com/api-reference/generate-content)

Users choose suggestions individually. Accepted extracted text and summaries can be added to the existing Description field. This preserves the existing owner-scoped write path and avoids new schema fields. The service returns an explicit empty result when it cannot offer suggestions. Module 4 image saving remains available during a provider outage.

Gemini 3.1 Flash-Lite is the default for free-tier testing with sample images. Google uses submitted content to improve its products under its unpaid service terms and excludes personal or confidential information from that use case. A public rollout for personal photos requires a provider setup that permits that data. [Google's unpaid service terms](https://aistudio.google.com/docs/terms#unpaid-services)
