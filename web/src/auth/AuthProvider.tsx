import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";

import { AuthContext } from "./session-context";
import type { AuthState } from "./session-context";
import { supabase } from "./supabase";

const recoveryStorageKey = "cubby:password-recovery";
const privateQueries = new Set<unknown>(["cabinets", "entries", "profile"]);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<AuthState>({
    ready: !supabase,
    session: null,
    recoveringPassword: false,
    revision: 0,
  });
  const accountId = state.session?.user.id;
  const accessToken = state.session?.access_token;

  useEffect(() => {
    queryClient.removeQueries({
      predicate: ({ queryKey }) =>
        privateQueries.has(queryKey[0]) &&
        (!accountId ||
          queryKey[1] !== accountId ||
          queryKey[2] !== state.revision),
    });
  }, [accountId, queryClient, state.revision]);

  useEffect(() => {
    if (!accessToken) return;
    // A request can race an expired token when a sleeping tab wakes up. Try the
    // failed reads again with the refreshed one.
    void queryClient.invalidateQueries({
      predicate: ({ queryKey, state: { status } }) =>
        privateQueries.has(queryKey[0]) && status === "error",
    });
  }, [accessToken, queryClient]);

  useEffect(() => {
    if (!supabase) return;

    let recoveryUserId: string | null = null;
    try {
      recoveryUserId = window.sessionStorage.getItem(recoveryStorageKey);
    } catch {
      // Recovery can still continue in the current page without tab storage.
    }

    const { data } = supabase.onAuthStateChange((event, session) => {
      let nextRecoveryUser = recoveryUserId;
      if (event === "PASSWORD_RECOVERY" && session) {
        nextRecoveryUser = session.user.id;
      } else if (recoveryUserId !== session?.user.id) {
        nextRecoveryUser = null;
      }

      if (nextRecoveryUser !== recoveryUserId) {
        recoveryUserId = nextRecoveryUser;
        try {
          if (recoveryUserId) {
            window.sessionStorage.setItem(recoveryStorageKey, recoveryUserId);
          } else {
            window.sessionStorage.removeItem(recoveryStorageKey);
          }
        } catch {
          // Keep the recovery step in memory when tab storage is unavailable.
        }
      }

      const recoveringPassword =
        session !== null && recoveryUserId === session.user.id;

      setState((previous) => ({
        ready: true,
        session,
        recoveringPassword,
        // Token refreshes keep the open screen, its drafts, and cached data.
        revision:
          previous.session?.user.id === session?.user.id
            ? previous.revision
            : previous.revision + 1,
      }));
    });

    return () => data.subscription.unsubscribe();
  }, []);

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}
