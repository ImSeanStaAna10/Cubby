import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Archive,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Layers,
  Mail,
  RotateCw,
  Tags,
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import cubby from "../assets/cubby-logo.png";
import { cabinetEntryLink } from "../cabinets/cabinet-entry-link";
import { readShelfLink } from "../cabinets/shelf-link";
import { entryTypes } from "../entries/entry-type-info";
import { collectionSearchLink } from "../search/search-link";
import type { AnalyticsSummary } from "./analytics-api";
import { useAnalyticsOptions } from "./use-analytics";
import "./analytics.css";

const number = new Intl.NumberFormat();
const totals = [
  { key: "cabinets", label: "Cabinets", Icon: Archive },
  { key: "shelves", label: "Shelves", Icon: Layers },
  { key: "entries", label: "Saved entries", Icon: BookOpen },
] as const;
const categoryPreviewLimit = 5;

type ChartRow = { key: string; label: string; count: number; href?: string };

function ShelfBar({ row, total }: { row: ChartRow; total: number }) {
  const contents = (
    <>
      <span>{row.label}</span>
      <strong>{number.format(row.count)}</strong>
      {row.href && <ChevronRight size={15} aria-hidden="true" />}
      <span className="analytics-bar" aria-hidden="true">
        <span style={{ width: (row.count / total) * 100 + "%" }} />
      </span>
    </>
  );
  return row.href ? (
    <Link className="analytics-shelf" to={row.href}>
      {contents}
    </Link>
  ) : (
    <div className="analytics-shelf">{contents}</div>
  );
}

function CountBars({ rows, total }: { rows: ChartRow[]; total: number }) {
  return (
    <ul className="analytics-bars" role="list">
      {rows.map((row) => (
        <li key={row.key}>
          <ShelfBar row={row} total={total} />
        </li>
      ))}
    </ul>
  );
}

function CollectionBreakdown({ data }: { data: AnalyticsSummary }) {
  const typeRows = data.byType.map(({ type, count }) => ({
    key: type,
    label: entryTypes[type].plural,
    count,
    href: collectionSearchLink({ type }),
  }));
  const categoryRows = data.byCategory.map(({ categoryId, name, count }) => ({
    key: categoryId ?? "uncategorized",
    label: name,
    count,
    href: categoryId ? collectionSearchLink({ categoryId }) : undefined,
  }));
  const featured = categoryRows.filter(
    ({ key }, index) => index < categoryPreviewLimit || key === "uncategorized",
  );
  const other = categoryRows
    .slice(categoryPreviewLimit)
    .filter(({ key }) => key !== "uncategorized");

  return (
    <div className="analytics-breakdown">
      <section aria-labelledby="analytics-type-heading">
        <h3 id="analytics-type-heading">
          <Layers size={17} aria-hidden="true" /> By entry type
        </h3>
        <CountBars rows={typeRows} total={data.totals.entries} />
      </section>
      <section aria-labelledby="analytics-category-heading">
        <h3 id="analytics-category-heading">
          <Tags size={17} aria-hidden="true" /> By category
        </h3>
        <CountBars rows={featured} total={data.totals.entries} />
        {other.length > 0 && (
          <details className="analytics-more">
            <summary>
              <span>
                <span className="analytics-more-show">Show </span>
                <span className="analytics-more-hide">Hide </span>
                {number.format(other.length)} more{" "}
                {other.length === 1 ? "category" : "categories"}
              </span>
              <ChevronDown size={16} aria-hidden="true" />
            </summary>
            <CountBars rows={other} total={data.totals.entries} />
          </details>
        )}
      </section>
    </div>
  );
}

