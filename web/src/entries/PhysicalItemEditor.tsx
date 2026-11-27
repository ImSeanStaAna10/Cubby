import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent } from "react";
import { CabinetDialog } from "../cabinets/CabinetDialog";
import { isItemQuantity } from "./entries-api";
import type {
  entryError,
  PhysicalItem,
  PhysicalItemFields,
} from "./entries-api";

const labels = {
  title: "Title",
  quantity: "Quantity",
  condition: "Condition",
  description: "Description",
} as const;
const fields = ["title", "quantity", "condition", "description"] as const;
type Field = (typeof fields)[number];
type FieldError = ReturnType<typeof entryError>;

export function PhysicalItemEditor({
  item,
  pending,
  error,
  onChange,
  onClose,
  onSave,
}: {
  item?: PhysicalItem;
  pending: boolean;
  error?: FieldError;
  onChange: () => void;
  onClose: () => void;
  onSave: (values: PhysicalItemFields) => void;
}) {
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  const [draft, setDraft] = useState({
    title: item?.title ?? "",
    quantity: String(item?.quantity ?? 1),
    condition: item?.condition ?? "",
    description: item?.description ?? "",
  });
  const [validation, setValidation] = useState<FieldError>();
  const activeError = validation ?? error;
  const errorField = activeError?.field;

  useEffect(() => {
    if (!errorField) return;
    const input = form.current?.elements.namedItem(errorField);
    if (input instanceof HTMLElement) input.focus();
  }, [errorField]);

  function change(field: Field, value: string) {
    setDraft((previous) => ({ ...previous, [field]: value }));
    setValidation(undefined);
    onChange();
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const values = {
      title: draft.title.trim(),
      quantity: Number(draft.quantity.trim()),
      condition: draft.condition.trim(),
      description: draft.description.trim() || null,
    };
    let invalid: FieldError | undefined;
    if (!values.title || [...values.title].length > 160) {
      invalid = {
        field: "title",
        message: "Enter a title of 1 to 160 characters.",
      };
    } else if (
      !/^\d+$/.test(draft.quantity.trim()) ||
      !isItemQuantity(values.quantity)
    ) {
      invalid = {
        field: "quantity",
        message: "Enter a whole quantity from 1 to 2,147,483,647.",
      };
    } else if (!values.condition || [...values.condition].length > 80) {
      invalid = {
        field: "condition",
        message: "Enter a condition of 1 to 80 characters.",
      };
    } else if (values.description && [...values.description].length > 2000) {
      invalid = {
        field: "description",
        message: "Enter a description of up to 2,000 characters.",
      };
    }
    setValidation(invalid);
    if (!invalid) onSave(values);
  }

  return (
    <CabinetDialog
      title={item ? "Edit item" : "Add item"}
      pending={pending}
      onClose={onClose}
    >
      <form ref={form} className="cabinet-form" onSubmit={save} noValidate>
        {fields.map((field) => {
          const fieldId = `${id}-${field}`;
          const message =
            errorField === field ? activeError?.message : undefined;
          const props = {
            id: fieldId,
            name: field,
            value: draft[field],
            disabled: pending,
            required: field !== "description",
            "aria-invalid": Boolean(message) || undefined,
            "aria-describedby": message ? `${fieldId}-error` : undefined,
            onChange: (
              event: FormEvent<HTMLInputElement | HTMLTextAreaElement>,
            ) => change(field, event.currentTarget.value),
          };
          return (
            <div className="cabinet-field" key={field}>
              <label htmlFor={fieldId}>{labels[field]}</label>
              {field === "description" ? (
                <textarea
                  {...props}
                  rows={2}
                  className="bookmark-description-field"
                />
              ) : (
                <input
                  {...props}
                  type="text"
                  inputMode={field === "quantity" ? "numeric" : undefined}
                />
              )}
              {message && (
                <p
                  id={`${fieldId}-error`}
                  className="cabinet-error"
                  role="alert"
                >
                  {message}
                </p>
              )}
            </div>
          );
        })}
        {activeError && !errorField && (
          <p className="cabinet-error" role="alert">
            {activeError.message}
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
            disabled={pending}
          >
            {pending ? "Saving…" : "Save item"}
          </button>
        </div>
      </form>
    </CabinetDialog>
  );
}
