import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Paperclip, RotateCcw, Send, X } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { DragEvent } from "react";
import cubbyLogo from "../assets/cubby-logo.png";
import { useAuth } from "../auth/session-context";
import { useEntryOrganization } from "../entries/use-entries";
import { cubbyApi, cubbyError } from "./cubby-api";
import type { BotChange, BotReply } from "./cubby-api";
import { CubbyReview } from "./CubbyReview";
import "./cubby-chat.css";

const maxImageBytes = 5 * 1024 * 1024;
const imageTypes = ["image/jpeg", "image/png", "image/webp"];
const examples = [
  ["Save a link", "Save https://example.com as a bookmark."],
  ["Find an entry", "Hanapin ang Woodworking sa cabinets ko."],
  ["Move an entry", "Ilipat ang Woodworking sa Workshop cabinet, Ideas shelf."],
] as const;

type Turn = {
  id: number;
  message: string;
  file: File | null;
  reply: BotReply;
};

type ClosedTurn = { id: number; message: string; result: string };

function actionMessage(change: BotChange) {
  if (change.action === "draft")
    return `Saved “${change.fields.title}” to ${change.shelf.name}.`;
  if (change.action === "move")
    return `Moved “${change.entry.title}” to ${change.shelf.name}.`;
  if (change.action === "rename") return `Renamed to “${change.title}”.`;
  if (change.action === "trash")
    return `Moved “${change.entry.title}” to Trash.`;
  if (change.action === "restore") return `Restored “${change.entry.title}”.`;
  return `Updated labels for “${change.entry.title}”.`;
}