function RecentlyAdded({
  entries,
  newEntryId,
}: {
  entries: AnalyticsSummary["recentEntries"];
  newEntryId?: string;
}) {
  return (
    <section
      className="analytics-recents"
      aria-labelledby="analytics-recent-heading"
    >
      <h3 id="analytics-recent-heading">
        <Mail size={19} aria-hidden="true" /> Recently added
      </h3>
      <ul role="list">
        {entries.map((entry) => {
          const { Icon, label } = entryTypes[entry.type];
          const shelfName =
            readShelfLink(entry.shelfName)?.title ?? entry.shelfName;
          return (
            <li
              key={entry.id}
              className={
                entry.id === newEntryId ? "analytics-mail-arrival" : undefined
              }
            >
              <Link to={cabinetEntryLink(entry)}>
                <span className="analytics-entry-icon" data-type={entry.type}>
                  <Icon size={18} aria-hidden="true" />
                </span>
                <span className="analytics-entry-text">
                  <strong>{entry.title}</strong>
                  <span>
                    {label} · {entry.cabinetName} / {shelfName}
                  </span>
                </span>
                <ChevronRight
                  className="analytics-entry-arrow"
                  size={18}
                  aria-hidden="true"
                />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function DashboardAnalytics() {
  const options = useAnalyticsOptions();
  const queryClient = useQueryClient();
  const [previousSummary] = useState(() =>
    queryClient.getQueryData(options.queryKey),
  );
  const { data, isPending, isError, isFetching, refetch } = useQuery(options);
  const newest = data?.recentEntries[0];
  const previousNewest = previousSummary?.recentEntries[0];
  const newEntryId =
    newest &&
    previousSummary &&
    (!previousNewest ||
      newest.createdAt > previousNewest.createdAt ||
      (newest.createdAt === previousNewest.createdAt &&
        newest.id > previousNewest.id))
      ? newest.id
      : undefined;

  return (
    <section
      className="analytics"
      id="collection-overview"
      aria-labelledby="analytics-heading"
      tabIndex={-1}
    >
      <div className="analytics-roof" aria-hidden="true">
        <span />
      </div>
      <div className="analytics-house">
        <header className="analytics-front">
          <div className="analytics-welcome">
            <span className="analytics-cubby-window" aria-hidden="true">
              <img src={cubby} alt="" width={48} height={48} loading="lazy" />
            </span>
            <h2 id="analytics-heading">Collection overview</h2>
          </div>
          {data && (
            <dl className="analytics-totals">
              {totals.map(({ key, label, Icon }) => (
                <div className="analytics-window" key={key} data-room={key}>
                  <dt>
                    {key === "entries" ? (
                      <Link to="/search">
                        <Icon size={18} aria-hidden="true" />
                        {label}
                      </Link>
                    ) : (
                      <a href="#your-cabinets">
                        <Icon size={18} aria-hidden="true" />
                        {label}
                      </a>
                    )}
                  </dt>
                  <dd>{number.format(data.totals[key])}</dd>
                </div>
              ))}
            </dl>
          )}
        </header>
        {isPending && (
          <div className="analytics-state analytics-loading">
            <p className="sr-only" role="status">
              Loading your collection…
            </p>
            <div className="row-placeholders" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
          </div>
        )}
        {isError && (
          <div className="analytics-state analytics-error">
            <p role="alert">Couldn’t load your collection overview.</p>
            <button
              className="cabinet-button"
              type="button"
              disabled={isFetching}
              onClick={() => void refetch()}
            >
              <RotateCw size={16} aria-hidden="true" />
              {isFetching ? "Retrying…" : "Try again"}
            </button>
          </div>
        )}
        {data &&
          (data.totals.entries === 0 ? (
            <div className="analytics-state analytics-empty">
              <Mail size={21} aria-hidden="true" />
              <p>
                <strong>Nothing saved yet.</strong> Add something to a shelf to
                see it here.
              </p>
            </div>
          ) : (
            <div className="analytics-content">
              <RecentlyAdded
                entries={data.recentEntries}
                newEntryId={newEntryId}
              />
              <CollectionBreakdown data={data} />
            </div>
          ))}
      </div>
    </section>
  );
}
