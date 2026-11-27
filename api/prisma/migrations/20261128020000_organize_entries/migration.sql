BEGIN;

CREATE TABLE "entry_categories" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "name" VARCHAR(40) NOT NULL,
    "normalized_name" TEXT NOT NULL,
    CONSTRAINT "entry_categories_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "entry_categories_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "app_users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "entry_categories_owner_id_normalized_name_key" ON "entry_categories"("owner_id", "normalized_name");

CREATE TABLE "tags" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "name" VARCHAR(40) NOT NULL,
    "normalized_name" TEXT NOT NULL,
    CONSTRAINT "tags_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "tags_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "app_users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "tags_owner_id_normalized_name_key" ON "tags"("owner_id", "normalized_name");

ALTER TABLE "entries" ADD COLUMN "category_id" UUID;
ALTER TABLE "entries" ADD CONSTRAINT "entries_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "entry_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "entries_category_id_idx" ON "entries"("category_id");

CREATE TABLE "entry_tags" (
    "entry_id" UUID NOT NULL,
    "tag_id" UUID NOT NULL,
    CONSTRAINT "entry_tags_pkey" PRIMARY KEY ("entry_id", "tag_id"),
    CONSTRAINT "entry_tags_entry_id_fkey" FOREIGN KEY ("entry_id") REFERENCES "entries"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "entry_tags_tag_id_fkey" FOREIGN KEY ("tag_id") REFERENCES "tags"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "entry_tags_tag_id_idx" ON "entry_tags"("tag_id");

ALTER TABLE "entry_categories" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "tags" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "entry_tags" ENABLE ROW LEVEL SECURITY;

COMMIT;
