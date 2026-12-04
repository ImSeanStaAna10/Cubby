import { useMutation } from "@tanstack/react-query";
import { ChevronDown, Sparkles } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { entryError } from "./entries-api";
import type { imagesApi, ImageSuggestions } from "./entries-api";

const suggestionFields = [
  { field: "title", label: "Title", action: "Use title", limit: 160 },
  { field: "category", label: "Category", action: "Use category", limit: 40 },
  { field: "tags", label: "Tags", action: "Add tags", limit: 520 },
  { field: "summary", label: "Summary", action: "Add summary", limit: 500 },
  {
    field: "extractedText",
    label: "Extracted text",
    action: "Add extracted text",
    limit: 2000,
  },
] as const;

type SuggestionField = (typeof suggestionFields)[number];
export type ApplyImageSuggestion = (
  field: keyof ImageSuggestions,
  text: string,
) => string | undefined;

export function ImageAnalysis({
  file,
  analyze,
  pending,
  onApply,
}: {
  file: File;
  analyze: ReturnType<typeof imagesApi>["analyze"];
  pending: boolean;
  onApply: ApplyImageSuggestion;
}) {
  const id = useId();
  const active = useRef<AbortController>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [reviewed, setReviewed] = useState<Set<keyof ImageSuggestions>>(
    () => new Set(),
  );
  const [notice, setNotice] = useState("");
  const analysis = useMutation({
    mutationFn: (signal: AbortSignal) => analyze(file, signal),
    retry: false,
    gcTime: 0,
  });

  useEffect(() => () => active.current?.abort(), []);

  function start() {
    const request = new AbortController();
    active.current = request;
    setReviewed(new Set());
    setNotice("");
    analysis.mutate(request.signal);
  }

  function markReviewed(field: SuggestionField, applied: boolean) {
    setReviewed((previous) => new Set([...previous, field.field]));
    setNotice(
      applied
        ? `${field.label} added to the draft.`
        : `${field.label} suggestion discarded.`,
    );
    heading.current?.focus();
  }

  const rows = suggestionFields.flatMap((field) => {
    const raw = analysis.data?.[field.field];
    const text = Array.isArray(raw) ? raw.join(", ") : raw;
    return text && !reviewed.has(field.field) ? [{ field, text }] : [];
  });
  const status = analysis.isPending
    ? "Analyzing image. You can keep editing or save manually."
    : analysis.isSuccess && analysis.data === null
      ? "No suggestions were found. You can save manually."
      : notice || (analysis.data ? "Suggestions ready for review." : "");

  return (
    <section className="image-analysis" aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`}>
        <Sparkles size={18} aria-hidden="true" /> Smart Add
      </h3>
      <p id={`${id}-notice`} className="image-analysis-note">
        Analyze sends this image to Google Gemini for optional suggestions. Use
        sample images without personal or confidential information.
      </p>
      <div className="cabinet-actions">
        <button
          ref={trigger}
          type="button"
          className="cabinet-button"
          aria-describedby={`${id}-notice`}
          disabled={pending}
          aria-disabled={analysis.isPending || undefined}
          onClick={() => {
            if (!analysis.isPending) start();
          }}
        >
          <Sparkles size={16} aria-hidden="true" />
          {analysis.isError ? "Retry analysis" : "Analyze image"}
        </button>
        {analysis.isPending && (
          <button
            type="button"
            className="cabinet-button"
            disabled={pending}
            onClick={() => {
              active.current?.abort();
              analysis.reset();
              trigger.current?.focus();
            }}
          >
            Cancel analysis
          </button>
        )}
      </div>
      <p role="status" className="image-analysis-note">
        {status}
      </p>
      {analysis.isError && (
        <p role="alert" className="cabinet-error">
          {
            entryError(
              analysis.error,
              "Image analysis is unavailable. You can still save manually.",
            ).message
          }
        </p>
      )}
      {analysis.data && (
        <>
          <h4 ref={heading} tabIndex={-1}>
            Review suggestions
          </h4>
          {rows.length ? (
            <ul className="image-suggestions">
              {rows.map(({ field, text }) => (
                <ImageSuggestion
                  key={`${analysis.submittedAt}-${field.field}`}
                  field={field}
                  text={text}
                  disabled={pending}
                  onUse={(value) => {
                    const error = onApply(field.field, value);
                    if (!error) markReviewed(field, true);
                    return error;
                  }}
                  onDiscard={() => markReviewed(field, false)}
                />
              ))}
            </ul>
          ) : (
            <p className="image-analysis-note">
              Review your draft, then save when ready.
            </p>
          )}
        </>
      )}
    </section>
  );
}

function ImageSuggestion({
  field,
  text,
  disabled,
  onUse,
  onDiscard,
}: {
  field: SuggestionField;
  text: string;
  disabled: boolean;
  onUse: (value: string) => string | undefined;
  onDiscard: () => void;
}) {
  const [value, setValue] = useState(text);
  const [error, setError] = useState("");
  const id = useId();

  return (
    <li>
      <details className="image-suggestion">
        <summary>
          <span>{field.label}</span>
          <span className="image-suggestion-preview">{value}</span>
          <ChevronDown size={16} aria-hidden="true" />
        </summary>
        <div className="image-suggestion-fields">
          <label className="cabinet-field" htmlFor={id}>
            Suggested {field.label.toLowerCase()}
          </label>
          <textarea
            id={id}
            rows={field.field === "extractedText" ? 4 : 2}
            value={value}
            maxLength={field.limit}
            disabled={disabled}
            aria-describedby={error ? `${id}-error` : undefined}
            onChange={(event) => {
              setValue(event.target.value);
              setError("");
            }}
          />
          {error && (
            <p id={`${id}-error`} role="alert" className="cabinet-error">
              {error}
            </p>
          )}
          <div className="cabinet-actions">
            <button
              type="button"
              className="cabinet-button cabinet-button-primary"
              disabled={disabled || !value.trim()}
              onClick={() => setError(onUse(value.trim()) ?? "")}
            >
              {field.action}
            </button>
            <button
              type="button"
              className="cabinet-button"
              disabled={disabled}
              onClick={onDiscard}
            >
              Discard {field.label.toLowerCase()}
            </button>
          </div>
        </div>
      </details>
    </li>
  );
}
