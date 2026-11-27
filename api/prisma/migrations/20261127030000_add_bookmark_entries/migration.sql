BEGIN;

CREATE TYPE "entry_type" AS ENUM ('bookmark');

CREATE TABLE "entries" (
    "id" UUID NOT NULL,
    "shelf_id" UUID NOT NULL,
    "type" "entry_type" NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "description" VARCHAR(2000),
    "trashed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "entries_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "bookmark_details" (
    "entry_id" UUID NOT NULL,
    "url" VARCHAR(2048) NOT NULL,

    CONSTRAINT "bookmark_details_pkey" PRIMARY KEY ("entry_id")
);

CREATE INDEX "entries_shelf_id_trashed_at_created_at_id_idx"
    ON "entries"("shelf_id", "trashed_at", "created_at" DESC, "id" DESC);

ALTER TABLE "entries" ADD CONSTRAINT "entries_shelf_id_fkey"
    FOREIGN KEY ("shelf_id") REFERENCES "shelves"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "bookmark_details" ADD CONSTRAINT "bookmark_details_entry_id_fkey"
    FOREIGN KEY ("entry_id") REFERENCES "entries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "entries" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "bookmark_details" ENABLE ROW LEVEL SECURITY;

COMMIT;
