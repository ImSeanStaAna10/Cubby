import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.js";

const healthTimeoutMs = 3000;
// Opening a connection to the hosted pooler takes several round trips, so keep
// a few between clicks. The Supabase project's pool size, often 15, limits all
// session-mode clients, including a release overlap and local development.
const maxConnections = 5;
const idleConnectionMs = 5 * 60_000;

export function createPrisma(databaseUrl: string) {
  const adapter = new PrismaPg({
    connectionString: databaseUrl,
    connectionTimeoutMillis: healthTimeoutMs,
    max: maxConnections,
    idleTimeoutMillis: idleConnectionMs,
    keepAlive: true,
    keepAliveInitialDelayMillis: 30_000,
  });

  return new PrismaClient({ adapter });
}

export async function pingDatabase(prisma: PrismaClient) {
  await prisma.$queryRaw`SELECT 1`;
}
