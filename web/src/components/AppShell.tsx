import { Archive, LayoutGrid, Settings2 } from "lucide-react";
import { useEffect, useRef } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";

const navigation = [
  { label: "Dashboard", to: "/", icon: LayoutGrid },
  { label: "Settings", to: "/settings", icon: Settings2 },
];

export function AppShell() {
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
        <Link to="/" className="app-brand" aria-label="Cubby home">
          <span className="brand-icon" aria-hidden="true">
            <Archive size={23} strokeWidth={2.3} />
          </span>
          Cubby
        </Link>

        <nav className="main-navigation" aria-label="Main navigation">
          {navigation.map(({ label, to, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === "/"} className="nav-link">
              <Icon aria-hidden="true" size={21} strokeWidth={2} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
      </div>

      <main className="page-content" id="main-content" ref={main} tabIndex={-1}>
        <Outlet />
      </main>
    </div>
  );
}
