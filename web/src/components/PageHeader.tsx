import { Moon, Sun } from "lucide-react";

import { useTheme } from "../theme/theme-context";

export function PageHeader({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  const { theme, setTheme } = useTheme();
  const nextTheme = theme === "light" ? "dark" : "light";
  const Icon = nextTheme === "dark" ? Moon : Sun;

  return (
    <header className="page-header">
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      <button
        className="theme-toggle"
        type="button"
        aria-label={"Switch to " + nextTheme + " mode"}
        onClick={() => setTheme(nextTheme)}
      >
        <Icon aria-hidden="true" size={21} />
      </button>
    </header>
  );
}
