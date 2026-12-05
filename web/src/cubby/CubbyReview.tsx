import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, FolderOpen } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { cabinetEntryLink } from "../cabinets/cabinet-entry-link";
import {
  useCabinetAccess,
  useCabinetList,
  useCabinetShelves,
} from "../cabinets/use-cabinets";
import { maxItemQuantity, watchStatuses } from "../entries/entries-api";
import type { EntryType } from "../entries/entries-api";
import { checkedLabels, entryNames } from "./cubby-api";
import type {
  BotChange,
  BotReply,
  CubbyEntry,
  CubbyPlan,
  CubbyShelf,
  DraftFields,
  Labels,
  cubbyApi,
} from "./cubby-api";

const actionLabels = {
  draft: "Save entry",
  move: "Move entry",
  rename: "Rename entry",
  label: "Apply labels",
  trash: "Move to Trash",
  restore: "Restore entry",
} as const;

type ReviewProps = {
  reply: BotReply;
  file: File | null;
  client: ReturnType<typeof cubbyApi>;
  scope: readonly unknown[];
  pending: boolean;
  onApply: (change: BotChange) => void;
  onNavigate: () => void;
};

function shelfName(shelf: CubbyShelf) {
  return `${shelf.cabinet.name} / ${shelf.name}`;
}

function entryLink(entry: CubbyEntry) {
  return cabinetEntryLink({
    cabinetId: entry.shelf.cabinet.id,
    shelfId: entry.shelf.id,
    id: entry.id,
    type: entry.type,
  });
}

