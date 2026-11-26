import { ArrowRight } from "lucide-react";
import { useState } from "react";
import type { FormEvent } from "react";
import { Link, useLocation } from "react-router-dom";

import { AuthLayout, AuthSetupMessage } from "./AuthLayout";
import { passwordErrorMessage, rateLimitMessage } from "./passwords";
import { useAuth } from "./session-context";
import { SignOutButton } from "./SignOutButton";
import { forgotPasswordPath, resetPasswordPath, supabase } from "./supabase";

export function ForgotPasswordPage() {
  const [pending, setPending] = useState(false);
  const [requested, setRequested] = useState(false);
  const [failure, setFailure] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || pending) return;
    const email = String(new FormData(event.currentTarget).get("email")).trim();
    setPending(true);
    setFailure("");

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: new URL(resetPasswordPath, window.location.origin).href,
      });
      if (!error || error.code === "user_not_found") {
        setRequested(true);
      } else {
        setFailure(
          error.status === 429
            ? rateLimitMessage
            : "Cubby couldn't request a reset link. Please try again.",
        );
      }
    } catch {
      setFailure("Cubby couldn't reach the sign-in service. Please try again.");
    } finally {
      setPending(false);
    }
  }

  if (!supabase) return <AuthSetupMessage />;

  return (
    <AuthLayout
      title={requested ? "Check your inbox" : "Forgot your password?"}
    >
      {requested ? (
        <p className="auth-feedback auth-success" role="status">
          If an account exists for that email, you'll receive a reset link. Open
          it in the same browser where you requested it.
        </p>
      ) : (
        <form className="auth-form" onSubmit={submit} aria-busy={pending}>
          <p className="auth-note">Enter your email to request a reset link.</p>
          <label className="auth-field">
            <span>Email</span>
            <input name="email" type="email" autoComplete="email" required />
          </label>
          {failure && (
            <p className="auth-feedback auth-error" role="alert">
              {failure}
            </p>
          )}
          <button className="auth-primary" type="submit" disabled={pending}>
            {pending ? "Requesting link..." : "Send reset link"}
            <ArrowRight aria-hidden="true" size={19} />
          </button>
        </form>
      )}
      <Link className="auth-inline-link" to="/login">
        Back to sign in
      </Link>
    </AuthLayout>
  );
}

export function ResetPasswordPage() {
  const { ready, session, recoveringPassword } = useAuth();
  const { search, hash } = useLocation();
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(false);
  const [invalidSession, setInvalidSession] = useState(false);
  const [failure, setFailure] = useState("");
  const linkError = [search, hash.slice(1)]
    .map((part) => new URLSearchParams(part))
    .find((params) => params.has("error") || params.has("error_code"));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !recoveringPassword || pending) return;
    const values = new FormData(event.currentTarget);
    const password = String(values.get("password"));
    setFailure("");

    if (password !== values.get("confirmPassword")) {
      setFailure("Your passwords must match.");
      return;
    }

    setPending(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (
        error?.code === "session_not_found" ||
        error?.name === "AuthSessionMissingError"
      ) {
        setInvalidSession(true);
      } else if (error) {
        setFailure(passwordErrorMessage(error));
      } else {
        setSaved(true);
        await supabase.auth.signOut({ scope: "local" });
      }
    } catch {
      setFailure("Cubby couldn't reach the sign-in service. Please try again.");
    } finally {
      setPending(false);
    }
  }

  if (!supabase) return <AuthSetupMessage />;
  if (!ready) return <AuthLayout title="Checking your reset link..." />;

  if (saved) {
    return (
      <AuthLayout title="Password updated">
        <p className="auth-feedback auth-success" role="status">
          {session && pending
            ? "Finishing password reset..."
            : "Your new password was saved. Sign in again to continue."}
        </p>
        {session ? (
          !pending && <SignOutButton />
        ) : (
          <Link className="auth-primary" to="/login">
            Sign in <ArrowRight aria-hidden="true" size={19} />
          </Link>
        )}
      </AuthLayout>
    );
  }

  if (linkError || !recoveringPassword || invalidSession) {
    return (
      <AuthLayout
        title={
          linkError?.get("error_code") === "otp_expired"
            ? "Reset link expired"
            : "Reset link unavailable"
        }
      >
        <p className="auth-note">
          Request a new reset link and open it in the same browser.
        </p>
        <Link className="auth-primary" to={forgotPasswordPath}>
          Request a new link <ArrowRight aria-hidden="true" size={19} />
        </Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Reset your password">
      <form className="auth-form" onSubmit={submit} aria-busy={pending}>
        <label className="auth-field">
          <span>New password</span>
          <input
            name="password"
            type="password"
            autoComplete="new-password"
            required
          />
        </label>
        <label className="auth-field">
          <span>Confirm new password</span>
          <input
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            required
          />
        </label>
        {failure && (
          <p className="auth-feedback auth-error" role="alert">
            {failure}
          </p>
        )}
        <button className="auth-primary" type="submit" disabled={pending}>
          {pending ? "Saving password..." : "Save new password"}
          <ArrowRight aria-hidden="true" size={19} />
        </button>
      </form>
    </AuthLayout>
  );
}
