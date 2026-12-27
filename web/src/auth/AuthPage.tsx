import type { AuthError, GoTrueClient } from "@supabase/auth-js";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import type { FormEvent } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";

import googleLogo from "../assets/google-g.png";
import { preloadWorkspace } from "../workspace-screens";
import { AuthLayout, AuthSetupMessage } from "./AuthLayout";
import { LandingLayout } from "./LandingLayout";
import type { AccountMode } from "./LandingLayout";
import { useAuth } from "./session-context";
import {
  authCallbackPath,
  forgotPasswordPath,
  hasStoredSession,
  resetPasswordPath,
  supabase,
} from "./supabase";

export function AuthPage({ mode }: { mode: AccountMode }) {
  const { ready, session, recoveringPassword } = useAuth();
  const location = useLocation();
  const from = location.state?.from;
  const returnPath =
    typeof from === "string" &&
    (from === "/settings" ||
      from === "/trash" ||
      /^\/cabinets\/[0-9a-f-]+$/i.test(from))
      ? from
      : "/dashboard";

  if (!supabase) return <AuthSetupMessage />;
  if (!ready) {
    // Returning visitors are on their way to the Room, not the landing page.
    return hasStoredSession() ? (
      <AuthLayout title="Opening Cubby…" />
    ) : (
      <LandingLayout mode={mode} title="Checking your session…" />
    );
  }
  if (recoveringPassword) return <Navigate to={resetPasswordPath} replace />;
  if (session) return <Navigate to={returnPath} replace />;

  return <CredentialForm key={mode} client={supabase} mode={mode} />;
}

