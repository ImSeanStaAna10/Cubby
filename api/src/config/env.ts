export type SupabaseAuthConfig = {
  url: string;
  publishableKey: string;
};

type Environment = {
  port: number;
  databaseUrl: string;
  supabaseAuth?: SupabaseAuthConfig;
  webOrigin?: string;
};

export class EnvironmentError extends Error {}

function readHttpsOrigin(value: string, errorMessage: string) {
  const url = URL.parse(value);
  if (
    !url ||
    url.protocol !== "https:" ||
    url.pathname !== "/" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new EnvironmentError(errorMessage);
  }
  return url.origin;
}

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

  const settings: Environment = { port, databaseUrl };
  const webOrigin = env.WEB_ORIGIN?.trim();
  if (webOrigin) {
    settings.webOrigin = readHttpsOrigin(
      webOrigin,
      "WEB_ORIGIN must be an HTTPS site origin.",
    );
  }

  const supabaseUrl = env.SUPABASE_URL?.trim();
  const publishableKey = env.SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!supabaseUrl && !publishableKey) {
    return settings;
  }
  if (!supabaseUrl || !publishableKey) {
    throw new EnvironmentError(
      "SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY must be set together.",
    );
  }

  const projectOrigin = readHttpsOrigin(
    supabaseUrl,
    "SUPABASE_URL must be an HTTPS project origin.",
  );
  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(publishableKey)) {
    throw new EnvironmentError(
      "SUPABASE_PUBLISHABLE_KEY must be a Supabase publishable key.",
    );
  }

  return {
    ...settings,
    supabaseAuth: { url: projectOrigin, publishableKey },
  };
}
