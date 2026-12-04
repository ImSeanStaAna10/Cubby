# Cubby Bot plans and account data

Cubby Bot turns submitted text and an optional image into one proposed action. Gemini receives those inputs without stored collection data, API tokens, or tools. Express validates the plan and resolves entry and shelf names through owner-scoped database reads. It returns match choices with the proposed action so the user can make the final selection.

Approved changes use the existing owner-scoped entry endpoints for create, move, update, label, Trash, and restore. Those endpoints validate the user's final data. Planning does not persist chat history or modify entries. Google Gemini free-tier testing uses sample content without personal or confidential information. [Cubby Bot spec](../../cubby-bot-spec.md)

Cubby Bot lives in the signed-in app shell and loads its chat code when first opened. The conversation and attachments are held in memory for the current workspace session. Approval is a separate user action, and new entries save their optional labels atomically.
