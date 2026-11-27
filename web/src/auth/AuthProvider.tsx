import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";

import { AuthContext } from "./session-context";
import type { AuthState } from "./session-context";
import { supabase } from "./supabase";

const recoveryStorageKey = "cubby:password-recovery";

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<AuthState>({
    ready: !supabase,
    session: null,
    recoveringPassword: false,
    revision: 0,
  });
  const accountId = state.session?.user.id;

  useEffect(() => {
    queryClient.removeQueries({
      predicate: ({ queryKey }) =>
        (queryKey[0] === "cabinets" || queryKey[0] === "entries") &&
        (!accountId ||
          queryKey[1] !== accountId ||
          queryKey[2] !== state.revision),
    });
  }, [accountId, queryClient, state.revision]);

  useEffect(() => {
    if (!supabase) return;

    let recoveryUserId: string | null = null;
    try {
      recoveryUserId = window.sessionStorage.getItem(recoveryStorageKey);
    } catch {
      // Recovery can still continue in the current page without tab storage.
    }

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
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
        revision:
          previous.session?.access_token === session?.access_token
            ? previous.revision
            : previous.revision + 1,
      }));
    });

    return () => data.subscription.unsubscribe();
  }, []);

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}
