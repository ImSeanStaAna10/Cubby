import { GoTrueClient } from "@supabase/auth-js";

export const authCallbackPath = "/auth/callback";
export const forgotPasswordPath = "/forgot-password";
export const resetPasswordPath = "/reset-password";

function readProject() {
  const projectUrl = import.meta.env.VITE_SUPABASE_URL;
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? "";

  if (!projectUrl || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) return null;

  let url: URL;
  try {
    url = new URL(projectUrl);
  } catch {
    return null;
  }

  if (
    url.protocol !== "https:" ||
    url.pathname !== "/" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    return null;
  }

  return {
    url,
    key,
    // Match supabase-js so stored sessions and in-progress PKCE flows survive.
    sessionKey: `sb-${url.hostname.split(".")[0]}-auth-token`,
  };
}

const project = readProject();

function createAuthClient(verifyPasswordOnly = false) {
  if (!project) return null;
  const { url, key, sessionKey } = project;

  return new GoTrueClient({
    url: new URL("/auth/v1", url).href,
    headers: { apikey: key, Authorization: `Bearer ${key}` },
    storageKey: verifyPasswordOnly ? "cubby:password-verification" : sessionKey,
    persistSession: !verifyPasswordOnly,
    autoRefreshToken: !verifyPasswordOnly,
    detectSessionInUrl: !verifyPasswordOnly,
    flowType: verifyPasswordOnly ? "implicit" : "pkce",
  });
}

export const supabase = createAuthClient();

/** A hint for loading the workspace early. AuthProvider decides who is signed in. */
export function hasStoredSession() {
  try {
    return Boolean(project && localStorage.getItem(project.sessionKey));
  } catch {
    return false;
  }
}

export function createPasswordVerificationClient() {
  return createAuthClient(true);
}