function BrowseShelves({
  onChoose,
}: {
  onChoose: (shelf: CubbyShelf) => void;
}) {
  const cabinets = useCabinetList("active");
  const access = useCabinetAccess();
  const [cabinetId, setCabinetId] = useState("");
  const all = cabinets.data?.pages.flatMap(({ items }) => items) ?? [];
  const cabinet = all.find(({ id }) => id === cabinetId);
  const shelves = useCabinetShelves(access, cabinetId, Boolean(cabinet));
  return (
    <div className="cubby-browse">
      <label>
        Cabinet
        <select
          value={cabinetId}
          onChange={(event) => setCabinetId(event.target.value)}
        >
          <option value="">Choose a cabinet</option>
          {all.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      {cabinets.isPending && <p role="status">Loading cabinets…</p>}
      {cabinets.isSuccess && all.length === 0 && (
        <p>Create a cabinet and shelf first.</p>
      )}
      {cabinets.isError && (
        <button
          type="button"
          className="cubby-quiet"
          onClick={() => void cabinets.refetch()}
        >
          Retry cabinets
        </button>
      )}
      {cabinets.hasNextPage && (
        <button
          type="button"
          className="cubby-quiet"
          disabled={cabinets.isFetchingNextPage}
          onClick={() => void cabinets.fetchNextPage()}
        >
          {cabinets.isFetchingNextPage ? "Loading…" : "More cabinets"}
        </button>
      )}
      {cabinet && (
        <label>
          Shelf in {cabinet.name}
          <select
            value=""
            disabled={!shelves.data?.length}
            onChange={(event) => {
              const shelf = shelves.data?.find(
                ({ id }) => id === event.target.value,
              );
              if (shelf) onChoose({ id: shelf.id, name: shelf.name, cabinet });
            }}
          >
            <option value="">
              {shelves.isPending
                ? "Loading shelves…"
                : shelves.data?.length
                  ? "Choose a shelf"
                  : "No shelves available"}
            </option>
            {shelves.data?.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
      )}
      {cabinet && shelves.isError && (
        <button
          type="button"
          className="cubby-quiet"
          onClick={() => void shelves.refetch()}
        >
          Retry shelves
        </button>
      )}
    </div>
  );
}

function Destination({
  matches,
  value,
  onChange,
}: {
  matches: CubbyShelf[];
  value: CubbyShelf | undefined;
  onChange: (shelf: CubbyShelf | undefined) => void;
}) {
  const [browse, setBrowse] = useState(false);
  const options =
    value && !matches.some(({ id }) => id === value.id)
      ? [...matches, value]
      : matches;
  return (
    <div className="cubby-destination">
      <label>
        Destination shelf
        <select
          value={value?.id ?? ""}
          onChange={(event) =>
            onChange(options.find(({ id }) => id === event.target.value))
          }
        >
          <option value="">Choose a destination</option>
          {options.map((shelf) => (
            <option value={shelf.id} key={shelf.id}>
              {shelfName(shelf)}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        className="cubby-quiet"
        aria-expanded={browse}
        onClick={() => setBrowse(!browse)}
      >
        <FolderOpen size={16} aria-hidden="true" />{" "}
        {browse ? "Hide shelves" : "Browse shelves"}
      </button>
      {browse && (
        <BrowseShelves
          onChoose={(shelf) => {
            onChange(shelf);
            setBrowse(false);
          }}
        />
      )}
    </div>
  );
}

function LabelFields({
  category,
  tags,
  onCategory,
  onTags,
}: {
  category: string;
  tags: string;
  onCategory: (value: string) => void;
  onTags: (value: string) => void;
}) {
  return (
    <>
      <label>
        Category
        <input
          maxLength={40}
          value={category}
          onChange={(event) => onCategory(event.target.value)}
        />
      </label>
      <label>
        Tags <small>Separate with commas</small>
        <input
          maxLength={530}
          value={tags}
          onChange={(event) => onTags(event.target.value)}
        />
      </label>
    </>
  );
}

function DraftEditor({
  plan,
  file,
  matches,
  pending,
  onApply,
}: {
  plan: CubbyPlan;
  file: File | null;
  matches: CubbyShelf[];
  pending: boolean;
  onApply: ReviewProps["onApply"];
}) {
  const [shelf, setShelf] = useState(
    matches.length === 1 ? matches[0] : undefined,
  );
  const [fields, setFields] = useState<DraftFields>({
    type: plan.entryType ?? (file ? "image" : "note"),
    title: plan.title ?? "",
    description: plan.description ?? "",
    url: plan.url ?? "",
    quantity: plan.quantity?.toString() ?? "",
    condition: plan.condition ?? "",
    kind: plan.kind ?? "movie",
    watchStatus: plan.watchStatus ?? "planned",
  });
  const [category, setCategory] = useState(plan.category ?? "");
  const [tags, setTags] = useState(plan.tags.join(", "));
  const [error, setError] = useState("");
  function update<K extends keyof DraftFields>(
    field: K,
    value: DraftFields[K],
  ) {
    setFields((current) => ({ ...current, [field]: value }));
  }
  const type = fields.type;
  return (
    <form
      className="cubby-review"
      onSubmit={(event) => {
        event.preventDefault();
        if (!shelf || (type === "image" && !file)) return;
        try {
          const labels = checkedLabels(category, tags);
          setError("");
          onApply({ action: "draft", fields, shelf, labels, file });
        } catch (reason) {
          setError((reason as Error).message);
        }
      }}
    >
      <h3>Review your draft</h3>
      <fieldset disabled={pending}>
        <label>
          Entry type
          <select
            value={type}
            onChange={(event) =>
              update("type", event.target.value as EntryType)
            }
          >
            {Object.entries(entryNames).map(([value, name]) => (
              <option
                key={value}
                value={value}
                disabled={value === "image" && !file}
              >
                {name}
              </option>
            ))}
          </select>
        </label>
        {type === "image" && (
          <p>
            {file ? file.name : "Resend your request with the image attached."}
          </p>
        )}
        <label>
          Title
          <input
            required
            maxLength={160}
            value={fields.title}
            onChange={(event) => update("title", event.target.value)}
          />
        </label>
        <label>
          {type === "note" ? "Note text" : "Description"}
          <textarea
            required={type === "note"}
            maxLength={2000}
            rows={3}
            value={fields.description}
            onChange={(event) => update("description", event.target.value)}
          />
        </label>
        {(type === "bookmark" || type === "movie") && (
          <label>
            Link
            <input
              type="url"
              required={type === "bookmark"}
              maxLength={2048}
              value={fields.url}
              onChange={(event) => update("url", event.target.value)}
            />
          </label>
        )}
        {type === "physical_item" && (
          <div className="cubby-pair">
            <label>
              Quantity
              <input
                required
                type="number"
                min={1}
                max={maxItemQuantity}
                value={fields.quantity}
                onChange={(event) => update("quantity", event.target.value)}
              />
            </label>
            <label>
              Condition
              <input
                required
                maxLength={80}
                value={fields.condition}
                onChange={(event) => update("condition", event.target.value)}
              />
            </label>
          </div>
        )}
        {type === "movie" && (
          <div className="cubby-pair">
            <label>
              Format
              <select
                value={fields.kind}
                onChange={(event) =>
                  update("kind", event.target.value as DraftFields["kind"])
                }
              >
                <option value="movie">Movie</option>
                <option value="series">Series</option>
              </select>
            </label>
            <label>
              Watch status
              <select
                value={fields.watchStatus}
                onChange={(event) =>
                  update(
                    "watchStatus",
                    event.target.value as DraftFields["watchStatus"],
                  )
                }
              >
                {Object.entries(watchStatuses).map(([key, name]) => (
                  <option key={key} value={key}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
        <LabelFields
          category={category}
          tags={tags}
          onCategory={setCategory}
          onTags={setTags}
        />
        <Destination matches={matches} value={shelf} onChange={setShelf} />
      </fieldset>
      {error && (
        <p className="cubby-error" role="alert">
          {error}
        </p>
      )}
      <button
        type="submit"
        className="cubby-primary"
        disabled={pending || !shelf || (type === "image" && !file)}
      >
        {pending ? "Saving…" : "Save entry"}
      </button>
    </form>
  );
}

function ConfirmLabels({
  plan,
  current,
  entry,
  pending,
  onApply,
}: {
  plan: CubbyPlan;
  current: Labels;
  entry: CubbyEntry;
  pending: boolean;
  onApply: ReviewProps["onApply"];
}) {
  const [category, setCategory] = useState(
    plan.category ?? current.category ?? "",
  );
  const [tags, setTags] = useState(
    [...new Set([...current.tags, ...plan.tags])].join(", "),
  );
  const [error, setError] = useState("");
  return (
    <form
      className="cubby-review-form"
      onSubmit={(event) => {
        event.preventDefault();
        try {
          const labels = checkedLabels(category, tags);
          setError("");
          onApply({ action: "label", entry, labels });
        } catch (reason) {
          setError((reason as Error).message);
        }
      }}
    >
      <fieldset disabled={pending}>
        <LabelFields
          category={category}
          tags={tags}
          onCategory={setCategory}
          onTags={setTags}
        />
      </fieldset>
      {error && (
        <p className="cubby-error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="cubby-primary" disabled={pending}>
        {pending ? "Applying…" : "Apply labels"}
      </button>
    </form>
  );
}

function LoadLabels({
  entry,
  plan,
  client,
  scope,
  pending,
  onApply,
}: {
  entry: CubbyEntry;
  plan: CubbyPlan;
} & Pick<ReviewProps, "client" | "scope" | "pending" | "onApply">) {
  const labels = useQuery({
    queryKey: [...scope, "cubby-labels", entry.id],
    queryFn: ({ signal }) => client.labels(entry.id, signal),
    retry: false,
    gcTime: 0,
  });
  if (labels.isPending) return <p role="status">Loading current labels…</p>;
  if (labels.isError) {
    return (
      <>
        <p role="alert">Couldn’t load current labels.</p>
        <button
          type="button"
          className="cubby-quiet"
          onClick={() => void labels.refetch()}
        >
          Retry labels
        </button>
      </>
    );
  }
  return (
    <ConfirmLabels
      plan={plan}
      current={labels.data}
      entry={entry}
      pending={pending}
      onApply={onApply}
    />
  );
}

function ChangeEditor({
  plan,
  reply,
  client,
  scope,
  pending,
  onApply,
}: Omit<ReviewProps, "file" | "onNavigate"> & {
  plan: CubbyPlan & { action: Exclude<BotChange["action"], "draft"> };
}) {
  const { entries, shelves } = reply;
  const [entryId, setEntryId] = useState(
    entries.length === 1 ? (entries[0]?.id ?? "") : "",
  );
  const [shelf, setShelf] = useState(
    shelves.length === 1 ? shelves[0] : undefined,
  );
  const [title, setTitle] = useState(plan.title ?? "");
  const entry = entries.find(({ id }) => id === entryId);
  const { action } = plan;
  return (
    <section className="cubby-review">
      <h3>{actionLabels[action]}</h3>
      {entries.length === 0 ? (
        <p>No matching entry. Try its exact title.</p>
      ) : (
        <label>
          Entry
          <select
            disabled={pending}
            value={entryId}
            onChange={(event) => setEntryId(event.target.value)}
          >
            <option value="">Choose an entry</option>
            {entries.map((item) => (
              <option key={item.id} value={item.id}>
                {item.title} · {shelfName(item.shelf)}
              </option>
            ))}
          </select>
        </label>
      )}
      {entry &&
        (action === "label" ? (
          <LoadLabels
            key={entry.id}
            entry={entry}
            plan={plan}
            client={client}
            scope={scope}
            pending={pending}
            onApply={onApply}
          />
        ) : (
          <form
            className="cubby-review-form"
            onSubmit={(event) => {
              event.preventDefault();
              if (action === "move") {
                if (shelf && shelf.id !== entry.shelf.id)
                  onApply({ action, entry, shelf });
              } else if (action === "rename") {
                if (title.trim()) onApply({ action, entry, title });
              } else onApply({ action, entry });
            }}
          >
            <fieldset disabled={pending}>
              {action === "move" && (
                <Destination
                  matches={shelves}
                  value={shelf}
                  onChange={setShelf}
                />
              )}
              {action === "rename" && (
                <label>
                  New title
                  <input
                    required
                    maxLength={160}
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                  />
                </label>
              )}
              {action === "trash" && (
                <p>“{entry.title}” will be available to restore from Trash.</p>
              )}
              {action === "restore" && (
                <p>
                  “{entry.title}” will return to {shelfName(entry.shelf)}.
                </p>
              )}
            </fieldset>
            <button
              type="submit"
              className="cubby-primary"
              disabled={
                pending ||
                (action === "move" && (!shelf || shelf.id === entry.shelf.id))
              }
            >
              {pending ? "Applying…" : `Confirm · ${actionLabels[action]}`}
            </button>
          </form>
        ))}
    </section>
  );
}

export function CubbyReview({
  reply,
  file,
  client,
  scope,
  pending,
  onApply,
  onNavigate,
}: ReviewProps) {
  const { plan, entries, shelves } = reply;
  if (!plan)
    return (
      <p>
        Cubby couldn’t make a suggestion. Try a shorter request or a clearer
        image.
      </p>
    );
  switch (plan.action) {
    case "clarify":
      return (
        <p>
          {plan.question || "Could you give me the entry title or shelf name?"}
        </p>
      );
    case "find":
      return (
        <section className="cubby-review">
          <h3>Found in your cabinets</h3>
          {entries.length === 0 ? (
            <p>No matching entries. Try another title, keyword, or shelf.</p>
          ) : (
            <ul className="cubby-results">
              {entries.map((entry) => (
                <li key={entry.id}>
                  <Link to={entryLink(entry)} onClick={onNavigate}>
                    <span>
                      <strong>{entry.title}</strong>
                      <small>{shelfName(entry.shelf)}</small>
                    </span>
                    <ArrowUpRight size={17} aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      );
    case "draft":
      return (
        <DraftEditor
          plan={plan}
          file={file}
          matches={shelves}
          pending={pending}
          onApply={onApply}
        />
      );
    default:
      return (
        <ChangeEditor
          plan={{ ...plan, action: plan.action }}
          reply={reply}
          client={client}
          scope={scope}
          pending={pending}
          onApply={onApply}
        />
      );
  }
}
