import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent } from "react";
import { CabinetDialog } from "../cabinets/CabinetDialog";
import { readShelfLink } from "../cabinets/shelf-link";
import type { Bookmark, BookmarkFields, bookmarkError } from "./bookmarks-api";

type Field = keyof BookmarkFields;
type FieldErrors = Partial<Record<Field, string>>;

function validate({ title, url, description }: BookmarkFields) {
  const errors: FieldErrors = {};
  if (!title || title.includes("\0") || [...title].length > 160) {
    errors.title = "Enter a title of 1 to 160 characters.";
  }
  const link = readShelfLink(url);
  if (!link || url.length > 2048 || link.href.length > 2048) {
    errors.url = "Enter a complete HTTP or HTTPS URL.";
  }
  if (
    description &&
    (description.includes("\0") || [...description].length > 2000)
  ) {
    errors.description = "Enter a description of up to 2,000 characters.";
  }
  return errors;
}

export function BookmarkEditor({
  bookmark,
  pending,
  error,
  onClose,
  onSave,
  onChange,
}: {
  bookmark?: Bookmark;
  pending: boolean;
  error?: ReturnType<typeof bookmarkError>;
  onClose: () => void;
  onSave: (fields: BookmarkFields) => void;
  onChange: () => void;
}) {
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  const [draft, setDraft] = useState({
    title: bookmark?.title ?? "",
    url: bookmark?.url ?? "",
    description: bookmark?.description ?? "",
  });
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  useEffect(() => {
    if (error?.field) {
      const field = form.current?.elements.namedItem(error.field);
      if (field instanceof HTMLElement) field.focus();
    }
  }, [error?.field]);

  function change(field: Field, value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
    onChange();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const fields = {
      title: draft.title.trim(),
      url: draft.url,
      description: draft.description.trim() || null,
    };
    const errors = validate(fields);
    setFieldErrors(errors);
    const firstError = Object.keys(errors)[0];
    if (firstError) {
      const field = event.currentTarget.elements.namedItem(firstError);
      if (field instanceof HTMLElement) field.focus();
      return;
    }
    onSave(fields);
  }

  function fieldMessage(field: Field) {
    return (
      fieldErrors[field] ?? (error?.field === field ? error.message : undefined)
    );
  }

  return (
    <CabinetDialog
      title={bookmark ? "Edit link" : "Add link"}
      pending={pending}
      onClose={onClose}
    >
      <form ref={form} className="cabinet-form" onSubmit={submit} noValidate>
        {(["title", "url", "description"] as const).map((field) => {
          const fieldId = `${id}-${field}`;
          const message = fieldMessage(field);
          const fieldProps = {
            id: fieldId,
            name: field,
            value: draft[field],
            disabled: pending,
            "aria-invalid": message ? true : undefined,
            "aria-describedby": message
              ? `${fieldId}-error`
              : field === "url"
                ? `${fieldId}-hint`
                : undefined,
          };
          return (
            <div className="cabinet-field" key={field}>
              <label htmlFor={fieldId}>
                {field === "url"
                  ? "URL"
                  : field === "title"
                    ? "Title"
                    : "Description"}
              </label>
              {field === "description" ? (
                <textarea
                  {...fieldProps}
                  rows={3}
                  className="bookmark-description-field"
                  onChange={(event) => change(field, event.currentTarget.value)}
                />
              ) : (
                <input
                  {...fieldProps}
                  type="text"
                  required
                  inputMode={field === "url" ? "url" : undefined}
                  autoCapitalize={field === "url" ? "none" : undefined}
                  spellCheck={field === "url" ? false : undefined}
                  onChange={(event) => change(field, event.currentTarget.value)}
                />
              )}
              {message && (
                <p
                  className="cabinet-error"
                  id={`${fieldId}-error`}
                  role="alert"
                >
                  {message}
                </p>
              )}
              {field === "url" && !message && (
                <p className="bookmark-field-hint" id={`${fieldId}-hint`}>
                  Paste a complete HTTP or HTTPS URL.
                </p>
              )}
            </div>
          );
        })}
        {error && !error.field && (
          <p className="cabinet-error" role="alert">
            {error.message}
          </p>
        )}
        <div className="cabinet-actions cabinet-dialog-actions">
          <button
            type="button"
            className="cabinet-button"
            data-dialog-cancel
            onClick={onClose}
            disabled={pending}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="cabinet-button cabinet-button-primary"
            disabled={pending}
          >
            {pending ? "Saving…" : "Save link"}
          </button>
        </div>
      </form>
    </CabinetDialog>
  );
}
