import { useCallback, useLayoutEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

import { useMediaQuery } from "../use-media-query";
import { ThemeContext } from "./theme-context";
import type { Theme } from "./theme-context";

// index.html reads the same key to set the theme before the first paint.
const themeKey = "cubby-theme";
const toolbarColors: Record<Theme, string> = {
  light: "#fffaf0",
  dark: "#222e46",
};

function readChoice(): Theme | null {
  try {
    const saved = window.localStorage.getItem(themeKey);
    return saved === "light" || saved === "dark" ? saved : null;
  } catch {
    // The setting still works in memory when storage is unavailable.
    return null;
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [choice, setChoice] = useState(readChoice);
  const deviceIsDark = useMediaQuery("(prefers-color-scheme: dark)");
  const theme = choice ?? (deviceIsDark ? "dark" : "light");

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", toolbarColors[theme]);
  }, [theme]);

  const setTheme = useCallback((next: Theme) => {
    setChoice(next);
    try {
      window.localStorage.setItem(themeKey, next);
    } catch {
      // Storage can be disabled by the browser.
    }
  }, []);
  const value = useMemo(() => ({ theme, setTheme }), [theme, setTheme]);

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}
