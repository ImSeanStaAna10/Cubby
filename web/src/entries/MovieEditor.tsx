import { useMutation } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { useId, useState } from "react";
import type { FormEvent } from "react";
import { CabinetDialog } from "../cabinets/CabinetDialog";
import { entryError, isMovieUrl, watchStatuses } from "./entries-api";
import type { Movie, MovieFields } from "./entries-api";
import { useMovieAccess } from "./use-entries";

const fields = {
  title: "Title",
  sourceUrl: "Movie-page URL",
  posterUrl: "Poster URL",
} as const;

export function MovieEditor({
  movie,
  pending,
  error,
  onClose,
  onSave,
}: {
  movie?: Movie;
  pending: boolean;
  error?: ReturnType<typeof entryError>;
  onClose: () => void;
  onSave: (fields: MovieFields) => void;
}) {
  const id = useId();
  const { client } = useMovieAccess();
  const [draft, setDraft] = useState<MovieFields>(() => ({
    title: movie?.title ?? "",
    description: movie?.description ?? null,
    kind: movie?.kind ?? "movie",
    watchStatus: movie?.watchStatus ?? "planned",
    sourceUrl: movie?.sourceUrl ?? null,
    posterUrl: movie?.posterUrl ?? null,
  }));
  const [validation, setValidation] = useState<ReturnType<typeof entryError>>();
  const [edited, setEdited] = useState(false);
  const lookup = useMutation({
    mutationFn: client.findPoster,
    onSuccess: (posterUrl) => {
      if (posterUrl) setDraft((previous) => ({ ...previous, posterUrl }));
    },
  });
  const busy = pending || lookup.isPending;
  const fieldError = validation ?? (edited ? undefined : error);

  function change<Key extends keyof MovieFields>(
    field: Key,
    value: MovieFields[Key],
  ) {
    setDraft((previous) => ({ ...previous, [field]: value }));
    setEdited(true);
    setValidation(undefined);
    if (field === "sourceUrl" || field === "posterUrl") lookup.reset();
  }

  function findPoster() {
    const source = draft.sourceUrl?.trim();
    if (!source || !isMovieUrl(source)) {
      setValidation({
        field: "sourceUrl",
        message: "Enter a public HTTPS movie-page URL.",
      });
      return;
    }
    setEdited(true);
    setValidation(undefined);
    lookup.mutate(source);
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const values = {
      ...draft,
      title: draft.title.trim(),
      description: draft.description?.trim() || null,
      sourceUrl: draft.sourceUrl?.trim() || null,
      posterUrl: draft.posterUrl?.trim() || null,
    };
    const invalid =
      !values.title || [...values.title].length > 160
        ? {
            field: "title" as const,
            message: "Enter a title of 1 to 160 characters.",
          }
        : (["sourceUrl", "posterUrl"] as const)
            .map((field) => {
              const url = values[field];
              return url && !isMovieUrl(url)
                ? { field, message: "Enter a public HTTPS URL." }
                : undefined;
            })
            .find(Boolean);
    setValidation(invalid);
    if (invalid) {
      const input = event.currentTarget.elements.namedItem(invalid.field);
      if (input instanceof HTMLElement) input.focus();
      return;
    }
    setEdited(false);
    onSave(values);
  }

  return (
    <CabinetDialog
      title={movie ? "Edit movie or series" : "Add movie or series"}
      pending={pending}
      onClose={onClose}
    >
      <form className="cabinet-form movie-form" onSubmit={save} noValidate>
        {(["title", "sourceUrl", "posterUrl"] as const).map((field) => (
          <div className="cabinet-field" key={field}>
            <label htmlFor={`${id}-${field}`}>{fields[field]}</label>
            <input
              id={`${id}-${field}`}
              name={field}
              type="text"
              inputMode={field === "title" ? undefined : "url"}
              required={field === "title"}
              disabled={busy}
              value={draft[field] ?? ""}
              aria-invalid={fieldError?.field === field || undefined}
              aria-describedby={
                fieldError?.field === field ? `${id}-error` : undefined
              }
              onChange={(event) => change(field, event.target.value)}
            />
            {field === "sourceUrl" && (
              <div className="cabinet-actions movie-lookup">
                <button
                  type="button"
                  className="cabinet-button"
                  disabled={busy}
                  onClick={findPoster}
                >
                  <Search size={16} aria-hidden="true" />{" "}
                  {lookup.isPending ? "Finding poster…" : "Find poster"}
                </button>
              </div>
            )}
            {field === "sourceUrl" && (lookup.isSuccess || lookup.isError) && (
              <p role="status" className="bookmark-field-hint">
                {lookup.isSuccess && lookup.data
                  ? "Poster found. You can keep or replace the URL."
                  : "No preview found. You can paste a poster URL."}
              </p>
            )}
          </div>
        ))}
        <div className="movie-selects">
          <label className="cabinet-field">
            Type
            <select
              disabled={busy}
              value={draft.kind}
              onChange={(event) =>
                change(
                  "kind",
                  event.target.value === "series" ? "series" : "movie",
                )
              }
            >
              <option value="movie">Movie</option>
              <option value="series">Series</option>
            </select>
          </label>
          <label className="cabinet-field">
            Watch status
            <select
              disabled={busy}
              value={draft.watchStatus}
              onChange={(event) => {
                const status = event.target.value;
                if (
                  status === "planned" ||
                  status === "watching" ||
                  status === "finished"
                )
                  change("watchStatus", status);
              }}
            >
              {Object.entries(watchStatuses).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="cabinet-field">
          Description
          <textarea
            rows={2}
            disabled={busy}
            className="bookmark-description-field"
            value={draft.description ?? ""}
            aria-invalid={fieldError?.field === "description" || undefined}
            aria-describedby={
              fieldError?.field === "description" ? `${id}-error` : undefined
            }
            onChange={(event) => change("description", event.target.value)}
          />
        </label>
        {fieldError && (
          <p className="cabinet-error" role="alert" id={`${id}-error`}>
            {fieldError.message}
          </p>
        )}
        <div className="cabinet-actions cabinet-dialog-actions">
          <button
            type="button"
            className="cabinet-button"
            data-dialog-cancel
            disabled={pending}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="cabinet-button cabinet-button-primary"
            disabled={busy}
          >
            Save entry
          </button>
        </div>
      </form>
    </CabinetDialog>
  );
}
