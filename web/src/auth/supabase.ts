import { createClient } from "@supabase/supabase-js";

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

  return createClient(url.origin, key, {
    auth: verifyPasswordOnly
      ? {
          storageKey: "cubby:password-verification",
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        }
      : { flowType: "pkce", detectSessionInUrl: true },
  });
}

export const supabase = createAuthClient();

export function createPasswordVerificationClient() {
  return createAuthClient(true);
}
