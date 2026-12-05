import { Check, KeyRound, Moon, Palette, Sun, UserRound } from "lucide-react";
import { useRef, useState } from "react";
import { useOutletContext } from "react-router-dom";

import type { VerifiedAccount } from "../auth/account-api";
import { ChangePasswordForm } from "../auth/ChangePasswordForm";
import { SignOutButton } from "../auth/SignOutButton";
import { PageHeader } from "../components/PageHeader";
import { ScenicHeader } from "../components/ScenicHeader";
import { ProfileSettings } from "../profile/ProfileSettings";
import { useTheme } from "../theme/theme-context";
import "./settings.css";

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
    <div className="workshop-page settings-page">
      <ScenicHeader className="workshop-banner">
        <PageHeader
          title="Settings"
          description="Manage your account and choose how Cubby looks."
        />
      </ScenicHeader>

      <nav className="settings-sections" aria-label="Settings sections">
        <a href="#profile-heading">
          <UserRound size={17} aria-hidden="true" /> Profile
        </a>
        <a href="#appearance-heading">
          <Palette size={17} aria-hidden="true" /> Appearance
        </a>
        <a href="#account-heading">
          <KeyRound size={17} aria-hidden="true" /> Account
        </a>
      </nav>
      <div className="settings-board">
        <ProfileSettings account={account} />
        <div className="settings-preferences">
          <section
            className="content-panel settings-panel"
            aria-labelledby="appearance-heading"
          >
            <div className="panel-heading">
              <span
                className="section-icon settings-theme-icon"
                aria-hidden="true"
              >
                <Palette size={21} />
              </span>
              <h2 id="appearance-heading" tabIndex={-1}>
                Appearance
              </h2>
            </div>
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
                        <Icon className="theme-preview-sky" size={22} />
                        <span className="theme-preview-cabinet">
                          <span className="theme-preview-door" />
                          <span className="theme-preview-door" />
                          <span className="theme-preview-drawer" />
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

          <section
            className="content-panel settings-security"
            aria-labelledby="account-heading"
          >
            <div className="settings-account-summary">
              <div className="panel-heading">
                <span
                  className="section-icon settings-security-icon"
                  aria-hidden="true"
                >
                  <UserRound size={21} />
                </span>
                <h2 id="account-heading" tabIndex={-1}>
                  Account
                </h2>
              </div>
              <div className="settings-verified-email">
                <span>Email</span>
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
      </div>
    </div>
  );
}
