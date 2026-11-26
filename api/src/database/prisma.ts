import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.js";

const healthTimeoutMs = 3000;

export function createPrisma(databaseUrl: string) {
  const adapter = new PrismaPg({
    connectionString: databaseUrl,
    connectionTimeoutMillis: healthTimeoutMs,
  });

  return new PrismaClient({ adapter });
}

export async function pingDatabase(prisma: PrismaClient) {
  await prisma.$queryRaw`SELECT 1`;
}
