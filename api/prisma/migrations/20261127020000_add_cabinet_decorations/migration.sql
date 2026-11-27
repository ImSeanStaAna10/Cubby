BEGIN;

CREATE TYPE "cabinet_finish" AS ENUM ('painted', 'woodgrain', 'checker');

ALTER TABLE "cabinets"
ADD COLUMN "finish" "cabinet_finish" NOT NULL DEFAULT 'painted',
ADD COLUMN "stickers" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN "photo_path" TEXT;

COMMIT;
