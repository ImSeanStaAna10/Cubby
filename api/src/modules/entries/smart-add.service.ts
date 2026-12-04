import { maxImageBytes, normalizeImage } from "../../media/normalize-image.js";
import { RequestError } from "../../middleware/errors.js";

type Suggestion = {
  title: string | null;
  extractedText: string | null;
  category: string | null;
  tags: string[];
  summary: string | null;
};

export type AnalyzeImage = (
  file: Express.Multer.File,
) => Promise<{ suggestions: Suggestion | null }>;

const unavailable =
  "Image analysis is unavailable. You can still save manually.";
const timedOut = "Image analysis timed out. You can still save manually.";

function readText(value: unknown, limit: number) {
  if (value === null) return null;
  if (
    typeof value !== "string" ||
    value.includes("\0") ||
    [...value].length > limit
  ) {
    throw new RequestError(502, unavailable);
  }
  return value.trim() || null;
}

function readSuggestions(payload: unknown): { suggestions: Suggestion | null } {
  if (!payload || typeof payload !== "object" || !("suggestions" in payload)) {
    throw new RequestError(502, unavailable);
  }
  const raw = payload.suggestions;
  if (raw === null) return { suggestions: null };
  if (
    !raw ||
    typeof raw !== "object" ||
    !("tags" in raw) ||
    !Array.isArray(raw.tags) ||
    raw.tags.length > 12
  ) {
    throw new RequestError(502, unavailable);
  }
  const fields = raw as Record<string, unknown>;
  const tags = raw.tags.map((tag: unknown) => readText(tag, 40));
  if (tags.some((tag) => tag === null))
    throw new RequestError(502, unavailable);
  const suggestions = {
    title: readText(fields.title, 160),
    extractedText: readText(fields.extractedText, 2000),
    category: readText(fields.category, 40),
    tags: tags.filter((tag) => tag !== null),
    summary: readText(fields.summary, 500),
  };
  return {
    suggestions:
      suggestions.title ||
      suggestions.extractedText ||
      suggestions.category ||
      suggestions.summary ||
      suggestions.tags.length
        ? suggestions
        : null,
  };
}

export function createImageAnalyzer(
  config?: SmartAddConfig,
  send: typeof fetch = fetch,
): AnalyzeImage {
  return async (file) => {
    if (!config) throw new RequestError(503, unavailable);
    const image = await normalizeImage(file, 2048);
    if (image.length > maxImageBytes) {
      throw new RequestError(413, "Choose an image that is 5 MiB or smaller.");
    }
    const signal = AbortSignal.timeout(config.timeoutMs ?? 16_000);
    try {
      const response = await send(new URL("/analyze", config.origin), {
        method: "POST",
        headers: {
          Authorization: "Bearer " + config.token,
          "Content-Type": "image/webp",
        },
        body: new Uint8Array(image),
        redirect: "error",
        signal,
      });
      if (response.status === 429) {
        throw new RequestError(
          429,
          "Image analysis has reached a usage limit. You can still save manually.",
        );
      }
      if (response.status === 504) throw new RequestError(504, timedOut);
      if (response.status === 503) throw new RequestError(503, unavailable);
      if (!response.ok) throw new RequestError(502, unavailable);
      return readSuggestions(await response.json());
    } catch (error) {
      if (error instanceof RequestError) throw error;
      if (signal.aborted) throw new RequestError(504, timedOut);
      throw new RequestError(502, unavailable);
    }
  };
}
import type { SmartAddConfig } from "../../config/env.js";
