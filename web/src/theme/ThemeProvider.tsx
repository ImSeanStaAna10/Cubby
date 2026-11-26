import { useLayoutEffect, useState } from "react";
import type { ReactNode } from "react";

import { ThemeContext } from "./theme-context";
import type { Theme } from "./theme-context";

const themeKey = "cubby-theme";

function readTheme(): Theme {
  try {
    const savedTheme = window.sessionStorage.getItem(themeKey);
    if (savedTheme === "light" || savedTheme === "dark") {
      return savedTheme;
    }
  } catch {
    // The setting still works in memory when storage is unavailable.
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState(readTheme);

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      window.sessionStorage.setItem(themeKey, theme);
    } catch {
      // Session storage can be disabled by the browser.
    }
  }, [theme]);

  return (
    <ThemeContext.Provider value={{ theme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}
