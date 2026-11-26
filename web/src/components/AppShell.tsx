import { LayoutGrid, Settings2 } from "lucide-react";
import { useEffect, useRef } from "react";
import {
  NavLink,
  Outlet,
  useLocation,
  useOutletContext,
} from "react-router-dom";

import type { VerifiedAccount } from "../auth/account-api";
import { BrandLink } from "./BrandLink";

const navigation = [
  { label: "Dashboard", to: "/dashboard", icon: LayoutGrid },
  { label: "Settings", to: "/settings", icon: Settings2 },
];

export function AppShell() {
  const account = useOutletContext<VerifiedAccount>();
  const { pathname } = useLocation();
  const previousPath = useRef(pathname);
  const main = useRef<HTMLElement>(null);

  useEffect(() => {
    document.title =
      pathname === "/settings" ? "Settings · Cubby" : "Dashboard · Cubby";
    if (previousPath.current !== pathname) {
      previousPath.current = pathname;
      main.current?.focus();
    }
  }, [pathname]);

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>

      <div className="app-sidebar">
        <BrandLink to="/dashboard" />

        <nav className="main-navigation" aria-label="Main navigation">
          {navigation.map(({ label, to, icon: Icon }) => (
            <NavLink key={to} to={to} end className="nav-link">
              <Icon aria-hidden="true" size={21} strokeWidth={2} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
      </div>

      <main className="page-content" id="main-content" ref={main} tabIndex={-1}>
        <Outlet context={account} />
      </main>
    </div>
  );
}
