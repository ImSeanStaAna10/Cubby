import { ChevronRight, DoorOpen, Layers3, Link2, Search } from "lucide-react";
import { useId } from "react";
import type { Ref } from "react";
import cubbyLogo from "../assets/cubby-logo.png";
import { readShelfLink } from "./shelf-link";
import type { useCabinetDetails } from "./use-cabinets";
import "./shelf-drawer.css";

export function ShelfInventoryIndex({
  isOpen,
  shelves,
  onOpen,
  onSelect,
  search,
  onSearch,
  indexRef,
}: {
  isOpen: boolean;
  shelves: ReturnType<typeof useCabinetDetails>["shelves"];
  onOpen: () => void;
  onSelect: (id: string, trigger: HTMLButtonElement) => void;
  search: string;
  onSearch: (search: string) => void;
  indexRef: Ref<HTMLElement>;
}) {
  const titleId = useId();
  const query = search.trim().toLocaleLowerCase();
  const index = (shelves.data ?? []).map(({ id, name }) => {
    const link = readShelfLink(name);
    return { id, name: link?.title ?? name, hostname: link?.hostname };
  });
  const matchingShelves = index.filter(({ name, hostname }) =>
    `${name} ${hostname ?? ""}`.toLocaleLowerCase().includes(query),
  );

  return (
    <section
      ref={indexRef}
      className="cabinet-shelf-index"
      aria-labelledby={titleId}
    >
      <header className="inventory-index-header">
        <h2 id={titleId} tabIndex={-1}>
          Shelf inventory
        </h2>
        {isOpen && shelves.isSuccess && (
          <span>
            {index.length} {index.length === 1 ? "shelf" : "shelves"}
          </span>
        )}
      </header>
      <div className="inventory-index-body">
        {!isOpen ? (
          <div className="inventory-index-intro">
            <img src={cubbyLogo} alt="" width={96} height={96} />
            <p>
              Pick a shelf to browse your saved links, notes, and keepsakes.
            </p>
            <button
              className="cabinet-button cabinet-button-primary"
              type="button"
              onClick={onOpen}
            >
              <DoorOpen size={17} aria-hidden="true" /> Browse shelves
            </button>
          </div>
        ) : (
          <>
            {shelves.isPending && (
              <div className="row-placeholders" aria-hidden="true">
                <span />
                <span />
                <span />
              </div>
            )}
            {shelves.isError && (
              <div className="inventory-index-feedback">
                <p className="cabinet-error" role="alert">
                  Could not load the shelf index.
                </p>
                <button
                  className="cabinet-button"
                  type="button"
                  onClick={() => void shelves.refetch()}
                >
                  Retry shelf index
                </button>
              </div>
            )}
            {(index.length > 4 || search.length > 0) && (
              <label className="inventory-index-search">
                <Search size={17} aria-hidden="true" />
                <input
                  type="search"
                  aria-label="Find a shelf"
                  placeholder="Find a shelf"
                  value={search}
                  onChange={(event) => onSearch(event.target.value)}
                />
              </label>
            )}
            {shelves.isSuccess && index.length === 0 && (
              <p>Add your first shelf to start filling this cabinet.</p>
            )}
            {index.length > 0 && !matchingShelves.length && (
              <p role="status">No shelves match your search.</p>
            )}
            {matchingShelves.length > 0 && (
              <ul className="inventory-index-list" aria-label="Browse shelves">
                {matchingShelves.map(({ id, name, hostname }) => (
                  <li key={id}>
                    <button
                      type="button"
                      data-inventory-shelf={id}
                      onClick={(event) => onSelect(id, event.currentTarget)}
                    >
                      <span className="inventory-index-tab" aria-hidden="true">
                        {hostname ? <Link2 size={17} /> : <Layers3 size={17} />}
                      </span>
                      <span className="inventory-index-name">
                        <strong>{name}</strong>
                        {hostname && <small>{hostname}</small>}
                      </span>
                      <ChevronRight size={17} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </section>
  );
}
