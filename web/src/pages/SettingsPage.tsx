import { Check, Moon, Sun } from "lucide-react";

import { PageHeader } from "../components/PageHeader";
import { useTheme } from "../theme/theme-context";

const options = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
] as const;

export function SettingsPage() {
  const { theme, setTheme } = useTheme();

  return (
    <div className="space-y-7 sm:space-y-9">
      <PageHeader title="Settings" description="Choose how Cubby looks." />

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
    </div>
  );
}
