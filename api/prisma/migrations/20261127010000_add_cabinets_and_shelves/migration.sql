BEGIN;

-- CreateTable
CREATE TABLE "cabinets" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "color" VARCHAR(7) NOT NULL,
    "icon" VARCHAR(32) NOT NULL,
    "trashed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cabinets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shelves" (
    "id" UUID NOT NULL,
    "cabinet_id" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "position" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "shelves_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "cabinets_owner_id_trashed_at_idx" ON "cabinets"("owner_id", "trashed_at");

-- CreateIndex
CREATE UNIQUE INDEX "shelves_cabinet_id_position_key" ON "shelves"("cabinet_id", "position");

-- AddForeignKey
ALTER TABLE "cabinets" ADD CONSTRAINT "cabinets_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "app_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shelves" ADD CONSTRAINT "shelves_cabinet_id_fkey" FOREIGN KEY ("cabinet_id") REFERENCES "cabinets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "cabinets" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "shelves" ENABLE ROW LEVEL SECURITY;

COMMIT;