function Attachment({
  file,
  onRemove,
  disabled,
}: {
  file: File;
  onRemove?: () => void;
  disabled?: boolean;
}) {
  const preview = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    if (preview.current) {
      preview.current.hidden = false;
      preview.current.src = url;
    }
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return (
    <div className="cubby-attachment">
      <span className="cubby-thumbnail">
        <ImagePlus size={17} aria-hidden="true" />
        <img
          ref={preview}
          alt=""
          width={35}
          height={35}
          onError={(event) => {
            event.currentTarget.hidden = true;
          }}
        />
      </span>
      <span>{file.name}</span>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          disabled={disabled}
          aria-label="Remove attached image"
        >
          <X size={16} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export function CubbyChat({
  open,
  onClose,
}: {
  open: boolean;
  onClose: (restoreFocus?: boolean) => void;
}) {
  const id = useId();
  const { session } = useAuth();
  if (!session) throw new Error("Cubby Bot requires a signed-in account.");
  const client = cubbyApi(session.access_token);
  const { scopeKey } = useEntryOrganization();
  const cache = useQueryClient();
  const dialog = useRef<HTMLDialogElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const upload = useRef<HTMLInputElement>(null);
  const replyStart = useRef<HTMLDivElement>(null);
  const activeRequest = useRef<AbortController>(null);
  const nextTurnId = useRef(0);
  const dragDepth = useRef(0);
  const [message, setMessage] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [turn, setTurn] = useState<Turn | null>(null);
  const [history, setHistory] = useState<ClosedTurn[]>([]);
  const [notice, setNotice] = useState("");
  const [attachmentError, setAttachmentError] = useState("");
  const [dragging, setDragging] = useState(false);

  const planning = useMutation({
    mutationFn: ({
      input,
      image,
      signal,
    }: {
      input: string;
      image: File | null;
      signal: AbortSignal;
    }) => client.plan(input, image, signal),
    retry: false,
    gcTime: 0,
    onSuccess: (reply, request) => {
      setTurn({
        id: ++nextTurnId.current,
        message: request.input,
        file: request.image,
        reply,
      });
      setMessage("");
      setFile(null);
    },
    onSettled: () => {
      activeRequest.current = null;
    },
  });
  const applying = useMutation({
    mutationFn: client.apply,
    retry: false,
    gcTime: 0,
    onSuccess: (_result, change) => {
      const updated = actionMessage(change);
      if (turn) {
        const closed = {
          id: turn.id,
          message: turn.message || turn.file?.name || "",
          result: updated,
        };
        setHistory((previous) => [...previous, closed].slice(-5));
      }
      setNotice(updated);
      setTurn(null);
      void cache.invalidateQueries({ queryKey: scopeKey });
      if (dialog.current?.open) composer.current?.focus();
    },
  });
  const pending = planning.isPending || applying.isPending;
  useEffect(() => () => activeRequest.current?.abort(), []);

  useLayoutEffect(() => {
    const element = dialog.current;
    if (open && !element?.open) {
      element?.showModal();
      composer.current?.focus();
    } else if (!open && element?.open) {
      element.close();
    }
  }, [open]);

  useLayoutEffect(() => {
    if (open && turn) replyStart.current?.scrollIntoView({ block: "nearest" });
  }, [open, turn]);

  function attach(files: FileList) {
    const image = files[0];
    if (!image) return;
    if (
      files.length > 1 ||
      !imageTypes.includes(image.type) ||
      image.size > maxImageBytes ||
      image.size === 0
    ) {
      setAttachmentError("Choose one JPEG, PNG, or WebP image up to 5 MiB.");
      return;
    }
    setAttachmentError("");
    setFile(image);
  }

  function drop(event: DragEvent) {
    event.preventDefault();
    dragDepth.current = 0;
    setDragging(false);
    if (pending) return;
    if (event.dataTransfer.files.length) {
      attach(event.dataTransfer.files);
    } else {
      const text = event.dataTransfer.getData("text/plain").trim();
      if (text)
        setMessage((previous) =>
          [previous, text].filter(Boolean).join("\n").slice(0, 2000),
        );
    }
    composer.current?.focus();
  }

  function send() {
    const text = message.trim();
    if (pending || activeRequest.current || (!text && !file)) return;
    const isFollowUp = turn?.reply.plan?.action === "clarify" && !file;
    const input =
      isFollowUp && turn
        ? `${turn.message.slice(0, 1000)}\nClarification: ${text.slice(0, 980)}`
        : text;
    const controller = new AbortController();
    activeRequest.current = controller;
    setAttachmentError("");
    setNotice("");
    applying.reset();
    planning.mutate({
      input,
      image: file ?? (isFollowUp ? (turn?.file ?? null) : null),
      signal: controller.signal,
    });
  }

  function clear() {
    setMessage("");
    setFile(null);
    setTurn(null);
    setHistory([]);
    setNotice("");
    setAttachmentError("");
    planning.reset();
    applying.reset();
    composer.current?.focus();
  }

  return (
    <dialog
      ref={dialog}
      className="cubby-chat"
      aria-labelledby={`${id}-title`}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onDragEnter={(event) => {
        event.preventDefault();
        dragDepth.current += 1;
        if (!pending) setDragging(true);
      }}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={(event) => {
        event.preventDefault();
        dragDepth.current = Math.max(0, dragDepth.current - 1);
        if (dragDepth.current === 0) setDragging(false);
      }}
      onDrop={drop}
    >
      <header className="cubby-chat-header">
        <img src={cubbyLogo} alt="" width={96} height={96} />
        <div>
          <h2 id={`${id}-title`}>Cubby Bot</h2>
          <p>Your cabinet helper</p>
        </div>
        <button
          type="button"
          aria-label="New chat"
          title="New chat"
          onClick={clear}
          disabled={pending}
        >
          <RotateCcw size={19} aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Close Cubby Bot"
          onClick={() => onClose()}
        >
          <X size={21} aria-hidden="true" />
        </button>
      </header>
      <div className="cubby-thread">
        {history.length > 0 && (
          <ol className="cubby-history" aria-label="Completed requests">
            {history.map((item) => (
              <li key={item.id}>
                <p className="cubby-user-message">{item.message}</p>
                <p className="cubby-history-reply">
                  <img src={cubbyLogo} width={23} height={23} alt="" />
                  {item.result}
                </p>
              </li>
            ))}
          </ol>
        )}
        {!turn && history.length === 0 && (
          <div className="cubby-intro">
            <img src={cubbyLogo} alt="" width={96} height={96} />
            <div>
              <h3>What can I help you sort?</h3>
              <p>
                Drop an image, paste a link, or tell me what to find or
                organize.
              </p>
              <div className="cubby-examples">
                {examples.map(([label, example]) => (
                  <button
                    key={label}
                    className="cubby-quiet"
                    type="button"
                    disabled={pending}
                    onClick={() => {
                      setMessage(example);
                      composer.current?.focus();
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
        {turn && (
          <>
            <div className="cubby-user-message">
              {turn.message && <p>{turn.message}</p>}
              {turn.file && <Attachment key={turn.id} file={turn.file} />}
            </div>
            <div ref={replyStart} className="cubby-reply">
              <CubbyReview
                key={turn.id}
                reply={turn.reply}
                file={turn.file}
                client={client}
                scope={scopeKey}
                pending={pending}
                onApply={(change) => applying.mutate(change)}
                onNavigate={() => onClose(false)}
              />
              {applying.isError && (
                <p className="cubby-error" role="alert">
                  {cubbyError(
                    applying.error,
                    "Couldn’t apply the change. Your draft is still here.",
                  )}
                </p>
              )}
            </div>
          </>
        )}
      </div>
      <form
        className="cubby-composer"
        onSubmit={(event) => {
          event.preventDefault();
          send();
        }}
      >
        <span
          className="cubby-status"
          data-complete={Boolean(notice) && !pending ? true : undefined}
          role="status"
        >
          {planning.isPending
            ? "Cubby is thinking…"
            : applying.isPending
              ? "Applying your change…"
              : notice}
        </span>
        {planning.isError && (
          <p className="cubby-error" role="alert">
            {cubbyError(
              planning.error,
              "Cubby couldn’t respond. Try sending again.",
            )}
          </p>
        )}
        {attachmentError && (
          <p className="cubby-error" role="alert">
            {attachmentError}
          </p>
        )}
        {file && (
          <Attachment
            key={file.name}
            file={file}
            disabled={pending}
            onRemove={() => {
              setFile(null);
              setAttachmentError("");
            }}
          />
        )}
        <label className="cubby-composer-label" htmlFor={`${id}-message`}>
          Message Cubby
        </label>
        <textarea
          ref={composer}
          id={`${id}-message`}
          maxLength={2000}
          rows={2}
          value={message}
          readOnly={pending}
          onChange={(event) => setMessage(event.target.value)}
          onPaste={(event) => {
            if (!pending && event.clipboardData.files.length > 0) {
              event.preventDefault();
              attach(event.clipboardData.files);
            }
          }}
          placeholder={
            turn?.reply.plan?.action === "clarify"
              ? "Reply to Cubby…"
              : "Try “Hanapin yung woodworking notes ko”"
          }
          aria-describedby={`${id}-disclosure`}
        />
        <div className="cubby-composer-actions">
          <input
            ref={upload}
            type="file"
            accept={imageTypes.join(",")}
            hidden
            onChange={(event) => {
              if (event.currentTarget.files) attach(event.currentTarget.files);
              event.currentTarget.value = "";
            }}
          />
          <button
            type="button"
            className="cubby-quiet"
            onClick={() => upload.current?.click()}
            disabled={pending}
          >
            <Paperclip size={17} aria-hidden="true" /> Attach image
          </button>
          <button
            type="submit"
            className="cubby-primary"
            disabled={pending || (!message.trim() && !file)}
          >
            <Send size={16} aria-hidden="true" /> Send
          </button>
        </div>
        <p id={`${id}-disclosure`} className="cubby-disclosure">
          Google Gemini processes your message and image. Use samples without
          personal or confidential information.
        </p>
      </form>
      {dragging && (
        <div className="cubby-drop" aria-hidden="true">
          <ImagePlus size={34} /> Drop it here for Cubby
        </div>
      )}
    </dialog>
  );
}
