import { Camera, ImagePlus } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent } from "react";
import { CabinetDialog } from "../cabinets/CabinetDialog";
import { ImageAnalysis } from "./ImageAnalysis";
import { smartAddEnabled } from "../smart-add-config";
import type { ApplyImageSuggestion } from "./ImageAnalysis";
import type { entryError, imagesApi } from "./entries-api";
import type { ImageDraft, ImageEntry, ImageFields } from "./entries-api";

const imageTypes = "image/jpeg,image/png,image/webp";
const maxDescriptionLength = 2000;

function readTags(text: string) {
  return text
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
}

export function ImageEntryEditor({
  item,
  pending,
  error,
  analyze,
  onChange,
  onClose,
  onCreate,
  onUpdate,
}: {
  item?: ImageEntry;
  pending: boolean;
  error?: ReturnType<typeof entryError>;
  analyze: ReturnType<typeof imagesApi>["analyze"];
  onChange: () => void;
  onClose: () => void;
  onCreate: (draft: ImageDraft) => void;
  onUpdate: (fields: ImageFields) => void;
}) {
  const id = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const chooseButton = useRef<HTMLButtonElement>(null);
  const labels = useRef<HTMLDetailsElement>(null);
  const [selection, setSelection] = useState<{ file: File; url: string }>();
  const [fileError, setFileError] = useState("");
  const [previewReady, setPreviewReady] = useState(false);
  const [title, setTitle] = useState(item?.title ?? "");
  const [description, setDescription] = useState(item?.description ?? "");
  const [category, setCategory] = useState("");
  const [tags, setTags] = useState("");

  useEffect(() => {
    if (selection) return () => URL.revokeObjectURL(selection.url);
  }, [selection]);

  function choose(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    onChange();
    setSelection(undefined);
    setPreviewReady(false);
    if (file.size > 5 * 1024 * 1024) {
      setFileError("Choose an image that is 5 MiB or smaller.");
    } else if (!imageTypes.split(",").includes(file.type)) {
      setFileError("Choose a JPEG, PNG, or WebP image.");
    } else {
      setFileError("");
      setSelection({ file, url: URL.createObjectURL(file) });
    }
  }

  const applySuggestion: ApplyImageSuggestion = (field, text) => {
    switch (field) {
      case "title":
        setTitle(text);
        break;
      case "category":
        setCategory(text);
        if (labels.current) labels.current.open = true;
        break;
      case "tags": {
        const existing = readTags(tags);
        const used = new Set(existing.map((tag) => tag.toLocaleLowerCase()));
        for (const tag of readTags(text)) {
          if ([...tag].length > 40)
            return "Shorten each suggested tag to 40 characters or less.";
          const key = tag.toLocaleLowerCase();
          if (used.has(key)) continue;
          existing.push(tag);
          used.add(key);
        }
        if (existing.length > 12)
          return "Keep up to 12 tags. Remove some before adding these.";
        setTags(existing.join(", "));
        if (labels.current) labels.current.open = true;
        break;
      }
      case "summary":
      case "extractedText": {
        const next = description.trim() ? `${description}\n\n${text}` : text;
        if (next.length > maxDescriptionLength) {
          return "Shorten this suggestion or your description to fit 2,000 characters.";
        }
        setDescription(next);
        break;
      }
    }
    onChange();
  };

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const fields = {
      title: title.trim(),
      description: description.trim() || null,
    };
    if (item) onUpdate(fields);
    else if (selection && previewReady) {
      onCreate({
        ...fields,
        file: selection.file,
        category: category.trim() || null,
        tags: readTags(tags),
      });
    } else if (!selection) {
      setFileError("Choose an image before saving.");
      chooseButton.current?.focus();
    }
  }

  return (
    <CabinetDialog
      title={item ? "Edit image entry" : "Add an image"}
      pending={pending}
      onClose={onClose}
      wide={!item}
    >
      <form
        className="cabinet-form entry-image-editor"
        data-new={!item}
        onSubmit={submit}
      >
        {!item && (
          <div className="entry-image-picker">
            {selection && (
              <figure className="entry-image-frame">
                <img
                  key={selection.url}
                  src={selection.url}
                  alt="Selected image preview"
                  onLoad={() => setPreviewReady(true)}
                  onError={() => {
                    setSelection(undefined);
                    setPreviewReady(false);
                    setFileError(
                      "This image could not be opened. Choose another file.",
                    );
                  }}
                />
                <figcaption>{selection.file.name}</figcaption>
              </figure>
            )}
            <div className="cabinet-actions">
              <button
                ref={chooseButton}
                data-dialog-initial
                type="button"
                className={selection ? "cabinet-button" : "entry-image-empty"}
                disabled={pending}
                aria-describedby={`${id}-formats`}
                onClick={() => fileInput.current?.click()}
              >
                <ImagePlus size={selection ? 17 : 29} aria-hidden="true" />{" "}
                {selection ? "Choose another image" : "Choose image"}
              </button>
              <button
                type="button"
                className="cabinet-button entry-image-camera"
                disabled={pending}
                onClick={() => cameraInput.current?.click()}
              >
                <Camera size={17} aria-hidden="true" /> Take photo
              </button>
            </div>
            <input
              ref={fileInput}
              type="file"
              accept={imageTypes}
              aria-label="Image file"
              hidden
              onChange={(event) => choose(event.currentTarget)}
            />
            <input
              ref={cameraInput}
              type="file"
              accept={imageTypes}
              capture="environment"
              aria-label="Camera image"
              hidden
              onChange={(event) => choose(event.currentTarget)}
            />
            <p id={`${id}-formats`} className="cabinet-description">
              JPEG, PNG, or WebP · up to 5 MiB
            </p>
            {fileError && (
              <p className="cabinet-error" role="alert">
                {fileError}
              </p>
            )}
          </div>
        )}
        <div className="entry-image-details">
          {smartAddEnabled && !item && selection && previewReady && (
            <ImageAnalysis
              key={selection.url}
              file={selection.file}
              analyze={analyze}
              pending={pending}
              onApply={applySuggestion}
            />
          )}
          <label className="cabinet-field">
            Title
            <input
              type="text"
              value={title}
              required
              maxLength={160}
              disabled={pending}
              aria-invalid={error?.field === "title" || undefined}
              onChange={(event) => {
                setTitle(event.target.value);
                onChange();
              }}
            />
          </label>
          <label className="cabinet-field">
            <span className="entry-image-field-caption">
              Description <small>Optional</small>
            </span>
            <textarea
              rows={3}
              value={description}
              maxLength={maxDescriptionLength}
              disabled={pending}
              aria-invalid={error?.field === "description" || undefined}
              onChange={(event) => {
                setDescription(event.target.value);
                onChange();
              }}
            />
          </label>
          {!item && (
            <details
              ref={labels}
              open={
                error?.field === "category" ||
                error?.field === "tags" ||
                undefined
              }
              className="entry-image-labels"
            >
              <summary>Category and tags</summary>
              <label className="cabinet-field">
                Category
                <input
                  value={category}
                  maxLength={40}
                  disabled={pending}
                  aria-invalid={error?.field === "category" || undefined}
                  onChange={(event) => {
                    setCategory(event.target.value);
                    onChange();
                  }}
                />
              </label>
              <label className="cabinet-field">
                Tags
                <input
                  value={tags}
                  maxLength={520}
                  disabled={pending}
                  aria-describedby={`${id}-tags`}
                  aria-invalid={error?.field === "tags" || undefined}
                  onChange={(event) => {
                    setTags(event.target.value);
                    onChange();
                  }}
                />
              </label>
              <p id={`${id}-tags`} className="bookmark-field-hint">
                Separate up to 12 tags with commas.
              </p>
            </details>
          )}
        </div>
        <footer className="entry-image-actions">
          {error && (
            <p className="cabinet-error" role="alert">
              {error.message}
            </p>
          )}
          <div className="cabinet-actions">
            <button
              className="cabinet-button"
              type="button"
              disabled={pending}
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              className="cabinet-button cabinet-button-primary"
              type="submit"
              disabled={pending || (!!selection && !previewReady)}
            >
              {pending ? "Saving…" : item ? "Save changes" : "Save image"}
            </button>
          </div>
        </footer>
      </form>
    </CabinetDialog>
  );
}
