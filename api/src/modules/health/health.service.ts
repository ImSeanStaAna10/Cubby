import { pingDatabase } from "../../database/prisma.js";
import type { PrismaClient } from "../../generated/prisma/client.js";

export async function getHealth(prisma: PrismaClient) {
  try {
    await pingDatabase(prisma);
    return "ok";
  } catch {
    return "unavailable";
  }
}
