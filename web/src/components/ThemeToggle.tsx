import { Moon, Sun } from "lucide-react";

import { useTheme } from "../theme/theme-context";

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const nextTheme = theme === "light" ? "dark" : "light";
  const Icon = nextTheme === "dark" ? Moon : Sun;

  return (
    <button
      className="theme-toggle"
      type="button"
      aria-label={"Switch to " + nextTheme + " mode"}
      onClick={() => setTheme(nextTheme)}
    >
      <Icon key={nextTheme} aria-hidden="true" size={21} />
    </button>
  );
}
