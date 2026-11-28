ALTER TYPE "entry_type" ADD VALUE 'image';

ALTER TABLE "entries" ADD COLUMN "purge_started_at" TIMESTAMP(3);
ALTER TABLE "cabinets" ADD COLUMN "purge_started_at" TIMESTAMP(3);

CREATE TABLE "attachments" (
    "entry_id" UUID NOT NULL,
    "storage_path" TEXT NOT NULL,
    "width" INTEGER NOT NULL CHECK ("width" BETWEEN 1 AND 2048),
    "height" INTEGER NOT NULL CHECK ("height" BETWEEN 1 AND 2048),
    "size_bytes" INTEGER NOT NULL CHECK ("size_bytes" BETWEEN 1 AND 5242880),

    CONSTRAINT "attachments_pkey" PRIMARY KEY ("entry_id"),
    CONSTRAINT "attachments_entry_id_fkey" FOREIGN KEY ("entry_id")
      REFERENCES "entries"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "attachments_storage_path_key" ON "attachments"("storage_path");
ALTER TABLE "attachments" ENABLE ROW LEVEL SECURITY;
