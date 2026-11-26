import type { Session } from "@supabase/supabase-js";
import { createContext, useContext } from "react";

export type AuthState = {
  ready: boolean;
  recoveringPassword: boolean;
  session: Session | null;
  revision: number;
};

export const AuthContext = createContext<AuthState | null>(null);

export function useAuth() {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error("useAuth must be used within AuthProvider.");
  return auth;
}
