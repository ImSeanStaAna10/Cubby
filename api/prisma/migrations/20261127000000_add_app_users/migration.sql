CREATE TABLE "app_users" (
    "id" UUID NOT NULL,
    "display_name" VARCHAR(50),
    "avatar_path" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "app_users_pkey" PRIMARY KEY ("id")
);

-- Express uses the database connection and scopes queries to the verified user.
ALTER TABLE "app_users" ENABLE ROW LEVEL SECURITY;
