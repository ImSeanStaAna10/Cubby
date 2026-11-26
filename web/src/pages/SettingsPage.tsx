import { Check, KeyRound, Moon, Sun } from "lucide-react";
import { useRef, useState } from "react";
import { useOutletContext } from "react-router-dom";

import type { VerifiedAccount } from "../auth/account-api";
import { ChangePasswordForm } from "../auth/ChangePasswordForm";
import { SignOutButton } from "../auth/SignOutButton";
import { PageHeader } from "../components/PageHeader";
import { useTheme } from "../theme/theme-context";

const options = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
] as const;

export function SettingsPage() {
  const account = useOutletContext<VerifiedAccount>();
  const { theme, setTheme } = useTheme();
  const [editingPassword, setEditingPassword] = useState(false);
  const changePasswordButton = useRef<HTMLButtonElement>(null);

  return (
    <div className="space-y-7 sm:space-y-9">
      <PageHeader
        title="Settings"
        description="Manage your account and choose how Cubby looks."
      />

      <section
        className="content-panel settings-panel"
        aria-labelledby="appearance-heading"
      >
        <h2 id="appearance-heading">Appearance</h2>
        <fieldset className="appearance-fieldset">
          <legend>Color theme</legend>
          <div className="theme-options">
            {options.map(({ value, label, icon: Icon }) => (
              <label className="theme-option" key={value}>
                <input
                  type="radio"
                  className="sr-only"
                  name="color-theme"
                  value={value}
                  checked={theme === value}
                  onChange={() => setTheme(value)}
                />
                <span className="theme-card">
                  <span
                    className={"theme-preview preview-" + value}
                    aria-hidden="true"
                  >
                    <span className="preview-rail">
                      <span />
                      <span />
                    </span>
                    <span className="preview-content">
                      <span />
                      <span />
                    </span>
                  </span>
                  <span className="theme-label">
                    <Icon aria-hidden="true" size={20} />
                    {label}
                    <Check
                      className="theme-check"
                      aria-hidden="true"
                      size={19}
                    />
                  </span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      </section>

      <section className="content-panel" aria-labelledby="account-heading">
        <div className="settings-account-summary">
          <div>
            <h2 id="account-heading">Account</h2>
            <p className="account-email">{account.email}</p>
          </div>
          <div className="auth-actions">
            <button
              ref={changePasswordButton}
              className="auth-secondary"
              type="button"
              aria-expanded={editingPassword}
              aria-controls="settings-change-password"
              onClick={() => setEditingPassword(!editingPassword)}
            >
              <KeyRound size={18} aria-hidden="true" />
              Change password
            </button>
            <SignOutButton />
          </div>
        </div>
        <div id="settings-change-password" hidden={!editingPassword}>
          {editingPassword && (
            <ChangePasswordForm
              account={account}
              onClose={() => {
                setEditingPassword(false);
                changePasswordButton.current?.focus();
              }}
            />
          )}
        </div>
      </section>
    </div>
  );
}
