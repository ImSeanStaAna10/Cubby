import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";

import type { VerifiedAccount } from "./account-api";
import { changeAccountPassword } from "./passwords";

export function ChangePasswordForm({
  account,
  onClose,
}: {
  account: VerifiedAccount;
  onClose: () => void;
}) {
  const currentPasswordInput = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(false);
  const [failure, setFailure] = useState("");

  useEffect(() => {
    currentPasswordInput.current?.focus();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    const form = event.currentTarget;
    const values = new FormData(form);
    const currentPassword = String(values.get("currentPassword"));
    const password = String(values.get("password"));
    setSaved(false);
    setFailure("");

    if (password !== values.get("confirmPassword")) {
      setFailure("Your passwords must match.");
      return;
    }
    if (password === currentPassword) {
      setFailure("Choose a different password.");
      return;
    }

    setPending(true);
    try {
      const error = await changeAccountPassword(
        account,
        currentPassword,
        password,
      );
      if (error) {
        setFailure(error);
      } else {
        form.reset();
        setSaved(true);
      }
    } catch {
      setFailure("Cubby couldn't reach the sign-in service. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form
      className="auth-form settings-password-form"
      onSubmit={submit}
      aria-label="Change password"
      aria-busy={pending}
    >
      <label className="auth-field">
        <span>Current password</span>
        <input
          ref={currentPasswordInput}
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          required
        />
      </label>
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
      {saved && (
        <p className="auth-feedback auth-success" role="status">
          Your password was changed.
        </p>
      )}
      <div className="auth-actions">
        <button className="auth-primary" type="submit" disabled={pending}>
          {pending ? "Saving password..." : "Save new password"}
        </button>
        <button
          className="auth-secondary"
          type="button"
          onClick={onClose}
          disabled={pending}
        >
          {saved ? "Done" : "Cancel"}
        </button>
      </div>
    </form>
  );
}
