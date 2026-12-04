# Module 5 AI Smart Add

Approved. Depends on the existing [image workflow](entry-images-spec.md), Supabase Auth, FastAPI, and server-side credentials for Google Gemini 3.1 Flash-Lite. Use non-sensitive sample images when testing on the free tier. [Gemini model](https://aistudio.google.com/docs/models/gemini-3.1-flash-lite) · [Google's unpaid service terms](https://aistudio.google.com/docs/terms#unpaid-services)

## Scope and acceptance criteria

- With a valid image selected in **Add Anything → Image**, users can explicitly select **Analyze image**. Returned title, extracted text, category, tags, and short summary appear for review. Before analysis, the editor identifies Google Gemini and asks for sample images without personal or confidential information.
- Users can apply, edit, or discard suggestions individually. Extracted text and summary can be added separately to the existing Description, within its 2,000-character limit. The form preserves existing text until the user chooses a change.
- Analysis creates zero database or Storage records. **Save image** writes only the final values shown in the form to an active shelf the user owns.
- Skipping analysis, a timeout, service failure, or an empty result leaves the draft and manual save available. Replacing the image clears its suggestions and ignores results from its pending request. A failed save preserves the edited draft.

## API and data

- `POST /api/entries/image/analyze` requires a confirmed session and multipart field `image`. It accepts one JPEG, PNG, or WebP up to 5 MiB. A successful response contains `{ suggestions }`. When there is no useful result, `suggestions` is null. Unavailable services and timeouts use the existing error envelope.
- Express normalizes the image and sends it to the authenticated internal FastAPI `POST /analyze`. FastAPI bounds and validates provider output. Express and FastAPI use bounded timeouts. The existing image save route and schema support the approved fields.

## Tasks and checks

- **Backend.** Verify auth, upload validation, normalized private forwarding, bounded output, timeout, empty and malformed results, and zero database or Storage access. Document public and internal endpoints.
- **Frontend after backend review.** Integrate explicit Analyze, pending and fallback states, per-field review, and save through the existing image editor. Verify replacing a file during analysis, per-field application, draft retention, and manual save on narrow and wide screens.
- The existing add-photo flowchart's failure, discard, and retry gaps remain recorded in the progress log.
