import { Prisma, type EntryType } from "../../generated/prisma/client.js";
import type { EntryFilters } from "./entries.organization.js";

/**
 * Entry columns with their details and labels, shaped like the Prisma
 * selection in the service. One statement replaces a round trip per relation.
 */
export const entryColumns = Prisma.sql`
  entry.id, entry.shelf_id AS "shelfId", entry.type, entry.title,
  entry.description, entry.trashed_at AS "trashedAt",
  entry.purge_started_at AS "purgeStartedAt",
  entry.created_at AS "createdAt", entry.updated_at AS "updatedAt",
  (
    SELECT json_build_object('url', detail.url)
    FROM bookmark_details AS detail WHERE detail.entry_id = entry.id
  ) AS bookmark,
  (
    SELECT json_build_object(
      'kind', detail.kind, 'watchStatus', detail.watch_status,
      'sourceUrl', detail.source_url, 'posterUrl', detail.poster_url
    )
    FROM movie_details AS detail WHERE detail.entry_id = entry.id
  ) AS movie,
  (
    SELECT json_build_object(
      'quantity', detail.quantity, 'condition', detail.condition
    )
    FROM physical_item_details AS detail WHERE detail.entry_id = entry.id
  ) AS "physicalItem",
  (
    SELECT json_build_object(
      'width', detail.width, 'height', detail.height,
      'sizeBytes', detail.size_bytes
    )
    FROM attachments AS detail WHERE detail.entry_id = entry.id
  ) AS attachment,
  (
    SELECT json_build_object('id', category.id, 'name', category.name)
    FROM entry_categories AS category WHERE category.id = entry.category_id
  ) AS category,
  (
    SELECT coalesce(
      json_agg(
        json_build_object(
          'tag', json_build_object('id', tag.id, 'name', tag.name)
        ) ORDER BY tag.normalized_name
      ),
      '[]'
    )
    FROM entry_tags AS link JOIN tags AS tag ON tag.id = link.tag_id
    WHERE link.entry_id = entry.id
  ) AS tags
`;

/** Every collection read starts from the owner's active cabinets. */
export function entriesInActiveCabinets(
  ownerId: string,
  conditions: Prisma.Sql[],
) {
  return Prisma.sql`
    FROM entries AS entry
    JOIN shelves AS shelf ON shelf.id = entry.shelf_id
    JOIN cabinets AS cabinet ON cabinet.id = shelf.cabinet_id
    WHERE cabinet.owner_id = ${ownerId}::uuid AND cabinet.trashed_at IS NULL
      AND ${Prisma.join(conditions, " AND ")}
  `;
}

export const isActive = Prisma.sql`entry.trashed_at IS NULL`;
export const isTrashed = Prisma.sql`entry.trashed_at IS NOT NULL`;

export function entryConditions(
  ownerId: string,
  {
    cabinetId,
    shelfId,
    type,
    categoryId,
    tagId,
  }: EntryFilters & {
    cabinetId?: string;
    shelfId?: string;
    type?: EntryType;
  },
) {
  return [
    cabinetId && Prisma.sql`cabinet.id = ${cabinetId}::uuid`,
    shelfId && Prisma.sql`shelf.id = ${shelfId}::uuid`,
    type && Prisma.sql`entry.type = ${type}::entry_type`,
    categoryId &&
      Prisma.sql`EXISTS (
        SELECT 1 FROM entry_categories AS category
        WHERE category.id = entry.category_id
          AND category.id = ${categoryId}::uuid
          AND category.owner_id = ${ownerId}::uuid
      )`,
    tagId &&
      Prisma.sql`EXISTS (
        SELECT 1 FROM entry_tags AS link JOIN tags AS tag ON tag.id = link.tag_id
        WHERE link.entry_id = entry.id AND tag.id = ${tagId}::uuid
          AND tag.owner_id = ${ownerId}::uuid
      )`,
  ].filter((condition) => condition instanceof Prisma.Sql);
}

/** Matches text literally in the title or description, ignoring case. */
export function textCondition(text: string) {
  const pattern = `%${text.replace(/[\\%_]/g, "\\$&")}%`;
  return Prisma.sql`(entry.title ILIKE ${pattern} OR entry.description ILIKE ${pattern})`;
}
