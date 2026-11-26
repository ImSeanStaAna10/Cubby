export type SupabaseAuthConfig = {
  url: string;
  publishableKey: string;
};

type Environment = {
  port: number;
  databaseUrl: string;
  supabaseAuth?: SupabaseAuthConfig;
};

export class EnvironmentError extends Error {}

export function readEnvironment(env: NodeJS.ProcessEnv): Environment {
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

  const supabaseUrl = env.SUPABASE_URL?.trim();
  const publishableKey = env.SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!supabaseUrl && !publishableKey) {
    return { port, databaseUrl };
  }
  if (!supabaseUrl || !publishableKey) {
    throw new EnvironmentError(
      "SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY must be set together.",
    );
  }

  const project = URL.parse(supabaseUrl);
  if (
    !project ||
    project.protocol !== "https:" ||
    project.pathname !== "/" ||
    project.username ||
    project.password ||
    project.search ||
    project.hash
  ) {
    throw new EnvironmentError("SUPABASE_URL must be an HTTPS project origin.");
  }
  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(publishableKey)) {
    throw new EnvironmentError(
      "SUPABASE_PUBLISHABLE_KEY must be a Supabase publishable key.",
    );
  }

  return {
    port,
    databaseUrl,
    supabaseAuth: { url: project.origin, publishableKey },
  };
}
