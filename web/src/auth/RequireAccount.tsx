import type { Session } from "@supabase/auth-js";
import {
  usePrefetchInfiniteQuery,
  usePrefetchQuery,
  useQuery,
} from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { Navigate, Outlet, useLocation } from "react-router-dom";

import { useAnalyticsOptions } from "../analytics/use-analytics";
import { useCabinetListOptions } from "../cabinets/use-cabinets";
import { useProfileOptions } from "../profile/use-profile";
import { useIsSlow } from "../use-is-slow";
import { getCurrentAccount } from "./account-api";
import { AuthLayout, AuthSetupMessage } from "./AuthLayout";
import { useAuth } from "./session-context";
import { SignOutButton } from "./SignOutButton";
import { resetPasswordPath, supabase } from "./supabase";

export function RequireAccount() {
  const { ready, session, revision, recoveringPassword } = useAuth();
  const { pathname } = useLocation();

  if (!supabase) return <AuthSetupMessage />;
  if (!ready) return <AuthLayout title="Opening Cubby…" />;
  if (recoveringPassword) return <Navigate to={resetPasswordPath} replace />;
  if (!session) {
    return <Navigate to="/login" replace state={{ from: pathname }} />;
  }

  return <VerifiedOutlet session={session} revision={revision} />;
}

function VerifiedOutlet({
  session,
  revision,
}: {
  session: Session;
  revision: number;
}) {
  const { pathname } = useLocation();
  const account = useQuery({
    queryKey: ["account", session.user.id, revision],
    queryFn: async ({ signal }) => {
      const verified = await getCurrentAccount(session.access_token, signal);
      if (verified.id !== session.user.id || !verified.email) {
        throw new Error("The account response did not match the session.");
      }
      return verified;
    },
    retry: false,
    gcTime: 0,
    // Express checks the token on every request, so the open workspace does
    // not need to repeat this one.
    staleTime: Infinity,
  });

  if (account.isError) {
    const status = isAxiosError(account.error)
      ? account.error.response?.status
      : undefined;
    const rejected = status === 401 || status === 403;
    return (
      <AuthLayout title="Account check failed">
        <p className="auth-feedback auth-error" role="alert">
          {rejected
            ? "Please sign in again with a confirmed account."
            : "Cubby couldn’t verify your account right now."}
        </p>
        <div className="auth-actions">
          {!rejected && (
            <button
              className="auth-primary"
              type="button"
              onClick={() => void account.refetch()}
              disabled={account.isFetching}
            >
              {account.isFetching ? "Checking…" : "Try again"}
            </button>
          )}
          <SignOutButton />
        </div>
      </AuthLayout>
    );
  }

  if (!account.data) {
    return (
      <>
        {pathname === "/dashboard" && <RoomPrefetch />}
        <AccountCheck />
      </>
    );
  }

  return <Outlet context={account.data} />;
}

/**
 * Requests the Room's data while Express verifies the account. The API
 * authorizes each request itself, and nothing renders until the check passes.
 */
function RoomPrefetch() {
  usePrefetchInfiniteQuery(useCabinetListOptions("active"));
  usePrefetchQuery(useAnalyticsOptions());
  usePrefetchQuery(useProfileOptions());
  return null;
}

function AccountCheck() {
  const waking = useIsSlow(true, 3500);
  return (
    <AuthLayout title={waking ? "Waking Cubby up…" : "Opening Cubby…"}>
      <div className="auth-progress" aria-hidden="true">
        <span />
      </div>
      <p className="auth-note auth-waking" role="status">
        {waking &&
          "Cubby naps when it’s quiet. The first visit can take up to a minute, and your cabinets will open on their own."}
      </p>
    </AuthLayout>
  );
}
