import { maxImageBytes, normalizeImage } from "../../media/normalize-image.js";
import { RequestError } from "../../middleware/errors.js";

const actions = [
  "draft",
  "find",
  "move",
  "rename",
  "label",
  "trash",
  "restore",
  "clarify",
] as const;
const entryTypes = [
  "bookmark",
  "note",
  "movie",
  "physical_item",
  "image",
] as const;
const movieKinds = ["movie", "series"] as const;
const watchStatuses = ["planned", "watching", "finished"] as const;
const unavailable =
  "Cubby Bot is unavailable. You can still use the cabinet directly.";

function invalidPlan(): never {
  throw new RequestError(502, unavailable);
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    invalidPlan();
  return value as Record<string, unknown>;
}

function text(value: unknown, limit: number) {
  if (value === null) return null;
  if (
    typeof value !== "string" ||
    value.includes("\0") ||
    [...value].length > limit
  )
    invalidPlan();
  return value.trim() || null;
}

function choice<T extends string>(value: unknown, choices: readonly T[]) {
  if (value === null) return null;
  const match = choices.find((item) => item === value);
  return match ?? invalidPlan();
}

function submittedUrl(message: string) {
  const urls = new Set<string>();
  for (const match of message.matchAll(/https?:\/\/[^\s<>"']+/gi)) {
    const url = URL.parse(match[0].replace(/[.,;!?)\]]+$/, ""));
    if (
      url &&
      ["http:", "https:"].includes(url.protocol) &&
      !url.username &&
      !url.password
    )
      urls.add(url.href);
  }
  return urls.size === 1 ? [...urls][0] : null;
}

function readPlan(payload: unknown, message: string) {
  const { plan } = record(payload);
  if (plan === null) return null;
  const raw = record(plan);
  const action = choice(raw.action, actions) ?? invalidPlan();
  if (!Array.isArray(raw.tags) || raw.tags.length > 12) invalidPlan();
  const tags = raw.tags.map((tag) => text(tag, 40) ?? invalidPlan());
  const quantity = raw.quantity;
  if (
    quantity !== null &&
    (typeof quantity !== "number" ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > 2_147_483_647)
  )
    invalidPlan();

  const entryType = choice(raw.entryType, entryTypes);
  return {
    action,
    entryType,
    entryQuery: text(raw.entryQuery, 160),
    cabinet: text(raw.cabinet, 80),
    shelf: text(raw.shelf, 80),
    title: text(raw.title, 160),
    description: text(raw.description, 2000),
    category: text(raw.category, 40),
    tags,
    quantity,
    condition: text(raw.condition, 80),
    kind: choice(raw.kind, movieKinds),
    watchStatus: choice(raw.watchStatus, watchStatuses),
    question: text(raw.question, 240),
    url:
      action === "draft" && (entryType === "bookmark" || entryType === "movie")
        ? submittedUrl(message)
        : null,
  };
}

export type CubbyPlan = NonNullable<ReturnType<typeof readPlan>>;

export type PlanCommand = (
  message: string,
  image?: Express.Multer.File,
) => Promise<CubbyPlan | null>;

export function createCubbyPlanner(
  config?: SmartAddConfig,
  send: typeof fetch = fetch,
): PlanCommand {
  return async (message, file) => {
    if (!config) throw new RequestError(503, unavailable);
    const image = file ? await normalizeImage(file, 2048) : null;
    if (image && image.length > maxImageBytes)
      throw new RequestError(413, "Choose an image that is 5 MiB or smaller.");

    const signal = AbortSignal.timeout(config.timeoutMs ?? 16_000);
    try {
      const response = await send(new URL("/plan", config.origin), {
        method: "POST",
        headers: {
          Authorization: "Bearer " + config.token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message,
          image: image?.toString("base64") ?? null,
        }),
        redirect: "error",
        signal,
      });
      if (response.status === 429) {
        throw new RequestError(
          429,
          "Cubby Bot has reached a usage limit. You can still use the cabinet directly.",
        );
      }
      if (response.status === 504)
        throw new RequestError(504, "Cubby Bot timed out. Try again.");
      if (response.status === 503) throw new RequestError(503, unavailable);
      if (!response.ok) throw new RequestError(502, unavailable);
      return readPlan(await response.json(), message);
    } catch (error) {
      if (error instanceof RequestError) throw error;
      if (signal.aborted)
        throw new RequestError(504, "Cubby Bot timed out. Try again.");
      throw new RequestError(502, unavailable);
    }
  };
}
import type { SmartAddConfig } from "../../config/env.js";
