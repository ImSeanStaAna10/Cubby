# Cubby Bot

Cubby Bot expands Smart Add into an assistant for the signed-in user's collection. It accepts a short instruction, pasted text or a link, an image, or an instruction with an image. It handles one request at a time and can explain when it needs a choice.

## Acceptance criteria

- Signed-in workspace screens show Cubby as a floating mascot with a chat badge. Wider screens add a speech bubble on hover and keyboard focus. Narrow phones place the mascot beside the navigation. Its short entrance and hover animation respect reduced motion. Activating the mascot opens a desktop chat panel or a mobile bottom sheet, focuses the composer, and returns keyboard focus when dismissed. Closing and reopening preserves the current conversation in memory.
- Users can drop a link, text, or image into chat, paste an image, or choose one through the file picker. Sending is explicit. The composer identifies the configured service and preserves the request when planning fails.
- A drop or typed command can draft a bookmark, note, watchlist entry, physical item, or image. The draft shows the proposed details and an existing shelf. Missing or ambiguous details remain editable. Links come from the user's input.
- A command can find entries by title, description, or location, or propose moving, renaming, relabeling, trashing, or restoring an entry. Cubby shows matching entries with their cabinet and shelf. The user selects between ambiguous matches.
- The user reviews and confirms every change. Confirm uses the existing entry APIs, which validate the final fields and recheck ownership. Permanent deletion stays in Trash and remains a separate action.
- Analysis sends only the user's submitted text and optional normalized image to the configured inference service. Express looks up collection matches inside Cubby and scopes them to the signed-in owner. Planning creates no database or Storage records. A provider failure leaves the draft and ordinary entry controls available.
- The local Gemini free-tier setup is for sample content without personal or confidential information. The hosted configuration uses FastAPI on Render and Cloudflare's Gemma model. If the AI reaches its usage limit, users can keep their drafts and use the existing manual controls. [Google's unpaid service terms](https://aistudio.google.com/docs/terms#unpaid-services) · [AI deployment runbook](cubby-bot-deploy.md)

## Contract and delivery

- `POST /api/cubby/plan` accepts multipart `message` (up to 2,000 characters) and optional `image` (one JPEG, PNG, or WebP up to 5 MiB). It returns `{ plan, entries, shelves }`, where `plan` can be null if the model has no usable result. Entries and shelves are bounded matches from the current account. No migration is required.
- Express shares the existing Smart Add service origin and bearer token. Internal `POST /plan` accepts JSON with the message and optional WebP bytes encoded in base64, then calls the configured model for a structured plan.
- The chat uses the existing cabinet and shelf queries for destination browsing. Search results open the matching shelf. New entry labels are saved atomically with the entry through the existing create API.
- Checks cover auth, upload limits, output validation, match scoping, upstream failures, keyboard focus, mobile layout, drop inputs, confirmation, and save retry.
