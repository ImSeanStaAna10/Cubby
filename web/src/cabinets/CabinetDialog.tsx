import { Check, ImagePlus, X } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import {
  CabinetArtwork,
  cabinetFinishes,
  cabinetIcons,
  cabinetStickerSlots,
  cabinetStickers,
} from "./CabinetArtwork";
import type { CabinetFinish, CabinetStickerPlacement } from "./CabinetArtwork";
import type { CabinetFields } from "./cabinets-api";

type DialogState = { pending: boolean; error?: string; onClose: () => void };

export function CabinetDialog({
  title,
  pending,
  onClose,
  children,
  wide = false,
  sheet = false,
  headerAction,
}: Omit<DialogState, "error"> & {
  title: string;
  children: ReactNode;
  wide?: boolean;
  sheet?: boolean;
  headerAction?: ReactNode;
}) {
  const titleId = useId();
  const ref = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const dialog = ref.current;
    const trigger = document.activeElement;
    dialog?.showModal();
    const firstControl = sheet
      ? dialog?.querySelector<HTMLElement>("[data-dialog-close]")
      : (dialog?.querySelector<HTMLElement>("[data-dialog-initial]") ??
        dialog?.querySelector<HTMLElement>('input[type="text"]') ??
        dialog?.querySelector<HTMLElement>("[data-dialog-cancel]"));
    firstControl?.focus();
    return () => {
      dialog?.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) {
        trigger.focus({ preventScroll: true });
      }
    };
  }, [sheet]);

  return (
    <dialog
      ref={ref}
      className={[
        "cabinet-dialog",
        wide && "cabinet-design-dialog",
        sheet && "cabinet-shelf-sheet",
      ]
        .filter(Boolean)
        .join(" ")}
      aria-labelledby={titleId}
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        if (!pending) onClose();
      }}
    >
      <header className="cabinet-dialog-header">
        <h2 id={titleId}>{title}</h2>
        <button
          type="button"
          className="cabinet-icon-button"
          data-dialog-close
          aria-label="Close dialog"
          disabled={pending}
          onClick={onClose}
        >
          <X size={20} aria-hidden="true" />
        </button>
        {headerAction}
      </header>
      {children}
    </dialog>
  );
}

function DialogActions({
  pending,
  onClose,
  label,
  danger,
}: Omit<DialogState, "error"> & { label: string; danger?: boolean }) {
  return (
    <div className="cabinet-actions cabinet-dialog-actions">
      <button
        className="cabinet-button"
        type="button"
        data-dialog-cancel
        onClick={onClose}
        disabled={pending}
      >
        Cancel
      </button>
      <button
        className={
          danger
            ? "cabinet-button cabinet-button-danger"
            : "cabinet-button cabinet-button-primary"
        }
        type="submit"
        disabled={pending}
      >
        {pending ? "Working…" : label}
      </button>
    </div>
  );
}

function NameField({
  label,
  name,
  setName,
  invalid,
  messageId,
  pending,
}: {
  label: string;
  name: string;
  setName: (name: string) => void;
  invalid: boolean;
  messageId: string;
  pending: boolean;
}) {
  return (
    <label className="cabinet-field">
      <span>{label}</span>
      <input
        type="text"
        value={name}
        onChange={(event) => setName(event.currentTarget.value)}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? messageId : undefined}
        disabled={pending}
      />
    </label>
  );
}

function isValidName(name: string) {
  const trimmed = name.trim();
  return (
    Boolean(trimmed) && !trimmed.includes("\0") && [...trimmed].length <= 80
  );
}

const cabinetColors = [
  { color: "#eb843d", label: "Tangerine" },
  { color: "#e5b549", label: "Honey" },
  { color: "#6f9c76", label: "Sage" },
  { color: "#6aa5ca", label: "Sky blue" },
  { color: "#a989cc", label: "Lilac" },
  { color: "#d58491", label: "Rose" },
];

