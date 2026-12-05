import { Component, lazy, Suspense } from "react";
import type { ReactNode } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";

import { AuthCallback, AuthPage } from "./auth/AuthPage";
import {
  authCallbackPath,
  forgotPasswordPath,
  resetPasswordPath,
} from "./auth/supabase";

const ForgotPasswordPage = lazy(() =>
  import("./auth/PasswordRecoveryPages").then(({ ForgotPasswordPage }) => ({
    default: ForgotPasswordPage,
  })),
);
const ResetPasswordPage = lazy(() =>
  import("./auth/PasswordRecoveryPages").then(({ ResetPasswordPage }) => ({
    default: ResetPasswordPage,
  })),
);
const RequireAccount = lazy(() =>
  import("./auth/RequireAccount").then(({ RequireAccount }) => ({
    default: RequireAccount,
  })),
);
const AppShell = lazy(() =>
  import("./components/AppShell").then(({ AppShell }) => ({
    default: AppShell,
  })),
);

const DashboardPage = lazy(() =>
  import("./pages/DashboardPage").then(({ DashboardPage }) => ({
    default: DashboardPage,
  })),
);
const CabinetPage = lazy(() =>
  import("./cabinets/CabinetPage").then(({ CabinetPage }) => ({
    default: CabinetPage,
  })),
);
const TrashPage = lazy(() =>
  import("./cabinets/TrashPage").then(({ TrashPage }) => ({
    default: TrashPage,
  })),
);
const SearchPage = lazy(() =>
  import("./search/SearchPage").then(({ SearchPage }) => ({
    default: SearchPage,
  })),
);
const SettingsPage = lazy(() =>
  import("./pages/SettingsPage").then(({ SettingsPage }) => ({
    default: SettingsPage,
  })),
);

class WorkspaceErrorBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="content-panel">
        <p role="alert">Cubby couldn’t open this screen.</p>
        <button
          className="auth-secondary"
          type="button"
          onClick={() => window.location.reload()}
        >
          Reload page
        </button>
      </div>
    );
  }
}

function WorkspaceScreen({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return (
    <WorkspaceErrorBoundary key={pathname}>
      <Suspense fallback={<p role="status">Loading your workspace…</p>}>
        {children}
      </Suspense>
    </WorkspaceErrorBoundary>
  );
}

export function App() {
  return (
    <Suspense
      fallback={
        <p className="page-content" role="status">
          Loading Cubby…
        </p>
      }
    >
      <Routes>
        <Route index element={<AuthPage mode="login" />} />
        <Route path="login" element={<AuthPage mode="login" />} />
        <Route path="signup" element={<AuthPage mode="signup" />} />
        <Route path={authCallbackPath} element={<AuthCallback />} />
        <Route path={forgotPasswordPath} element={<ForgotPasswordPage />} />
        <Route path={resetPasswordPath} element={<ResetPasswordPage />} />
        <Route element={<RequireAccount />}>
          <Route element={<AppShell />}>
            <Route
              path="dashboard"
              element={
                <WorkspaceScreen>
                  <DashboardPage />
                </WorkspaceScreen>
              }
            />
            <Route
              path="cabinets/:cabinetId"
              element={
                <WorkspaceScreen>
                  <CabinetPage />
                </WorkspaceScreen>
              }
            />
            <Route
              path="search"
              element={
                <WorkspaceScreen>
                  <SearchPage />
                </WorkspaceScreen>
              }
            />
            <Route
              path="trash"
              element={
                <WorkspaceScreen>
                  <TrashPage />
                </WorkspaceScreen>
              }
            />
            <Route
              path="settings"
              element={
                <WorkspaceScreen>
                  <SettingsPage />
                </WorkspaceScreen>
              }
            />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
