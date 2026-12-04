export type SupabaseAuthConfig = {
  url: string;
  publishableKey: string;
};

export type SmartAddConfig = {
  origin: string;
  token: string;
  timeoutMs?: number;
};

type Environment = {
  port: number;
  databaseUrl: string;
  supabaseAuth?: SupabaseAuthConfig;
  webOrigin?: string;
  smartAdd?: SmartAddConfig;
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
  const aiOrigin = env.SMART_ADD_ORIGIN?.trim();
  const aiToken = env.SMART_ADD_TOKEN?.trim();
  if (aiOrigin || aiToken) {
    if (!aiOrigin || !aiToken) {
      throw new EnvironmentError(
        "SMART_ADD_ORIGIN and SMART_ADD_TOKEN must be set together.",
      );
    }
    const local = URL.parse(aiOrigin);
    const origin =
      local?.protocol === "http:" &&
      ["localhost", "127.0.0.1", "[::1]"].includes(local.hostname) &&
      local.href === local.origin + "/"
        ? local.origin
        : readHttpsOrigin(
            aiOrigin,
            "SMART_ADD_ORIGIN must be an HTTPS origin or an HTTP loopback origin.",
          );
    if (!/^[A-Za-z0-9_-]{32,}$/.test(aiToken)) {
      throw new EnvironmentError(
        "SMART_ADD_TOKEN must be a URL-safe token of at least 32 characters.",
      );
    }
    const timeout = env.SMART_ADD_TIMEOUT_MS?.trim();
    const timeoutMs = Number(timeout);
    if (
      timeout &&
      (!/^\d+$/.test(timeout) || timeoutMs < 16000 || timeoutMs > 100000)
    ) {
      throw new EnvironmentError(
        "SMART_ADD_TIMEOUT_MS must be between 16000 and 100000.",
      );
    }
    settings.smartAdd = {
      origin,
      token: aiToken,
      ...(timeout ? { timeoutMs } : {}),
    };
  }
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
