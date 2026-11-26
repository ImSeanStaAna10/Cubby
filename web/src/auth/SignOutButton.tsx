import { useState } from "react";
import { LogOut } from "lucide-react";

import { supabase } from "./supabase";

export function SignOutButton() {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function signOut() {
    if (!supabase) return;
    setFailed(false);
    setPending(true);
    try {
      const { error } = await supabase.auth.signOut({ scope: "local" });
      setFailed(Boolean(error));
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="sign-out">
      <button
        className="auth-secondary"
        type="button"
        onClick={signOut}
        disabled={pending}
      >
        <LogOut size={18} aria-hidden="true" />
        {pending ? "Signing out…" : "Sign out"}
      </button>
      {failed && (
        <p className="auth-feedback auth-error" role="alert">
          Sign-out failed. Please try again.
        </p>
      )}
    </div>
  );
}