export function CabinetEditor({
  cabinet,
  photoUrl,
  onSave,
  ...dialog
}: DialogState & {
  cabinet?: CabinetFields;
  photoUrl?: string | null;
  onSave: (fields: CabinetFields) => void;
}) {
  const [name, setName] = useState(cabinet?.name ?? "");
  const [color, setColor] = useState(cabinet?.color ?? cabinetColors[0]!.color);
  const [icon, setIcon] = useState(cabinet?.icon ?? "archive");
  const [finish, setFinish] = useState<CabinetFinish>(
    cabinet?.finish ?? "painted",
  );
  const [stickers, setStickers] = useState<CabinetStickerPlacement[]>(
    cabinet?.stickers ?? [],
  );
  const [invalid, setInvalid] = useState(false);
  const messageId = useId();

  function save(event: FormEvent) {
    event.preventDefault();
    if (dialog.pending) return;
    if (!isValidName(name)) {
      setInvalid(true);
      return;
    }
    onSave({ name: name.trim(), color, icon, finish, stickers });
  }

  return (
    <CabinetDialog
      title={cabinet ? "Edit cabinet" : "Create cabinet"}
      wide
      {...dialog}
    >
      <form className="cabinet-form cabinet-design-form" onSubmit={save}>
        <div className="cabinet-editor-preview">
          <CabinetArtwork
            color={color}
            icon={icon}
            finish={finish}
            stickers={stickers}
            photoUrl={photoUrl}
            variant="preview"
          />
          <p>{name.trim() || "Cabinet preview"}</p>
        </div>
        <div className="cabinet-form cabinet-design-fields">
          <NameField
            label="Cabinet name"
            name={name}
            setName={(value) => {
              setName(value);
              setInvalid(false);
            }}
            invalid={invalid}
            messageId={messageId}
            pending={dialog.pending}
          />
          {invalid && (
            <p className="cabinet-error" id={messageId} role="alert">
              Enter a cabinet name of 1 to 80 characters.
            </p>
          )}
          <fieldset className="cabinet-fieldset" disabled={dialog.pending}>
            <legend>Color</legend>
            <div className="cabinet-options">
              {cabinetColors.map((option) => (
                <label
                  className="cabinet-option cabinet-color-option"
                  key={option.color}
                >
                  <input
                    className="sr-only"
                    type="radio"
                    name="cabinet-color"
                    aria-label={option.label}
                    checked={color === option.color}
                    onChange={() => setColor(option.color)}
                  />
                  <span
                    style={{ backgroundColor: option.color }}
                    aria-hidden="true"
                  >
                    <Check size={17} />
                  </span>
                </label>
              ))}
              <label className="cabinet-custom-color">
                <input
                  type="color"
                  value={color}
                  onChange={(event) => setColor(event.currentTarget.value)}
                />
                <span>Custom color</span>
              </label>
            </div>
          </fieldset>
          <fieldset className="cabinet-fieldset" disabled={dialog.pending}>
            <legend>Icon</legend>
            <div className="cabinet-options">
              {cabinetIcons.map(({ value, label, Icon }) => (
                <label
                  className="cabinet-option cabinet-icon-option"
                  key={value}
                >
                  <input
                    className="sr-only"
                    type="radio"
                    name="cabinet-icon"
                    aria-label={label}
                    checked={icon === value}
                    onChange={() => setIcon(value)}
                  />
                  <span title={label} aria-hidden="true">
                    <Icon size={19} />
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className="cabinet-fieldset" disabled={dialog.pending}>
            <legend>Finish</legend>
            <div className="cabinet-finish-options">
              {cabinetFinishes.map(({ value, label }) => (
                <label className="cabinet-finish-option" key={value}>
                  <input
                    type="radio"
                    className="sr-only"
                    name="cabinet-finish"
                    checked={finish === value}
                    onChange={() => setFinish(value)}
                  />
                  <span>
                    <i data-finish={value} aria-hidden="true" />
                    {label}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className="cabinet-fieldset" disabled={dialog.pending}>
            <legend>Stickers</legend>
            <div className="cabinet-sticker-options">
              {cabinetStickerSlots.map(({ value: slot, label }) => (
                <label className="cabinet-field" key={slot}>
                  <span>{label}</span>
                  <select
                    value={
                      stickers.find((placement) => placement.slot === slot)
                        ?.sticker ?? ""
                    }
                    onChange={(event) => {
                      const value = event.currentTarget.value;
                      const sticker = cabinetStickers.find(
                        (choice) => choice.value === value,
                      )?.value;
                      setStickers((previous) => {
                        const remaining = previous.filter(
                          (placement) => placement.slot !== slot,
                        );
                        return sticker
                          ? [...remaining, { slot, sticker }]
                          : remaining;
                      });
                    }}
                  >
                    <option value="">No sticker</option>
                    {cabinetStickers.map(({ value, label }) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          </fieldset>
          {dialog.error && (
            <p className="cabinet-error" role="alert">
              {dialog.error}
            </p>
          )}
          <DialogActions
            {...dialog}
            label={cabinet ? "Save changes" : "Create cabinet"}
          />
        </div>
      </form>
    </CabinetDialog>
  );
}

const cabinetPhotoTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

export function CabinetPhotoEditor({
  photoUrl,
  onSave,
  ...dialog
}: DialogState & {
  photoUrl: string | null;
  onSave: (file: File | null) => void;
}) {
  const [selected, setSelected] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [validation, setValidation] = useState("");
  const messageId = useId();

  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  const imageUrl = (selected ? preview : null) ?? photoUrl;
  return (
    <CabinetDialog title="Cabinet photo" {...dialog}>
      <form
        className="cabinet-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (selected && !dialog.pending) onSave(selected);
        }}
      >
        <div className="cabinet-photo-preview">
          {imageUrl ? (
            <img src={imageUrl} alt="Cabinet photo preview" />
          ) : (
            <ImagePlus size={34} aria-hidden="true" />
          )}
        </div>
        <label className="cabinet-field">
          <span>Photo</span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            aria-describedby={messageId}
            aria-invalid={Boolean(validation) || undefined}
            disabled={dialog.pending}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (!file) return;
              if (
                !cabinetPhotoTypes.has(file.type) ||
                file.size > 5 * 1024 * 1024 ||
                file.size === 0
              ) {
                setSelected(null);
                setPreview(null);
                setValidation("Choose a JPEG, PNG, or WebP image up to 5 MiB.");
                return;
              }
              setValidation("");
              setSelected(file);
              setPreview(URL.createObjectURL(file));
            }}
          />
        </label>
        {selected && <p className="cabinet-description">{selected.name}</p>}
        <p
          id={messageId}
          className={validation ? "cabinet-error" : "cabinet-description"}
          role={validation ? "alert" : undefined}
        >
          {validation || "JPEG, PNG, or WebP up to 5 MiB."}
        </p>
        {dialog.error && !validation && (
          <p className="cabinet-error" role="alert">
            {dialog.error}
          </p>
        )}
        <div className="cabinet-actions cabinet-dialog-actions">
          {photoUrl && (
            <button
              type="button"
              className="cabinet-button cabinet-button-danger"
              disabled={dialog.pending}
              onClick={() => onSave(null)}
            >
              Remove photo
            </button>
          )}
          <button
            type="button"
            data-dialog-cancel
            className="cabinet-button"
            disabled={dialog.pending}
            onClick={dialog.onClose}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="cabinet-button cabinet-button-primary"
            disabled={!selected || dialog.pending}
          >
            {dialog.pending ? "Working…" : "Save photo"}
          </button>
        </div>
      </form>
    </CabinetDialog>
  );
}

export function ShelfEditor({
  name: initialName,
  onSave,
  ...dialog
}: DialogState & { name?: string; onSave: (name: string) => void }) {
  const [name, setName] = useState(initialName ?? "");
  const [invalid, setInvalid] = useState(false);
  const messageId = useId();
  return (
    <CabinetDialog
      title={initialName === undefined ? "Add shelf" : "Rename shelf"}
      {...dialog}
    >
      <form
        className="cabinet-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (dialog.pending) return;
          if (!isValidName(name)) {
            setInvalid(true);
            return;
          }
          onSave(name.trim());
        }}
      >
        <NameField
          label="Shelf name"
          name={name}
          setName={(value) => {
            setName(value);
            setInvalid(false);
          }}
          invalid={invalid}
          messageId={messageId}
          pending={dialog.pending}
        />
        {invalid && (
          <p className="cabinet-error" id={messageId} role="alert">
            Enter a shelf name of 1 to 80 characters.
          </p>
        )}
        {dialog.error && (
          <p className="cabinet-error" role="alert">
            {dialog.error}
          </p>
        )}
        <DialogActions
          {...dialog}
          label={initialName === undefined ? "Add shelf" : "Save name"}
        />
      </form>
    </CabinetDialog>
  );
}

export function ConfirmCabinetAction({
  title,
  description,
  label,
  onConfirm,
  danger,
  ...dialog
}: DialogState & {
  title: string;
  description: string;
  label: string;
  onConfirm: () => void;
  danger?: boolean;
}) {
  return (
    <CabinetDialog title={title} {...dialog}>
      <form
        className="cabinet-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (!dialog.pending) onConfirm();
        }}
      >
        <p className="cabinet-description">{description}</p>
        {dialog.error && (
          <p className="cabinet-error" role="alert">
            {dialog.error}
          </p>
        )}
        <DialogActions {...dialog} label={label} danger={danger} />
      </form>
    </CabinetDialog>
  );
}
