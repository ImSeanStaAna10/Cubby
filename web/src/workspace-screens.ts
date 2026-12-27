/**
 * Workspace code loads on demand. Keeping the imports together lets Cubby
 * request everything a screen needs at once instead of one file at a time.
 */
export const screens = {
  account: () => import("./auth/RequireAccount"),
  shell: () => import("./components/AppShell"),
  room: () => import("./pages/DashboardPage"),
  cabinet: () => import("./cabinets/CabinetPage"),
  search: () => import("./search/SearchPage"),
  trash: () => import("./cabinets/TrashPage"),
  settings: () => import("./pages/SettingsPage"),
};

function load(names: (keyof typeof screens)[]) {
  // The screen itself reports a failed import when the user opens it.
  for (const name of names) void screens[name]().catch(() => {});
}

export function preloadWorkspace(pathname = "/dashboard") {
  const screen = pathname.startsWith("/cabinets/")
    ? "cabinet"
    : pathname === "/search"
      ? "search"
      : pathname === "/trash"
        ? "trash"
        : pathname === "/settings"
          ? "settings"
          : "room";
  load(["account", "shell", screen]);
}

/** Fetches the remaining screens once the open one has settled. */
export function preloadOtherScreens() {
  const start = () => load(["room", "cabinet", "search", "trash", "settings"]);
  if ("requestIdleCallback" in window) {
    const id = window.requestIdleCallback(start, { timeout: 5000 });
    return () => window.cancelIdleCallback(id);
  }
  const id = setTimeout(start, 2000);
  return () => clearTimeout(id);
}
