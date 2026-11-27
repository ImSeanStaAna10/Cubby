BEGIN;

ALTER TYPE "entry_type" ADD VALUE 'movie';
CREATE TYPE "movie_kind" AS ENUM ('movie', 'series');
CREATE TYPE "watch_status" AS ENUM ('planned', 'watching', 'finished');

CREATE TABLE "movie_details" (
    "entry_id" UUID NOT NULL,
    "kind" "movie_kind" NOT NULL,
    "watch_status" "watch_status" NOT NULL,
    "source_url" VARCHAR(2048),
    "poster_url" VARCHAR(2048),
    CONSTRAINT "movie_details_pkey" PRIMARY KEY ("entry_id"),
    CONSTRAINT "movie_details_entry_id_fkey" FOREIGN KEY ("entry_id")
        REFERENCES "entries"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

ALTER TABLE "movie_details" ENABLE ROW LEVEL SECURITY;

COMMIT;
