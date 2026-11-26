import type { AuthError } from "@supabase/supabase-js";

import type { VerifiedAccount } from "./account-api";
import { createPasswordVerificationClient, supabase } from "./supabase";

export const rateLimitMessage =
  "Too many attempts. Wait a moment and try again.";
const currentPasswordError = "Your current password is incorrect.";
const signInAgain = "Sign out and sign in again before changing your password.";

export function passwordErrorMessage(error: AuthError) {
  switch (String(error.code)) {
    case "weak_password":
      return "Choose a stronger password.";
    case "same_password":
      return "Choose a different password.";
    case "current_password_invalid":
      return currentPasswordError;
    case "reauthentication_needed":
    case "session_not_found":
    case "session_expired":
      return signInAgain;
    default:
      if (error.name === "AuthSessionMissingError") return signInAgain;
      if (error.status === 429) return rateLimitMessage;
      return "Cubby couldn't update your password. Please try again.";
  }
}

export async function changeAccountPassword(
  account: VerifiedAccount,
  currentPassword: string,
  password: string,
) {
  const verifier = createPasswordVerificationClient();
  if (!supabase || !verifier) return "Sign-in setup is required.";

  try {
    // Verify the password without replacing the signed-in browser session.
    const { data, error } = await verifier.auth.signInWithPassword({
      email: account.email,
      password: currentPassword,
    });
    if (error) {
      return error.code === "invalid_credentials"
        ? currentPasswordError
        : passwordErrorMessage(error);
    }
    if (data.user?.id !== account.id) return signInAgain;
    const active = await supabase.auth.getSession();
    if (active.error || active.data.session?.user.id !== account.id) {
      return signInAgain;
    }

    const update = await supabase.auth.updateUser({
      current_password: currentPassword,
      password,
    });
    return update.error ? passwordErrorMessage(update.error) : null;
  } finally {
    // A verified password creates a temporary session. Revoke that session only.
    await verifier.auth.signOut({ scope: "local" }).catch(() => {});
    await verifier.auth.dispose();
  }
}
