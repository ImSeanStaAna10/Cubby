import { ChevronRight, House, Search, Settings2, Trash2 } from "lucide-react";
import { useEffect, useRef } from "react";
import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useOutletContext,
} from "react-router-dom";

import type { VerifiedAccount } from "../auth/account-api";
import { CubbyLauncher } from "../cubby/CubbyLauncher";
import { ProfileAvatar } from "../profile/ProfileAvatar";
import { useProfile } from "../profile/use-profile";
import { smartAddEnabled } from "../smart-add-config";
import { preloadOtherScreens } from "../workspace-screens";
import { BrandLink } from "./BrandLink";
import { ThemeToggle } from "./ThemeToggle";
import { WakeNotice } from "./WakeNotice";

const navigation = [
  { label: "Room", to: "/dashboard", icon: House },
  { label: "Search", to: "/search", icon: Search },
  { label: "Trash", to: "/trash", icon: Trash2 },
  { label: "Settings", to: "/settings", icon: Settings2 },
];

export function AppShell() {
  const account = useOutletContext<VerifiedAccount>();
  const { pathname } = useLocation();
  const { query: profile } = useProfile();
  const displayName = profile.data?.displayName ?? null;
  const previousPath = useRef(pathname);
  const main = useRef<HTMLElement>(null);

  useEffect(preloadOtherScreens, []);

  useEffect(() => {
    // The cabinet screen adds its own name once it is known.
    if (!pathname.startsWith("/cabinets/")) {
      const title =
        pathname === "/dashboard"
          ? "Cabinet room"
          : (navigation.find(({ to }) => to === pathname)?.label ??
            "Cabinet room");
      document.title = `${title} · Cubby`;
    }
    if (previousPath.current !== pathname) {
      previousPath.current = pathname;
      window.scrollTo(0, 0);
      // A screen can focus its own first field, as Search does.
      if (!main.current?.contains(document.activeElement))
        main.current?.focus();
    }
  }, [pathname]);

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>

      <header className="room-toolbar">
        <div className="room-toolbar-inner">
          <BrandLink to="/dashboard" />

          <nav className="main-navigation" aria-label="Main navigation">
            {navigation.map(({ label, to, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end
                className="nav-link"
                data-in-room={
                  to === "/dashboard" && pathname.startsWith("/cabinets/")
                    ? true
                    : undefined
                }
              >
                <span className="nav-link-icon" aria-hidden="true">
                  <Icon size={19} strokeWidth={2.25} />
                </span>
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>

          <div className="shell-utilities">
            <ThemeToggle />
            <Link
              className="shell-profile"
              to="/settings"
              aria-label="Open profile settings"
            >
              <span className="shell-profile-avatar">
                <ProfileAvatar
                  displayName={displayName}
                  email={account.email}
                  url={profile.data?.avatarUrl ?? null}
                />
              </span>
              <span className="shell-profile-label">
                {displayName ?? "Your profile"}
              </span>
              <ChevronRight
                className="shell-profile-arrow"
                size={16}
                aria-hidden="true"
              />
            </Link>
          </div>
        </div>
      </header>
      <WakeNotice />

      <main className="page-content" id="main-content" ref={main} tabIndex={-1}>
        <Outlet context={account} />
      </main>
      {smartAddEnabled && <CubbyLauncher key={account.id} />}
    </div>
  );
}
