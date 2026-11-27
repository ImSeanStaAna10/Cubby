import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent } from "react";
import { CabinetDialog } from "../cabinets/CabinetDialog";
import type { Note, NoteFields, entryError } from "./entries-api";

type NoteField = keyof NoteFields;
type FieldErrors = Partial<Record<NoteField, string>>;

function validateNote({ title, description }: NoteFields) {
  const errors: FieldErrors = {};
  if (!title || title.includes("\0") || [...title].length > 160) {
    errors.title = "Enter a title of 1 to 160 characters.";
  }
  if (
    !description.trim() ||
    description.includes("\0") ||
    [...description].length > 2000
  ) {
    errors.description = "Enter a note of 1 to 2,000 characters.";
  }
  return errors;
}

export function NoteEditor({
  note,
  pending,
  error,
  onClose,
  onSave,
  onChange,
}: {
  note?: Note;
  pending: boolean;
  error?: ReturnType<typeof entryError>;
  onClose: () => void;
  onSave: (fields: NoteFields) => void;
  onChange: () => void;
}) {
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  const [draft, setDraft] = useState<NoteFields>({
    title: note?.title ?? "",
    description: note?.description ?? "",
  });
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const errorField =
    error?.field === "title" || error?.field === "description"
      ? error.field
      : undefined;

  useEffect(() => {
    if (!errorField) return;
    const field = form.current?.elements.namedItem(errorField);
    if (field instanceof HTMLElement) field.focus();
  }, [errorField]);

  function change(field: NoteField, value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
    onChange();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const fields = { ...draft, title: draft.title.trim() };
    const errors = validateNote(fields);
    setFieldErrors(errors);
    const firstError = Object.keys(errors)[0];
    if (firstError) {
      const field = event.currentTarget.elements.namedItem(firstError);
      if (field instanceof HTMLElement) field.focus();
      return;
    }
    onSave(fields);
  }

  return (
    <CabinetDialog
      title={note ? "Edit note" : "Add note"}
      pending={pending}
      onClose={onClose}
    >
      <form ref={form} className="cabinet-form" onSubmit={submit} noValidate>
        {(["title", "description"] as const).map((field) => {
          const isTitle = field === "title";
          const fieldId = `${id}-${field}`;
          const message =
            fieldErrors[field] ??
            (errorField === field ? error?.message : undefined);
          const fieldProps = {
            id: fieldId,
            name: field,
            value: draft[field],
            disabled: pending,
            required: true,
            "aria-invalid": message ? true : undefined,
            "aria-describedby": message ? `${fieldId}-error` : undefined,
            onChange: (
              event: FormEvent<HTMLInputElement | HTMLTextAreaElement>,
            ) => change(field, event.currentTarget.value),
          };
          return (
            <div className="cabinet-field" key={field}>
              <label htmlFor={fieldId}>{isTitle ? "Title" : "Note body"}</label>
              {isTitle ? (
                <input {...fieldProps} type="text" />
              ) : (
                <textarea
                  {...fieldProps}
                  rows={6}
                  className="bookmark-description-field"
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
            </div>
          );
        })}
        {error && !errorField && (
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
            {pending ? "Saving…" : "Save note"}
          </button>
        </div>
      </form>
    </CabinetDialog>
  );
}
