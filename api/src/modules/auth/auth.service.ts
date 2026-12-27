import { createClient } from "@supabase/supabase-js";
import type { SupabaseAuthConfig } from "../../config/env.js";

export type AuthenticatedUser = { id: string; email: string };

type Verification =
  | { outcome: "authenticated"; user: AuthenticatedUser }
  | { outcome: "unauthenticated" | "forbidden" | "unavailable" };

export type VerifyAccessToken = (token: string) => Promise<Verification>;

const verifiedTokenMs = 30_000;

function tokenExpiry(token: string) {
  try {
    const claims = JSON.parse(
      Buffer.from(token.split(".")[1] ?? "", "base64url").toString(),
    ) as { exp?: unknown } | null;
    return typeof claims?.exp === "number" ? claims.exp * 1000 : 0;
  } catch {
    return 0;
  }
}

/**
 * Requests that arrive together share one Supabase check, and a confirmed
 * account is reused briefly. Every other outcome is checked again.
 */
function reuseVerifiedTokens(verify: VerifyAccessToken): VerifyAccessToken {
  const checks = new Map<
    string,
    { result: Promise<Verification>; expiresAt: number }
  >();

  return (token) => {
    const now = Date.now();
    for (const [checkedToken, { expiresAt }] of checks) {
      if (expiresAt > now) break;
      checks.delete(checkedToken);
    }
    const known = checks.get(token);
    if (known && known.expiresAt > now) return known.result;

    const check = { result: verify(token), expiresAt: Infinity };
    checks.delete(token);
    checks.set(token, check);
    const settle = (outcome?: Verification["outcome"]) => {
      const expiresAt =
        outcome === "authenticated"
          ? Math.min(Date.now() + verifiedTokenMs, tokenExpiry(token))
          : 0;
      if (expiresAt > Date.now()) check.expiresAt = expiresAt;
      else if (checks.get(token) === check) checks.delete(token);
    };
    check.result.then(
      ({ outcome }) => settle(outcome),
      () => settle(),
    );
    return check.result;
  };
}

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

  return reuseVerifiedTokens(async (token) => {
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
  });
}
