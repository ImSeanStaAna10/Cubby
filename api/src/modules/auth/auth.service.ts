import { createClient } from "@supabase/supabase-js";
import type { SupabaseAuthConfig } from "../../config/env.js";

export type AuthenticatedUser = { id: string; email: string };

type Verification =
  | { outcome: "authenticated"; user: AuthenticatedUser }
  | { outcome: "unauthenticated" | "forbidden" | "unavailable" };

export type VerifyAccessToken = (token: string) => Promise<Verification>;

export function createSupabaseTokenVerifier({
  url,
  publishableKey,
}: SupabaseAuthConfig): VerifyAccessToken {
  const supabase = createClient(url, publishableKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
    global: {
      fetch: (input, init) => {
        const timeout = AbortSignal.timeout(5000);
        const signal = init?.signal
          ? AbortSignal.any([init.signal, timeout])
          : timeout;
        return fetch(input, { ...init, signal });
      },
    },
  });

  return async (token) => {
    try {
      const { data, error } = await supabase.auth.getUser(token);
      if (error) {
        const rejected = [400, 401, 403, 404].includes(error.status ?? 0);
        return { outcome: rejected ? "unauthenticated" : "unavailable" };
      }

      const user = data.user;
      if (!user?.id) {
        return { outcome: "unavailable" };
      }
      if (user.is_anonymous || !user.email || !user.email_confirmed_at) {
        return { outcome: "forbidden" };
      }
      return {
        outcome: "authenticated",
        user: { id: user.id, email: user.email },
      };
    } catch {
      return { outcome: "unavailable" };
    }
  };
}
