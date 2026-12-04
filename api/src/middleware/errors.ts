import type { ErrorRequestHandler, RequestHandler } from "express";

export class RequestError extends Error {
  constructor(
    readonly status: 400 | 404 | 409 | 413 | 415 | 429 | 502 | 503 | 504,
    message: string,
    readonly field?: string,
  ) {
    super(message);
  }
}

export const notFound: RequestHandler = (_request, response) => {
  response.status(404).json({ error: { message: "Route not found." } });
};

export const handleError: ErrorRequestHandler = (
  error: unknown,
  _request,
  response,
  next,
) => {
  if (response.headersSent) {
    next(error);
    return;
  }

  if (error instanceof RequestError) {
    response.status(error.status).json({
      error: {
        message: error.message,
        ...(error.field ? { field: error.field } : {}),
      },
    });
    return;
  }

  if (error instanceof Error && "type" in error) {
    if (error.type === "entity.parse.failed") {
      response.status(400).json({ error: { message: "Send valid JSON." } });
      return;
    }
    if (error.type === "entity.too.large") {
      response
        .status(413)
        .json({ error: { message: "Request body is too large." } });
      return;
    }
  }

  response.status(500).json({ error: { message: "Internal server error." } });
};