export function AuthCallback() {
  const { search, hash } = useLocation();
  const callbackParams = [search, hash.slice(1)].map(
    (part) => new URLSearchParams(part),
  );
  const expired = callbackParams.some(
    (params) => params.get("error_code") === "otp_expired",
  );
  const failed = callbackParams.some(
    (params) =>
      params.has("error") || params.has("error_code") || params.has("code"),
  );
  const { ready, session, recoveringPassword } = useAuth();

  if (!supabase) return <AuthSetupMessage />;
  if (!ready) return <AuthLayout title="Checking your sign-in..." />;
  if (recoveringPassword) return <Navigate to={resetPasswordPath} replace />;
  if (session) return <Navigate to="/dashboard" replace />;
  if (expired) {
    return (
      <AuthLayout title="Confirmation link expired">
        <p className="auth-feedback auth-error" role="alert">
          The email confirmation link has expired. Sign up again to request a
          fresh link.
        </p>
        <Link className="auth-primary" to="/signup">
          Back to signup <ArrowRight aria-hidden="true" size={19} />
        </Link>
      </AuthLayout>
    );
  }

  if (failed) {
    return (
      <AuthLayout title="Sign-in could not be completed">
        <p className="auth-feedback auth-error" role="alert">
          Go back to sign in and try again.
        </p>
        <Link className="auth-primary" to="/login" replace>
          Back to sign in <ArrowRight aria-hidden="true" size={19} />
        </Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Continue to sign in">
      <p className="auth-note">
        If you’ve confirmed your email, sign in with your email and password.
      </p>
      <Link className="auth-primary" to="/login">
        Sign in <ArrowRight aria-hidden="true" size={19} />
      </Link>
    </AuthLayout>
  );
}

function errorMessage(error: AuthError, mode: AccountMode) {
  if (error.code === "email_not_confirmed") {
    return "Confirm your email before signing in.";
  }
  if (error.code === "weak_password") {
    return "Choose a stronger password and try again.";
  }
  if (error.status === 429) {
    return "Too many attempts. Wait a moment before trying again.";
  }
  if ((error.status ?? 0) >= 500 || error.name === "AuthRetryableFetchError") {
    return "Sign-in is temporarily unavailable. Please try again.";
  }
  return mode === "login"
    ? "Check your email and password and try again."
    : "Cubby couldn’t start signup. Check your details and try again.";
}

function CredentialForm({
  client,
  mode,
}: {
  client: GoTrueClient;
  mode: AccountMode;
}) {
  const signup = mode === "signup";
  const [visible, setVisible] = useState(false);
  const [pending, setPending] = useState<"email" | "google" | null>(null);
  const [failure, setFailure] = useState("");
  const [confirmation, setConfirmation] = useState(false);
  const title = signup ? "Create your account" : "Sign in to Cubby";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const values = new FormData(event.currentTarget);
    const email = String(values.get("email")).trim();
    const password = String(values.get("password"));
    setFailure("");

    if (signup && password !== values.get("confirmPassword")) {
      setFailure("Your passwords must match.");
      return;
    }

    setPending("email");
    if (!signup) preloadWorkspace();
    try {
      const { data, error } = signup
        ? await client.signUp({
            email,
            password,
            options: {
              emailRedirectTo: new URL(authCallbackPath, window.location.origin)
                .href,
            },
          })
        : await client.signInWithPassword({ email, password });

      if (error?.code === "user_already_exists" && signup) {
        setConfirmation(true);
      } else if (error) {
        setFailure(errorMessage(error, mode));
      } else if (signup && !data.session) {
        setConfirmation(true);
      }
    } catch {
      setFailure("Cubby couldn’t reach the sign-in service. Please try again.");
    } finally {
      setPending(null);
    }
  }

  async function signInWithGoogle() {
    if (pending) return;
    setPending("google");
    setFailure("");

    try {
      const { error } = await client.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: new URL(authCallbackPath, window.location.origin).href,
        },
      });
      if (error) setFailure("Google sign-in is unavailable. Please try again.");
    } catch {
      setFailure("Google sign-in is unavailable. Please try again.");
    } finally {
      setPending(null);
    }
  }

  if (confirmation) {
    return (
      <LandingLayout mode={mode} title="Check your inbox">
        <p className="auth-feedback auth-success" role="status">
          If your email is eligible for signup, you’ll receive a confirmation
          link. Open it to finish setting up your account.
        </p>
        <Link className="auth-primary" to="/login">
          Back to sign in <ArrowRight aria-hidden="true" size={19} />
        </Link>
      </LandingLayout>
    );
  }

  return (
    <LandingLayout mode={mode} title={title}>
      <form
        className="auth-form"
        onSubmit={submit}
        aria-busy={pending !== null}
      >
        <label className="auth-field">
          <span>Email</span>
          <input name="email" type="email" autoComplete="email" required />
        </label>
        <div className="auth-field">
          <label htmlFor="auth-password">Password</label>
          <div className="password-field">
            <input
              id="auth-password"
              name="password"
              type={visible ? "text" : "password"}
              autoComplete={signup ? "new-password" : "current-password"}
              required
            />
            <button
              type="button"
              aria-label={visible ? "Hide password" : "Show password"}
              onClick={() => setVisible(!visible)}
            >
              {visible ? (
                <EyeOff size={19} aria-hidden="true" />
              ) : (
                <Eye size={19} aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {!signup && (
          <Link className="auth-inline-link" to={forgotPasswordPath}>
            Forgot password?
          </Link>
        )}

        {signup && (
          <label className="auth-field">
            <span>Confirm password</span>
            <input
              name="confirmPassword"
              type={visible ? "text" : "password"}
              autoComplete="new-password"
              required
            />
          </label>
        )}

        {failure && (
          <p className="auth-feedback auth-error" role="alert">
            {failure}
          </p>
        )}

        <button
          className="auth-primary"
          type="submit"
          disabled={pending !== null}
        >
          {pending === "email"
            ? signup
              ? "Creating account…"
              : "Signing in…"
            : signup
              ? "Create account"
              : "Sign in"}
          <ArrowRight aria-hidden="true" size={19} />
        </button>
        <div className="auth-divider" aria-hidden="true">
          or
        </div>
        <button
          className="auth-google"
          type="button"
          onClick={() => void signInWithGoogle()}
          disabled={pending !== null}
        >
          <img src={googleLogo} alt="" width={20} height={20} />
          {pending === "google" ? "Opening Google..." : "Continue with Google"}
        </button>
      </form>
    </LandingLayout>
  );
}
