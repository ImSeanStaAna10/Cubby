BEGIN;

ALTER TYPE "entry_type" ADD VALUE 'physical_item';

CREATE TABLE "physical_item_details" (
    "entry_id" UUID NOT NULL,
    "quantity" INTEGER NOT NULL,
    "condition" VARCHAR(80) NOT NULL,
    CONSTRAINT "physical_item_details_pkey" PRIMARY KEY ("entry_id"),
    CONSTRAINT "physical_item_details_entry_id_fkey" FOREIGN KEY ("entry_id")
        REFERENCES "entries"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "physical_item_details_quantity_positive" CHECK ("quantity" > 0)
);

ALTER TABLE "physical_item_details" ENABLE ROW LEVEL SECURITY;

COMMIT;
