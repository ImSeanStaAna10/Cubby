import "dotenv/config";
import { once } from "node:events";
import { createApp } from "./app.js";
import { EnvironmentError, readEnvironment } from "./config/env.js";
import { createPrisma } from "./database/prisma.js";
import { createPrivateImageStorage } from "./media/private-image-storage.js";
import { createSupabaseTokenVerifier } from "./modules/auth/auth.service.js";
import { createCubbyPlanner } from "./modules/cubby/cubby-plan.js";
import { createImageAnalyzer } from "./modules/entries/smart-add.service.js";

async function start() {
  const { databaseUrl, port, supabaseAuth, webOrigin, smartAdd } =
    readEnvironment(process.env);
  const prisma = createPrisma(databaseUrl);
  const verifier = supabaseAuth
    ? createSupabaseTokenVerifier(supabaseAuth)
    : undefined;
  const avatarStorage = supabaseAuth
    ? createPrivateImageStorage(
        supabaseAuth,
        "profile-avatars",
        "Avatar storage is unavailable.",
      )
    : undefined;
  const cabinetPhotoStorage = supabaseAuth
    ? createPrivateImageStorage(
        supabaseAuth,
        "cabinet-photos",
        "Cabinet photo storage is unavailable.",
      )
    : undefined;
  const server = createApp(
    prisma,
    verifier,
    avatarStorage,
    cabinetPhotoStorage,
    webOrigin,
    supabaseAuth
      ? createPrivateImageStorage(
          supabaseAuth,
          "entry-images",
          "Image storage is unavailable. Try again.",
        )
      : undefined,
    createImageAnalyzer(smartAdd),
    createCubbyPlanner(smartAdd),
  ).listen(port);
  await once(server, "listening");
  console.log("Cubby API listening on port", port);

  function shutdown() {
    server.close(() => {
      void prisma.$disconnect().catch(() => {
        console.error("Could not disconnect from PostgreSQL.");
        process.exitCode = 1;
      });
    });
  }

  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}

void start().catch((error: unknown) => {
  console.error(
    error instanceof EnvironmentError
      ? error.message
      : "Cubby API could not start.",
  );
  process.exitCode = 1;
});
