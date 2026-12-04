import { GoTrueClient } from "@supabase/auth-js";

export const authCallbackPath = "/auth/callback";
export const forgotPasswordPath = "/forgot-password";
export const resetPasswordPath = "/reset-password";

function createAuthClient(verifyPasswordOnly = false) {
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

  return new GoTrueClient({
    url: new URL("/auth/v1", url).href,
    headers: { apikey: key, Authorization: `Bearer ${key}` },
    // Match supabase-js so stored sessions and in-progress PKCE flows survive.
    storageKey: verifyPasswordOnly
      ? "cubby:password-verification"
      : `sb-${url.hostname.split(".")[0]}-auth-token`,
    persistSession: !verifyPasswordOnly,
    autoRefreshToken: !verifyPasswordOnly,
    detectSessionInUrl: !verifyPasswordOnly,
    flowType: verifyPasswordOnly ? "implicit" : "pkce",
  });
}

export const supabase = createAuthClient();

export function createPasswordVerificationClient() {
  return createAuthClient(true);
}
