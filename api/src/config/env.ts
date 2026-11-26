export class EnvironmentError extends Error {}

export function readEnvironment(env: NodeJS.ProcessEnv) {
  const portSetting = env.PORT ?? "3000";
  const port = Number(portSetting);
  if (!/^\d+$/.test(portSetting) || port < 1 || port > 65535) {
    throw new EnvironmentError("PORT must be an integer from 1 to 65535.");
  }

  const databaseUrl = env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    throw new EnvironmentError("DATABASE_URL is required.");
  }

  const url = URL.parse(databaseUrl);
  if (
    !url ||
    (url.protocol !== "postgresql:" && url.protocol !== "postgres:") ||
    !url.hostname ||
    url.pathname.length < 2 ||
    /%(?![0-9a-f]{2})/i.test(databaseUrl)
  ) {
    throw new EnvironmentError(
      "DATABASE_URL must be a PostgreSQL connection URL with a host and database name.",
    );
  }

  return { port, databaseUrl };
}
